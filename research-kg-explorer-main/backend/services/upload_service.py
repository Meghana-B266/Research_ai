
import asyncio
import logging

from copy import deepcopy
from datetime import datetime, timezone

from database.neo4j_client import neo4j_client

from services.graph_service import (
    save_paper,
    save_claim,
    save_negative_result,
)

from services.pdf_service import find_citation_context

from services.llm_service import (
    extract_paper_entities,
    verify_claim,
    detect_negative_results,
    analyze_citation_context,
)

from services.task_manager import task_manager


logger = logging.getLogger(__name__)


# ============================================================
# UPLOAD JOB STORAGE
# ============================================================

upload_jobs: dict[str, dict] = {}


# ============================================================
# TIME HELPER
# ============================================================

def current_time() -> str:

    return datetime.now(
        timezone.utc
    ).isoformat()


# ============================================================
# CREATE UPLOAD JOB
# ============================================================

def create_upload_job(
    paper_id: str,
    filename: str
) -> dict:

    job = {
        "paper_id": paper_id,
        "filename": filename,
        "title": filename,
        "status": "queued",
        "progress": 10,
        "message": "PDF received. Waiting for AI processing.",
        "graph_ready": False,
        "error": None,
        "task_id": None,
        "created_at": current_time(),
        "updated_at": current_time()
    }

    upload_jobs[paper_id] = job

    return deepcopy(job)


# ============================================================
# UPDATE UPLOAD JOB
# ============================================================

def update_upload_job(
    paper_id: str,
    **updates
):

    job = upload_jobs.get(paper_id)

    if not job:
        return

    job.update(updates)

    job["updated_at"] = current_time()

    task_id = job.get("task_id")

    if task_id:

        task_manager.update_progress(
            task_id,
            job.get("progress", 0),
            job.get("message", "")
        )


# ============================================================
# GET UPLOAD STATUS
# ============================================================

def get_upload_status(paper_id: str):

    job = upload_jobs.get(paper_id)

    if not job:
        return None

    task_id = job.get("task_id")

    if task_id:

        task = task_manager.get_task(task_id)

        if task:

            if task["status"] == "cancelled":

                job["status"] = "cancelled"

                job["message"] = "Upload processing cancelled."

            elif task["status"] == "failed":

                job["status"] = "failed"

                job["error"] = (
                    job.get("error")
                    or task.get("error")
                )

            elif task["status"] == "queued":

                job["message"] = (
                    "PDF received. Waiting for AI resources..."
                )

    return deepcopy(job)


# ============================================================
# CHECK ACTIVE PROCESSING
# ============================================================

def is_processing(paper_id: str) -> bool:

    active_task = task_manager.find_active_task(
        task_type="pdf_upload",
        resource_id=paper_id
    )

    if active_task:
        return True

    job = get_upload_status(paper_id)

    if not job:
        return False

    return job["status"] in {
        "queued",
        "extracting",
        "saving",
        "analyzing"
    }


# ============================================================
# CHECK DUPLICATE PAPER
# ============================================================

async def check_existing_paper(paper_id: str):

    records = await neo4j_client.run(
        """
        MATCH (p:Paper {id: $paper_id})
        WHERE p.full_text IS NOT NULL

        RETURN
            p.id AS paper_id,
            p.title AS title,
            p.year AS year

        LIMIT 1
        """,
        paper_id=paper_id
    )

    return records[0] if records else None


# ============================================================
# PROCESS UPLOADED PDF
# ============================================================

