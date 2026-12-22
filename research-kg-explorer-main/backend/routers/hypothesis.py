
"""
Hypothesis Engine Router.

Features:
- Background hypothesis generation
- Centralized task management
- Duplicate task prevention
- Progress tracking
- Result recovery across page navigation
- Controlled AI concurrency
"""

import logging

from fastapi import APIRouter, HTTPException

from services.graph_service import (
    build_graph_summary,
)

from services.llm_service import (
    generate_hypothesis,
)

from services.task_manager import (
    task_manager,
    ACTIVE_STATUSES,
)


router = APIRouter()

logger = logging.getLogger(__name__)


# ============================================================
# CONFIGURATION
# ============================================================

TASK_TYPE = "hypothesis"

RESOURCE_ID = "knowledge_graph"


# ============================================================
# GET LATEST HYPOTHESIS TASK
# ============================================================

def get_latest_hypothesis_task():

    tasks = task_manager.get_tasks_by_type(
        TASK_TYPE
    )

    for task in tasks:

        if task.get("resource_id") == RESOURCE_ID:

            return task_manager.get_task(
                task["id"]
            )

    return None


# ============================================================
# FORMAT TASK RESPONSE
# ============================================================

def format_task_response(task: dict):

    result = task.get("result") or {}

    if not isinstance(result, dict):
        result = {}

    return {

        **result,

        "task_id": task["id"],

        "status": task["status"],

        "progress": task["progress"],

        "message": task["message"],

        "error": task.get("error"),

        "hypotheses": result.get(
            "hypotheses", []
        ),

        "created_at": task.get("created_at"),

        "completed_at": task.get("completed_at"),

        "duplicate": task.get(
            "duplicate", False
        )
    }


# ============================================================
# BACKGROUND HYPOTHESIS GENERATION
# ============================================================

async def process_hypothesis_generation(
    task_id: str
):

    logger.info(
        "Hypothesis generation started: %s",
        task_id
    )

    # ========================================================
    # STEP 1: ANALYZE KNOWLEDGE GRAPH
    # ========================================================

    task_manager.update_progress(
        task_id,
        10,
        "Analyzing knowledge graph..."
    )

    summary = await build_graph_summary()

    if not summary:

        raise RuntimeError(
            "Knowledge graph is empty or unavailable."
        )

    # ========================================================
    # STEP 2: IDENTIFY RESEARCH PATTERNS
    # ========================================================

    task_manager.update_progress(
        task_id,
        30,
        "Preparing graph patterns and research context..."
    )

    # ========================================================
    # STEP 3: GENERATE AI HYPOTHESES
    # ========================================================

    task_manager.update_progress(
        task_id,
        50,
        "AI is generating research hypotheses..."
    )

    result = await generate_hypothesis(
        summary
    )

    if not isinstance(result, dict):

        raise RuntimeError(
            "Invalid response from the AI model."
        )

    if not isinstance(
        result.get("hypotheses"), list
    ):

        raise RuntimeError(
            "AI did not return a valid hypothesis list."
        )

    # ========================================================
    # STEP 4: VALIDATE GENERATED HYPOTHESES
    # ========================================================

    task_manager.update_progress(
        task_id,
        85,
        "Validating generated hypotheses..."
    )

    valid_hypotheses = []

    for hypothesis in result["hypotheses"]:

        if not isinstance(hypothesis, dict):
            continue

        title = hypothesis.get("title", "")

        statement = hypothesis.get(
            "hypothesis", ""
        )

        rationale = hypothesis.get(
            "rationale", ""
        )

        connects = hypothesis.get(
            "connects", []
        )

        if not isinstance(title, str):
            title = ""

        if not isinstance(statement, str):
            statement = ""

        if not isinstance(rationale, str):
            rationale = ""

        if not isinstance(connects, list):
            connects = []

        if not statement.strip():
            continue

        valid_hypotheses.append({

            "title": (
                title.strip()
                or "Research Hypothesis"
            ),

            "hypothesis": statement.strip(),

            "rationale": rationale.strip(),

            "connects": [
                item.strip()
                for item in connects
                if isinstance(item, str)
                and item.strip()
            ]
        })

    # ========================================================
    # STEP 5: PREPARE FINAL RESULT
    # ========================================================

    task_manager.update_progress(
        task_id,
        95,
        "Preparing hypothesis results..."
    )

    logger.info(
        "Generated %s research hypotheses",
        len(valid_hypotheses)
    )

    return {

        **result,

        "hypotheses": valid_hypotheses,

        "count": len(valid_hypotheses),

        "message": (
            "Hypotheses generated successfully."
            if valid_hypotheses
            else "No valid hypotheses were generated."
        )
    }


