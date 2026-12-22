
"""
Smart Reading Path API.

Features:
- Background reading path generation
- Centralized task management
- Duplicate generation prevention
- Neo4j caching
- Reading path regeneration
- Task status tracking
"""

import json
import hashlib
import logging

from fastapi import APIRouter, HTTPException, Query

from database.neo4j_client import neo4j_client

from services.reading_path_service import (
    generate_reading_path,
)

from services.task_manager import (
    task_manager,
    ACTIVE_STATUSES,
)


router = APIRouter()

logger = logging.getLogger(__name__)

CACHE_VERSION = "reading-path-v2"


# ============================================================
# FETCH PAPER
# ============================================================

async def get_paper(paper_id: str):

    records = await neo4j_client.run(
        """
        MATCH (p:Paper {id: $paper_id})
        WHERE p.full_text IS NOT NULL

        RETURN
            p.id AS id,
            p.title AS title,
            p.year AS year,
            p.abstract AS abstract,
            p.full_text AS full_text,
            p.reading_path_json AS cached_json,
            p.reading_path_fingerprint AS cached_fingerprint
        """,
        paper_id=paper_id
    )

    if not records:

        raise HTTPException(
            status_code=404,
            detail="Research paper not found."
        )

    return records[0]


# ============================================================
# GENERATE PAPER FINGERPRINT
# ============================================================

def get_fingerprint(paper: dict) -> str:

    content = json.dumps(
        [
            CACHE_VERSION,
            paper.get("title"),
            paper.get("year"),
            paper.get("abstract"),
            paper.get("full_text")
        ],
        ensure_ascii=False,
        default=str
    )

    return hashlib.sha256(
        content.encode("utf-8")
    ).hexdigest()


# ============================================================
# GET CACHED READING PATH
# ============================================================

def get_cached_reading_path(paper: dict):

    cached_json = paper.get("cached_json")

    if not cached_json:
        return None

    fingerprint = get_fingerprint(paper)

    if paper.get("cached_fingerprint") != fingerprint:
        return None

    try:

        result = json.loads(cached_json)

        if not isinstance(result, dict):
            return None

        if not isinstance(
            result.get("reading_path"), list
        ):
            return None

        return {
            **result,
            "status": "success",
            "cached": True
        }

    except (ValueError, TypeError):

        logger.warning(
            "Invalid reading path cache for %s",
            paper.get("id")
        )

        return None


# ============================================================
# EMPTY READING PATH RESPONSE
# ============================================================

def empty_response(
    paper: dict,
    status: str = "not_generated",
    message: str = ""
):

    return {
        "paper_id": paper["id"],
        "title": paper.get("title") or "Untitled",
        "status": status,
        "cached": False,
        "reading_path": [],
        "total_sections": 0,
        "total_estimated_minutes": 0,
        "message": message
    }


# ============================================================
# FORMAT ACTIVE TASK RESPONSE
# ============================================================

def task_response(
    paper: dict,
    task: dict
):

    task_status = task["status"]

    status = (
        "generating"
        if task_status == "running"
        else task_status
    )

    return {
        **empty_response(
            paper,
            status=status,
            message=task["message"]
        ),

        "task_id": task["id"],

        "task_status": task_status,

        "progress": task["progress"],

        "error": task.get("error"),

        "duplicate": task.get(
            "duplicate", False
        )
    }


# ============================================================
# FIND LATEST READING PATH TASK
# ============================================================

def get_latest_task(paper: dict):

    fingerprint = get_fingerprint(paper)

    tasks = task_manager.get_tasks_by_type(
        "reading_path"
    )

    for task in tasks:

        if task.get("resource_id") != paper["id"]:
            continue

        metadata = task.get("metadata") or {}

        if metadata.get("fingerprint") != fingerprint:
            continue

        return task

    return None


# ============================================================
# SAVE READING PATH IN NEO4J
# ============================================================

async def save_reading_path(
    paper: dict,
    result: dict
):

    serialized_result = json.dumps(
        result,
        ensure_ascii=False
    )

    fingerprint = get_fingerprint(paper)

    records = await neo4j_client.run(
        """
        MATCH (p:Paper {id: $paper_id})

        WHERE p.full_text = $full_text
          AND coalesce(p.title, '') = $title
          AND coalesce(p.abstract, '') = $abstract
          AND coalesce(p.year, -1) = $year

        SET p.reading_path_json = $reading_path,
            p.reading_path_fingerprint = $fingerprint,
            p.reading_path_updated_at = datetime()

        RETURN p.id AS id
        """,

        paper_id=paper["id"],

        full_text=paper.get("full_text") or "",

        title=paper.get("title") or "",

        abstract=paper.get("abstract") or "",

        year=(
            paper["year"]
            if paper.get("year") is not None
            else -1
        ),

        reading_path=serialized_result,

        fingerprint=fingerprint
    )

    if not records:

        raise RuntimeError(
            "Paper was deleted or modified "
            "during reading path generation."
        )


# ============================================================
# BACKGROUND READING PATH OPERATION
# ============================================================