async def process_uploaded_paper(
    paper_id: str,
    filename: str,
    full_text: str
):

    try:

        # ====================================================
        # STEP 1: EXTRACT RESEARCH ENTITIES
        # ====================================================

        update_upload_job(
            paper_id,
            status="extracting",
            progress=20,
            message="AI is extracting paper information..."
        )

        entities = await extract_paper_entities(
            full_text
        )

        if (
            not entities.get("title")
            or entities["title"] == "Unknown Title"
        ):

            raise RuntimeError(
                "AI could not extract paper metadata. "
                "Check Ollama and try again."
            )

        entities["id"] = paper_id


        # ====================================================
        # STEP 2: BUILD KNOWLEDGE GRAPH
        # ====================================================

        update_upload_job(
            paper_id,
            status="saving",
            progress=45,
            message="Building the knowledge graph...",
            title=entities.get("title", filename)
        )

        saved_id = await save_paper(
            entities,
            full_text
        )

        update_upload_job(
            paper_id,
            status="analyzing",
            progress=60,
            message=(
                "Knowledge graph is ready. "
                "Running detailed AI analysis..."
            ),
            graph_ready=True,
            saved_paper_id=saved_id,
            authors=entities.get("authors", []),
            year=entities.get("year"),
            keywords=entities.get("keywords", []),
            methods=entities.get("methods", [])
        )

        warnings = []


        # ====================================================
        # STEP 3: CLAIM VERIFICATION
        # ====================================================

        claims = (
            entities.get("claims") or []
        )[:5]

        for index, claim in enumerate(claims):

            progress = 60 + int(
                index / max(len(claims), 1) * 15
            )

            update_upload_job(
                paper_id,
                progress=progress,
                message=(
                    f"Verifying claim {index + 1} "
                    f"of {len(claims)}..."
                )
            )

            try:

                analysis = await verify_claim(
                    claim,
                    full_text[:3000]
                )

                if analysis.get("strength") == "unknown":

                    warnings.append(
                        f"Claim {index + 1} "
                        "could not be verified."
                    )

                await save_claim(
                    saved_id,
                    claim,
                    analysis
                )

            except Exception as exc:

                logger.warning(
                    "Claim verification failed: %s",
                    exc
                )

                warnings.append(
                    f"Claim {index + 1} processing failed."
                )


        # ====================================================
        # STEP 4: NEGATIVE RESULT DETECTION
        # ====================================================

        update_upload_job(
            paper_id,
            progress=78,
            message="Detecting negative results..."
        )

        try:

            negative_results = (
                await detect_negative_results(
                    full_text
                )
            )

            if isinstance(negative_results, dict):

                negative_results = (
                    negative_results.get("results", [])
                )

            for result in negative_results or []:

                if not isinstance(result, dict):
                    continue

                await save_negative_result(
                    saved_id,
                    result.get("phrase", ""),
                    result.get("context", ""),
                    result.get("type", "")
                )

        except Exception as exc:

            logger.warning(
                "Negative result detection failed: %s",
                exc
            )

            warnings.append(
                "Negative result processing failed."
            )


        # ====================================================
        # STEP 5: CITATION CONTEXT ANALYSIS
        # ====================================================

        citations = (
            entities.get("citations") or []
        )[:5]

        for index, citation in enumerate(citations):

            progress = 85 + int(
                index / max(len(citations), 1) * 14
            )

            update_upload_job(
                paper_id,
                progress=progress,
                message=(
                    f"Analyzing citation {index + 1} "
                    f"of {len(citations)}..."
                )
            )

            title = citation.get("title", "")

            if not title:
                continue

            try:

                context = find_citation_context(
                    full_text,
                    title
                )

                if not context:
                    continue

                analysis = (
                    await analyze_citation_context(
                        context,
                        title
                    )
                )

                await neo4j_client.run(
                    """
                    MATCH
                        (p:Paper {id: $pid})
                        -[r:CITES]->
                        (ref:Paper {title: $title})

                    SET
                        r.intent = $intent,
                        r.sentiment = $sentiment,
                        r.explanation = $explanation
                    """,

                    pid=saved_id,

                    title=title,

                    intent=analysis.get(
                        "type", "mentioning"
                    ),

                    sentiment=analysis.get(
                        "sentiment", "neutral"
                    ),

                    explanation=analysis.get(
                        "explanation", ""
                    )
                )

            except Exception as exc:

                logger.warning(
                    "Citation analysis failed: %s",
                    exc
                )

                warnings.append(
                    f"Citation {index + 1} processing failed."
                )


        # ====================================================
        # STEP 6: COMPLETE UPLOAD
        # ====================================================

        update_upload_job(
            paper_id,
            status="completed",
            progress=100,
            graph_ready=True,
            warnings=warnings,
            message=(
                "Paper processed with some analysis warnings."
                if warnings
                else "Paper processing finished successfully."
            )
        )

        logger.info(
            "PDF processing completed: %s",
            filename
        )

        return get_upload_status(paper_id)


    # ========================================================
    # HANDLE CANCELLATION
    # ========================================================

    except asyncio.CancelledError:

        update_upload_job(
            paper_id,
            status="cancelled",
            message="PDF processing cancelled."
        )

        logger.info(
            "PDF processing cancelled: %s",
            filename
        )

        raise


    # ========================================================
    # HANDLE PROCESSING ERRORS
    # ========================================================

    except Exception as exc:

        logger.exception(
            "PDF processing failed: %s",
            filename
        )

        update_upload_job(
            paper_id,
            status="failed",
            message="PDF processing failed.",
            error=str(exc)
        )

        # Notify the centralized task manager.
        raise


# ============================================================
# START CENTRALIZED BACKGROUND UPLOAD
# ============================================================

def start_upload_processing(
    paper_id: str,
    filename: str,
    full_text: str
) -> dict:

    existing_task = task_manager.find_active_task(
        task_type="pdf_upload",
        resource_id=paper_id
    )

    if existing_task:

        job = get_upload_status(paper_id)

        if job:
            return {
                **job,
                "duplicate": True
            }

        raise RuntimeError(
            "An upload task already exists."
        )

    create_upload_job(
        paper_id,
        filename
    )

    async def operation(task_id: str):

        update_upload_job(
            paper_id,
            task_id=task_id
        )

        return await process_uploaded_paper(
            paper_id,
            filename,
            full_text
        )

    try:

        task = task_manager.start_task(
            task_type="pdf_upload",
            title=f"PDF Upload: {filename}",
            resource_id=paper_id,
            operation=operation,
            metadata={
                "paper_id": paper_id,
                "filename": filename,
                "page": "/upload"
            },
            requires_ai=True,
            prevent_duplicate=True
        )

    except Exception:

        upload_jobs.pop(paper_id, None)

        raise

    update_upload_job(
        paper_id,
        task_id=task["id"]
    )

    return {
        **get_upload_status(paper_id),
        "duplicate": task.get("duplicate", False)
    }
