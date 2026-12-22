
"""
Analysis Router.

Features:
- Claim Verification
- Negative Results Detection
- Citation Context Analysis
- Background Claim Verification
- Centralized Task Management
- Progress Tracking
- Result Recovery
"""

import json
import hashlib
import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from database.neo4j_client import neo4j_client

from services.llm_service import verify_claim

from services.task_manager import (
    task_manager,
    ACTIVE_STATUSES,
)


router = APIRouter()

logger = logging.getLogger(__name__)

TASK_TYPE = "claim_verification"


# ============================================================
# GET ALL CLAIMS FOR A RESEARCH PAPER
# ============================================================

@router.get("/claims/{paper_id}")
async def get_paper_claims(
    paper_id: str
):

    rows = await neo4j_client.run(
        """
        MATCH
            (p:Paper {id: $id})
            -[:MAKES_CLAIM]->
            (c:Claim)

        RETURN
            c.text AS text,
            c.strength AS strength,
            c.score AS score,
            c.verdict AS verdict
        """,
        id=paper_id
    )

    return {

        "paper_id": paper_id,

        "claims": rows
    }


# ============================================================
# GET NEGATIVE RESULTS FOR A PAPER
# ============================================================

@router.get("/negative-results/{paper_id}")
async def get_negative_results(
    paper_id: str
):

    rows = await neo4j_client.run(
        """
        MATCH
            (p:Paper {id: $id})
            -[:HAS_NEGATIVE_RESULT]->
            (n:NegativeResult)

        RETURN
            n.phrase AS phrase,
            n.context AS context,
            n.type AS type
        """,
        id=paper_id
    )

    return {

        "paper_id": paper_id,

        "negative_results": rows
    }


# ============================================================
# GET ALL NEGATIVE RESULTS
# ============================================================

@router.get("/all-negative-results")
async def all_negative_results():

    rows = await neo4j_client.run(
        """
        MATCH
            (p:Paper)
            -[:HAS_NEGATIVE_RESULT]->
            (n:NegativeResult)

        RETURN
            p.title AS paper,
            p.year AS year,
            n.phrase AS phrase,
            n.type AS type

        ORDER BY p.year DESC
        """
    )

    return {
        "results": rows
    }


# ============================================================
# GET CITATION CONTEXT ANALYSIS
# ============================================================

@router.get("/citations/{paper_id}")
async def get_citation_contexts(
    paper_id: str
):

    rows = await neo4j_client.run(
        """
        MATCH
            (p:Paper {id: $id})
            -[r:CITES]->
            (cited:Paper)

        RETURN
            cited.title AS cited_title,
            cited.year AS cited_year,
            r.intent AS intent,
            r.sentiment AS sentiment,
            r.explanation AS explanation
        """,
        id=paper_id
    )

    return {

        "paper_id": paper_id,

        "citations": rows
    }


# ============================================================
# CLAIM VERIFICATION REQUEST MODEL
# ============================================================

class ClaimRequest(BaseModel):

    claim: str

    context: str


# ============================================================
# GENERATE UNIQUE CLAIM FINGERPRINT
# ============================================================

def generate_claim_fingerprint(
    claim: str,
    context: str
) -> str:

    content = json.dumps(
        [claim.strip(), context.strip()],
        ensure_ascii=False
    )

    return hashlib.sha256(
        content.encode("utf-8")
    ).hexdigest()


# ============================================================
# GET LATEST CLAIM VERIFICATION TASK
# ============================================================

def get_latest_claim_task():

    tasks = task_manager.get_tasks_by_type(
        TASK_TYPE
    )

    if not tasks:
        return None

    return task_manager.get_task(
        tasks[0]["id"]
    )


# ============================================================
# FORMAT CLAIM VERIFICATION RESPONSE
# ============================================================

def format_claim_response(task: dict):

    result = task.get("result") or {}

    if not isinstance(result, dict):
        result = {}

    metadata = task.get("metadata") or {}

    return {

        **result,

        "task_id": task["id"],

        "status": task["status"],

        "progress": task["progress"],

        "message": task["message"],

        "error": task.get("error"),

        "claim": metadata.get("claim", ""),

        "context": metadata.get("context", ""),

        "result": (
            result
            if task["status"] == "completed"
            else None
        ),

        "created_at": task.get("created_at"),

        "completed_at": task.get("completed_at"),

        "duplicate": task.get(
            "duplicate", False
        )
    }


# ============================================================
# BACKGROUND CLAIM VERIFICATION
# ============================================================

