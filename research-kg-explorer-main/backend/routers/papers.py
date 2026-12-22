
import logging

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    HTTPException,
)

from config import settings

from database.neo4j_client import neo4j_client

from services.pdf_service import (
    extract_text_from_pdf,
)

from services.graph_service import (
    get_all_papers,
    get_paper_by_id,
)

from services.upload_service import (
    get_upload_status,
    is_processing,
    check_existing_paper,
    start_upload_processing,
    upload_jobs,
)

from services.task_manager import (
    task_manager,
    ACTIVE_STATUSES,
)


router = APIRouter()

logger = logging.getLogger(__name__)


# ============================================================
# UPLOAD PDF
# ============================================================

@router.post("/upload", status_code=202)
async def upload_paper(
    file: UploadFile = File(...)
):

    filename = file.filename or "Unknown.pdf"

    # ========================================================
    # VALIDATE FILE TYPE
    # ========================================================

    if not filename.lower().endswith(".pdf"):

        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported."
        )

    # ========================================================
    # VALIDATE FILE SIZE
    # ========================================================

    max_size = (
        settings.MAX_UPLOAD_MB * 1024 * 1024
    )

    if (
        file.size is not None
        and file.size > max_size
    ):

        raise HTTPException(
            status_code=413,
            detail=(
                f"PDF exceeds the maximum upload size "
                f"of {settings.MAX_UPLOAD_MB} MB."
            )
        )

    # ========================================================
    # EXTRACT PDF TEXT AND FILE HASH
    # ========================================================

    try:

        full_text, file_hash = (
            await extract_text_from_pdf(file)
        )

    except Exception:

        logger.exception(
            "PDF extraction failed: %s",
            filename
        )

        raise HTTPException(
            status_code=422,
            detail="Unable to extract text from the PDF."
        )

    if not full_text or len(full_text.strip()) < 100:

        raise HTTPException(
            status_code=422,
            detail=(
                "The PDF contains insufficient readable text. "
                "Scanned PDFs may require OCR."
            )
        )

    paper_id = file_hash

    # ========================================================
    # CHECK WHETHER PDF IS ALREADY PROCESSING
    # ========================================================

    if is_processing(paper_id):

        job = get_upload_status(paper_id)

        if job:

            return {
                **job,
                "duplicate": True,
                "message": (
                    "This PDF is already being processed."
                )
            }

        raise HTTPException(
            status_code=409,
            detail="This PDF already has an active task."
        )

    # ========================================================
    # CHECK EXISTING PAPER IN NEO4J
    # ========================================================

    existing_paper = await check_existing_paper(
        paper_id
    )

    # Recheck after database operation to avoid
    # submitting the same PDF twice.
    if is_processing(paper_id):

        job = get_upload_status(paper_id)

        if job:

            return {
                **job,
                "duplicate": True,
                "message": (
                    "This PDF is already being processed."
                )
            }

        raise HTTPException(
            status_code=409,
            detail="This PDF already has an active task."
        )

    if existing_paper:

        previous_job = get_upload_status(paper_id)

        if previous_job and previous_job["status"] in {
            "failed",
            "cancelled"
        }:

            return {
                **previous_job,
                "duplicate": True,
                "message": (
                    "This paper already exists in Neo4j, "
                    "but its previous processing did not finish. "
                    "Some analysis results may be incomplete."
                )
            }

        return {

            "paper_id": existing_paper["paper_id"],

            "title": existing_paper.get("title"),

            "year": existing_paper.get("year"),

            "status": "duplicate",

            "progress": 100,

            "graph_ready": True,

            "duplicate": True,

            "message": (
                "This paper already exists "
                "in your knowledge graph."
            )
        }

    # ========================================================
    # START CENTRALIZED BACKGROUND TASK
    # ========================================================

    try:

        job = start_upload_processing(
            paper_id=paper_id,
            filename=filename,
            full_text=full_text
        )

    except RuntimeError as exc:

        logger.warning(
            "Unable to start upload task: %s",
            exc
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to start PDF processing."
        )

    logger.info(
        "PDF accepted: %s, task ID: %s",
        filename,
        job.get("task_id")
    )

    # Return immediately without waiting
    # for Ollama processing.
    return job


# ============================================================
# GET PDF UPLOAD STATUS
# ============================================================

@router.get("/status/{paper_id}")
async def get_paper_upload_status(
    paper_id: str
):

    job = get_upload_status(paper_id)

    if job:
        return job

    # Recover saved paper information if
    # the backend has been restarted.
    existing_paper = await check_existing_paper(
        paper_id
    )

    if existing_paper:

        return {

            "paper_id": existing_paper["paper_id"],

            "title": existing_paper.get("title"),

            "year": existing_paper.get("year"),

            "status": "saved",

            "progress": None,

            "graph_ready": True,

            "message": (
                "Paper exists in the knowledge graph. "
                "Detailed processing status is unavailable."
            )
        }

    raise HTTPException(
        status_code=404,
        detail="Processing job not found."
    )