async def process_reading_path(
    task_id: str,
    paper: dict
):

    paper_id = paper["id"]

    task_manager.update_progress(
        task_id,
        10,
        "Preparing research paper..."
    )

    logger.info(
        "Background reading path started: %s",
        paper_id
    )

    current_paper = await get_paper(paper_id)

    if (
        get_fingerprint(current_paper)
        != get_fingerprint(paper)
    ):

        raise RuntimeError(
            "Research paper has changed."
        )

    task_manager.update_progress(
        task_id,
        20,
        "Generating AI section summaries..."
    )

    # Uses the optimized batch processing service.
    result = await generate_reading_path(
        paper_id
    )

    if not isinstance(result, dict):

        raise RuntimeError(
            "Invalid reading path response."
        )

    sections = result.get("reading_path")

    if not isinstance(sections, list) or not sections:

        raise RuntimeError(
            "No reading sections were generated."
        )

    available_summaries = [
        section
        for section in sections
        if isinstance(section, dict)
        and section.get("summary")
        and not section["summary"].startswith(
            "AI summary unavailable"
        )
    ]

    if not available_summaries:

        raise RuntimeError(
            "AI summaries could not be generated. "
            "Check Ollama."
        )

    task_manager.update_progress(
        task_id,
        90,
        "Saving reading path to Neo4j..."
    )

    result["status"] = "success"

    result["cached"] = False

    # Save the result permanently.
    await save_reading_path(
        paper,
        result
    )

    logger.info(
        "Background reading path completed: %s",
        paper_id
    )

    return result


# ============================================================
# GET READING PATH OR GENERATION STATUS
# ============================================================

@router.get("/{paper_id}")
async def get_reading_path(paper_id: str):

    paper = await get_paper(paper_id)

    # Check whether generation is currently active.
    active_task = task_manager.find_active_task(
        task_type="reading_path",
        resource_id=paper_id
    )

    if active_task:

        return task_response(
            paper,
            active_task
        )

    # Retrieve the latest matching task.
    latest_task = get_latest_task(paper)

    if latest_task:

        if latest_task["status"] in {
            "failed",
            "cancelled"
        }:

            return task_response(
                paper,
                latest_task
            )

    # Load previously generated reading path.
    cached_result = get_cached_reading_path(
        paper
    )

    if cached_result:

        return cached_result

    return empty_response(
        paper,
        status="not_generated",
        message=(
            "No reading path has been generated "
            "for this paper yet."
        )
    )


# ============================================================
# START BACKGROUND READING PATH GENERATION
# ============================================================

@router.post("/{paper_id}/generate")
async def start_reading_path_generation(
    paper_id: str,
    force: bool = Query(default=False)
):

    paper = await get_paper(paper_id)

    full_text = paper.get("full_text") or ""

    if len(full_text.strip()) < 100:

        raise HTTPException(
            status_code=422,
            detail=(
                "Not enough research paper content "
                "is available."
            )
        )

    # Prevent duplicate generation requests.
    active_task = task_manager.find_active_task(
        task_type="reading_path",
        resource_id=paper_id
    )

    if active_task:

        active_task["duplicate"] = True

        return task_response(
            paper,
            active_task
        )

    # Return cached results unless regeneration
    # is explicitly requested.
    latest_task = get_latest_task(paper)

    previous_attempt_failed = (
        latest_task is not None
        and latest_task["status"] in {
            "failed",
            "cancelled"
        }
    )

    if not force and not previous_attempt_failed:

        cached_result = get_cached_reading_path(
            paper
        )

        if cached_result:

            return cached_result

    # Define the operation that runs independently
    # of the frontend page.
    async def operation(task_id: str):

        return await process_reading_path(
            task_id,
            paper
        )

    try:

        task = task_manager.start_task(

            task_type="reading_path",

            title=(
                "Reading Path: "
                + (paper.get("title") or "Untitled")
            ),

            resource_id=paper_id,

            operation=operation,

            metadata={
                "paper_id": paper_id,
                "fingerprint": get_fingerprint(paper),
                "page": "/reading-path"
            },

            requires_ai=True,

            prevent_duplicate=True
        )

    except RuntimeError as exc:

        raise HTTPException(
            status_code=503,
            detail=str(exc)
        )

    return task_response(
        paper,
        task
    )


# ============================================================
# DELETE CACHED READING PATH
# ============================================================

@router.delete("/{paper_id}")
async def delete_reading_path(paper_id: str):

    await get_paper(paper_id)

    active_task = task_manager.find_active_task(
        task_type="reading_path",
        resource_id=paper_id
    )

    if active_task:

        raise HTTPException(
            status_code=409,
            detail=(
                "Reading path generation is active. "
                "Wait for it to finish or cancel the task."
            )
        )

    await neo4j_client.run(
        """
        MATCH (p:Paper {id: $paper_id})

        REMOVE p.reading_path_json,
               p.reading_path_fingerprint,
               p.reading_path_updated_at
        """,
        paper_id=paper_id
    )

    # Remove old reading path task history
    # associated with this paper.
    for task in task_manager.get_tasks_by_type(
        "reading_path"
    ):

        if (
            task.get("resource_id") == paper_id
            and task["status"] not in ACTIVE_STATUSES
        ):

            task_manager.delete_task(
                task["id"]
            )

    return {
        "status": "success",
        "paper_id": paper_id,
        "message": "Reading path cache cleared."
    }