# ============================================================
# START BACKGROUND HYPOTHESIS GENERATION
# ============================================================

@router.post("/generate", status_code=202)
async def generate_hypotheses():

    # Prevent duplicate generation.
    existing_task = task_manager.find_active_task(
        task_type=TASK_TYPE,
        resource_id=RESOURCE_ID
    )

    if existing_task:

        existing_task["duplicate"] = True

        return format_task_response(
            existing_task
        )

    # Submit generation to centralized task manager.
    try:

        task = task_manager.start_task(

            task_type=TASK_TYPE,

            title="Hypothesis Engine",

            resource_id=RESOURCE_ID,

            operation=process_hypothesis_generation,

            metadata={
                "page": "/hypothesis",
                "feature": "Hypothesis Engine"
            },

            requires_ai=True,

            prevent_duplicate=True
        )

    except RuntimeError as exc:

        logger.warning(
            "Unable to start hypothesis task: %s",
            exc
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to start hypothesis generation."
        )

    return format_task_response(task)


# ============================================================
# GET LATEST HYPOTHESIS STATUS AND RESULT
# ============================================================

@router.get("/status")
async def get_hypothesis_status():

    task = get_latest_hypothesis_task()

    if not task:

        return {

            "task_id": None,

            "status": "not_generated",

            "progress": 0,

            "message": (
                "No hypotheses have been generated yet."
            ),

            "hypotheses": [],

            "error": None
        }

    return format_task_response(task)


# ============================================================
# GET SPECIFIC HYPOTHESIS TASK
# ============================================================

@router.get("/status/{task_id}")
async def get_hypothesis_task_status(
    task_id: str
):

    task = task_manager.get_task(
        task_id
    )

    if not task:

        raise HTTPException(
            status_code=404,
            detail="Hypothesis task not found."
        )

    if task["type"] != TASK_TYPE:

        raise HTTPException(
            status_code=404,
            detail="Invalid hypothesis task."
        )

    return format_task_response(task)


# ============================================================
# CANCEL HYPOTHESIS GENERATION
# ============================================================

@router.post("/cancel")
async def cancel_hypothesis_generation():

    task = task_manager.find_active_task(
        task_type=TASK_TYPE,
        resource_id=RESOURCE_ID
    )

    if not task:

        raise HTTPException(
            status_code=404,
            detail="No active hypothesis generation found."
        )

    cancelled = task_manager.cancel_task(
        task["id"]
    )

    if not cancelled:

        raise HTTPException(
            status_code=409,
            detail="Unable to cancel hypothesis generation."
        )

    return {

        "task_id": task["id"],

        "status": "success",

        "message": "Cancellation requested."
    }


# ============================================================
# CLEAR FINISHED HYPOTHESIS HISTORY
# ============================================================

@router.delete("/history")
async def clear_hypothesis_history():

    active_task = task_manager.find_active_task(
        task_type=TASK_TYPE,
        resource_id=RESOURCE_ID
    )

    if active_task:

        raise HTTPException(
            status_code=409,
            detail=(
                "Hypothesis generation is active. "
                "Wait for it to finish or cancel it first."
            )
        )

    tasks = task_manager.get_tasks_by_type(
        TASK_TYPE
    )

    deleted_count = 0

    for task in tasks:

        if task["status"] not in ACTIVE_STATUSES:

            deleted = task_manager.delete_task(
                task["id"]
            )

            if deleted:
                deleted_count += 1

    return {

        "status": "success",

        "deleted_count": deleted_count,

        "message": "Hypothesis history cleared."
    }