# ============================================================
# GET ALL RESEARCH PAPERS
# ============================================================

@router.get("/")
async def list_papers():

    papers = await get_all_papers()

    return {
        "papers": papers,
        "count": len(papers)
    }


# ============================================================
# GET SINGLE RESEARCH PAPER
# ============================================================

@router.get("/{paper_id}")
async def get_paper(
    paper_id: str
):

    paper = await get_paper_by_id(
        paper_id
    )

    if not paper:

        raise HTTPException(
            status_code=404,
            detail="Research paper not found."
        )

    return paper


# ============================================================
# CHECK ACTIVE TASKS ASSOCIATED WITH A PAPER
# ============================================================

def get_active_paper_tasks(
    paper_id: str
):

    active_tasks = task_manager.get_active_tasks()

    matching_tasks = []

    for task in active_tasks:

        metadata = task.get("metadata") or {}

        if (

            task.get("resource_id") == paper_id

            or metadata.get("paper_id") == paper_id

        ):

            matching_tasks.append(task)

    return matching_tasks


# ============================================================
# DELETE SINGLE PAPER
# ============================================================

@router.delete("/{paper_id}")
async def delete_paper(
    paper_id: str
):

    # Prevent deletion while the paper is processing.
    if is_processing(paper_id):

        raise HTTPException(
            status_code=409,
            detail=(
                "This paper is currently being processed. "
                "Wait for processing to finish."
            )
        )

    # Prevent deletion while reading path or
    # other paper-related tasks are active.
    active_tasks = get_active_paper_tasks(
        paper_id
    )

    if active_tasks:

        raise HTTPException(
            status_code=409,
            detail=(
                "Background tasks are active for this paper. "
                "Wait for them to finish or cancel them."
            )
        )

    existing_paper = await check_existing_paper(
        paper_id
    )

    if not existing_paper:

        raise HTTPException(
            status_code=404,
            detail="Research paper not found."
        )

    # Recheck after the database lookup.
    if (
        is_processing(paper_id)
        or get_active_paper_tasks(paper_id)
    ):

        raise HTTPException(
            status_code=409,
            detail="A background task is active for this paper."
        )

    # ========================================================
    # DELETE ASSOCIATED CLAIMS AND NEGATIVE RESULTS
    # ========================================================

    await neo4j_client.run(
        """
        MATCH (p:Paper {id: $paper_id})--(n)

        WHERE n:Claim OR n:NegativeResult

        DETACH DELETE n
        """,
        paper_id=paper_id
    )

    # ========================================================
    # DELETE PAPER NODE
    # ========================================================

    await neo4j_client.run(
        """
        MATCH (p:Paper {id: $paper_id})

        DETACH DELETE p
        """,
        paper_id=paper_id
    )

    # ========================================================
    # REMOVE ORPHAN GRAPH NODES
    # ========================================================

    await neo4j_client.run(
        """
        MATCH (n)

        WHERE (
            n:Author
            OR n:Keyword
            OR n:Method
        )

        AND NOT (n)--()

        DELETE n
        """
    )

    # Remove disconnected citation-only paper nodes.
    await neo4j_client.run(
        """
        MATCH (p:Paper)

        WHERE p.full_text IS NULL

        AND NOT (p)--()

        DELETE p
        """
    )

    # ========================================================
    # REMOVE UPLOAD JOB HISTORY
    # ========================================================

    upload_jobs.pop(
        paper_id,
        None
    )

    # Remove finished tasks associated with this paper.
    for task in task_manager.get_all_tasks():

        metadata = task.get("metadata") or {}

        belongs_to_paper = (

            task.get("resource_id") == paper_id

            or metadata.get("paper_id") == paper_id
        )

        if (
            belongs_to_paper
            and task["status"] not in ACTIVE_STATUSES
        ):

            task_manager.delete_task(
                task["id"]
            )

    return {

        "status": "success",

        "paper_id": paper_id,

        "message": "Paper deleted successfully."
    }


# ============================================================
# DELETE ALL RESEARCH PAPERS
# ============================================================

@router.delete("/")
async def clear_all_papers():

    # Prevent clearing the database while
    # background operations are active.
    active_tasks = task_manager.get_active_tasks()

    if active_tasks:

        raise HTTPException(
            status_code=409,
            detail=(
                "Background tasks are currently active. "
                "Wait for them to finish before clearing "
                "the knowledge graph."
            )
        )

    if any(
        is_processing(paper_id)
        for paper_id in list(upload_jobs)
    ):

        raise HTTPException(
            status_code=409,
            detail="PDF processing is currently active."
        )

    # WARNING:
    # This deletes all nodes and relationships
    # in the connected Neo4j database.
    await neo4j_client.run(
        """
        MATCH (n)

        DETACH DELETE n
        """
    )

    upload_jobs.clear()

    task_manager.clear_finished_tasks()

    return {

        "status": "success",

        "message": (
            "All research papers and graph data "
            "have been deleted."
        )
    }