async def process_claim_verification(
    task_id: str,
    claim: str,
    context: str
):

    logger.info(
        "Claim verification started: %s",
        task_id
    )

    # ========================================================
    # STEP 1: PREPARE CLAIM
    # ========================================================

    task_manager.update_progress(
        task_id,
        10,
        "Preparing research claim..."
    )

    # ========================================================
    # STEP 2: PREPARE EVIDENCE
    # ========================================================

    task_manager.update_progress(
        task_id,
        25,
        "Preparing supporting research context..."
    )

    # ========================================================
    # STEP 3: AI CLAIM VERIFICATION
    # ========================================================

    task_manager.update_progress(
        task_id,
        40,
        "AI is evaluating the claim and evidence..."
    )

    result = await verify_claim(
        claim,
        context
    )

    if not isinstance(result, dict):

        raise RuntimeError(
            "Invalid claim verification response."
        )

    if not result:

        raise RuntimeError(
            "AI returned an empty verification result."
        )

    # ========================================================
    # STEP 4: VALIDATE RESPONSE
    # ========================================================

    task_manager.update_progress(
        task_id,
        85,
        "Preparing verification results..."
    )

    strength = result.get(
        "strength",
        "unknown"
    )

    if not isinstance(strength, str):
        strength = "unknown"

    score = result.get("score", 0)

    if (
        not isinstance(score, (int, float))
        or isinstance(score, bool)
    ):
        score = 0

    verdict = result.get(
        "verdict",
        "Verification result unavailable."
    )

    if not isinstance(verdict, str):

        verdict = (
            "Verification result unavailable."
        )

    evidence_found = result.get(
        "evidence_found",
        []
    )

    gaps = result.get(
        "gaps",
        []
    )

    # Preserve the existing AI response format.
    # Evidence and gaps may be strings or lists.

    if not isinstance(
        evidence_found,
        (str, list)
    ):

        evidence_found = []

    if not isinstance(
        gaps,
        (str, list)
    ):

        gaps = []

    warnings = []

    if strength.lower() == "unknown":

        warnings.append(
            "AI could not determine the strength "
            "of the claim from the supplied evidence."
        )

    # ========================================================
    # STEP 5: RETURN FINAL RESULT
    # ========================================================

    task_manager.update_progress(
        task_id,
        95,
        "Finalizing claim verification..."
    )

    logger.info(
        "Claim verification completed: %s",
        task_id
    )

    return {

        **result,

        "claim": claim,

        "strength": strength,

        "score": score,

        "verdict": verdict,

        "evidence_found": evidence_found,

        "gaps": gaps,

        "warnings": warnings
    }


# ============================================================
# START BACKGROUND CLAIM VERIFICATION
# ============================================================

@router.post("/verify-claim", status_code=202)
async def verify_single_claim(
    req: ClaimRequest
):

    claim = req.claim.strip()

    context = req.context.strip()

    # ========================================================
    # VALIDATE USER INPUT
    # ========================================================

    if not claim:

        raise HTTPException(
            status_code=422,
            detail="Please enter a research claim."
        )

    if not context:

        raise HTTPException(
            status_code=422,
            detail="Please provide supporting research context."
        )

    fingerprint = generate_claim_fingerprint(
        claim,
        context
    )

    # ========================================================
    # PREVENT DUPLICATE VERIFICATION
    # ========================================================

    existing_task = task_manager.find_active_task(
        task_type=TASK_TYPE,
        resource_id=fingerprint
    )

    if existing_task:

        existing_task["duplicate"] = True

        return format_claim_response(
            existing_task
        )

    # ========================================================
    # DEFINE BACKGROUND OPERATION
    # ========================================================

    async def operation(task_id: str):

        return await process_claim_verification(
            task_id,
            claim,
            context
        )

    # ========================================================
    # SUBMIT TO CENTRALIZED TASK MANAGER
    # ========================================================

    try:

        task = task_manager.start_task(

            task_type=TASK_TYPE,

            title=(
                "Claim Verification: "
                + claim[:70]
            ),

            resource_id=fingerprint,

            operation=operation,

            metadata={

                "claim": claim,

                "context": context,

                "fingerprint": fingerprint,

                "page": "/analysis"
            },

            requires_ai=True,

            prevent_duplicate=True
        )

    except RuntimeError as exc:

        logger.warning(
            "Unable to start claim verification: %s",
            exc
        )

        raise HTTPException(
            status_code=503,
            detail="Unable to start claim verification."
        )

    return format_claim_response(task)


# ============================================================
# GET LATEST CLAIM VERIFICATION STATUS
# ============================================================

@router.get("/verify-claim/status")
async def get_claim_verification_status():

    task = get_latest_claim_task()

    if not task:

        return {

            "task_id": None,

            "status": "not_generated",

            "progress": 0,

            "message": (
                "No claim verification has been started."
            ),

            "claim": "",

            "context": "",

            "result": None,

            "error": None
        }

    return format_claim_response(task)


# ============================================================
# GET SPECIFIC CLAIM VERIFICATION TASK
# ============================================================

@router.get("/verify-claim/status/{task_id}")
async def get_claim_task_status(
    task_id: str
):

    task = task_manager.get_task(
        task_id
    )

    if not task:

        raise HTTPException(
            status_code=404,
            detail="Claim verification task not found."
        )

    if task["type"] != TASK_TYPE:

        raise HTTPException(
            status_code=404,
            detail="Invalid claim verification task."
        )

    return format_claim_response(task)


# ============================================================
# GET CLAIM VERIFICATION HISTORY
# ============================================================

@router.get("/verify-claim/history")
async def get_claim_verification_history():

    tasks = task_manager.get_tasks_by_type(
        TASK_TYPE
    )

    history = []

    for task in tasks:

        full_task = task_manager.get_task(
            task["id"]
        )

        if full_task:

            history.append(
                format_claim_response(full_task)
            )

    return {

        "tasks": history,

        "count": len(history)
    }


# ============================================================
# CANCEL CLAIM VERIFICATION
# ============================================================

@router.post("/verify-claim/cancel/{task_id}")
async def cancel_claim_verification(
    task_id: str
):

    task = task_manager.get_task(
        task_id
    )

    if not task or task["type"] != TASK_TYPE:

        raise HTTPException(
            status_code=404,
            detail="Claim verification task not found."
        )

    if task["status"] not in ACTIVE_STATUSES:

        raise HTTPException(
            status_code=409,
            detail="Claim verification has already finished."
        )

    cancelled = task_manager.cancel_task(
        task_id
    )

    if not cancelled:

        raise HTTPException(
            status_code=409,
            detail="Unable to cancel claim verification."
        )

    return {

        "task_id": task_id,

        "status": "success",

        "message": "Cancellation requested."
    }


# ============================================================
# CLEAR FINISHED CLAIM VERIFICATION HISTORY
# ============================================================

@router.delete("/verify-claim/history")
async def clear_claim_verification_history():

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

        "message": (
            "Finished claim verification history cleared."
        )
    }
