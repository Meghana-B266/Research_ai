
"""
Background Task API.

Provides endpoints for monitoring background tasks
from any frontend page.

Features:
- List all tasks
- Retrieve active tasks
- Retrieve task statistics
- Filter tasks by type
- Retrieve individual task status and result
- Cancel tasks
- Delete completed tasks
- Clear finished task history
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Optional

from services.task_manager import (
    task_manager,
    ACTIVE_STATUSES,
    TERMINAL_STATUSES,
)


router = APIRouter()


# ============================================================
# GET ALL BACKGROUND TASKS
# ============================================================

@router.get("/")
async def get_all_tasks(
    status: Optional[str] = Query(default=None),
    task_type: Optional[str] = Query(default=None),
    include_results: bool = Query(default=False),
):

    tasks = task_manager.get_all_tasks(
        include_results=include_results
    )

    # Filter by task status.
    if status:

        valid_statuses = (
            ACTIVE_STATUSES | TERMINAL_STATUSES
        )

        if status not in valid_statuses:

            raise HTTPException(
                status_code=400,
                detail="Invalid task status."
            )

        tasks = [
            task
            for task in tasks
            if task["status"] == status
        ]

    # Filter by task type.
    if task_type:

        tasks = [
            task
            for task in tasks
            if task["type"] == task_type
        ]

    return {
        "tasks": tasks,
        "count": len(tasks),
        "statistics": task_manager.get_statistics()
    }


# ============================================================
# GET ACTIVE TASKS
# ============================================================

@router.get("/active")
async def get_active_tasks():

    tasks = task_manager.get_active_tasks()

    return {

        "tasks": tasks,

        "count": len(tasks),

        "queued": sum(
            task["status"] == "queued"
            for task in tasks
        ),

        "running": sum(
            task["status"] == "running"
            for task in tasks
        )
    }


# ============================================================
# GET TASK STATISTICS
# ============================================================

@router.get("/statistics")
async def get_task_statistics():

    return task_manager.get_statistics()


# ============================================================
# GET COMPLETED TASKS
# ============================================================

@router.get("/completed")
async def get_completed_tasks():

    tasks = [

        task

        for task in task_manager.get_all_tasks()

        if task["status"] == "completed"
    ]

    return {
        "tasks": tasks,
        "count": len(tasks)
    }


# ============================================================
# GET FAILED TASKS
# ============================================================

@router.get("/failed")
async def get_failed_tasks():

    tasks = [

        task

        for task in task_manager.get_all_tasks()

        if task["status"] == "failed"
    ]

    return {
        "tasks": tasks,
        "count": len(tasks)
    }


# ============================================================
# GET TASKS BY TYPE
# ============================================================

@router.get("/type/{task_type}")
async def get_tasks_by_type(task_type: str):

    tasks = task_manager.get_tasks_by_type(
        task_type
    )

    return {
        "task_type": task_type,
        "tasks": tasks,
        "count": len(tasks)
    }


# ============================================================
# CLEAR FINISHED TASK HISTORY
# ============================================================

@router.delete("/finished")
async def clear_finished_tasks():

    deleted_count = (
        task_manager.clear_finished_tasks()
    )

    return {

        "status": "success",

        "message": (
            "Finished task history cleared."
        ),

        "deleted_count": deleted_count,

        "statistics": (
            task_manager.get_statistics()
        )
    }


# ============================================================
# GET INDIVIDUAL TASK STATUS
# ============================================================

@router.get("/{task_id}")
async def get_task(task_id: str):

    task = task_manager.get_task(task_id)

    if task is None:

        raise HTTPException(
            status_code=404,
            detail="Task not found."
        )

    return task


# ============================================================
# GET INDIVIDUAL TASK RESULT
# ============================================================

@router.get("/{task_id}/result")
async def get_task_result(task_id: str):

    task = task_manager.get_task(task_id)

    if task is None:

        raise HTTPException(
            status_code=404,
            detail="Task not found."
        )

    # Task is still processing.
    if task["status"] in ACTIVE_STATUSES:

        return {

            "task_id": task_id,

            "status": task["status"],

            "progress": task["progress"],

            "message": task["message"],

            "result": None
        }

    # Task failed.
    if task["status"] == "failed":

        return {

            "task_id": task_id,

            "status": "failed",

            "error": task["error"],

            "result": None
        }

    # Task was cancelled.
    if task["status"] == "cancelled":

        return {

            "task_id": task_id,

            "status": "cancelled",

            "message": "Task was cancelled.",

            "result": None
        }

    # Task completed successfully.
    return {

        "task_id": task_id,

        "status": "completed",

        "progress": 100,

        "result": task["result"],

        "completed_at": task["completed_at"]
    }


# ============================================================
# CANCEL BACKGROUND TASK
# ============================================================

@router.post("/{task_id}/cancel")
async def cancel_task(task_id: str):

    task = task_manager.get_task(task_id)

    if task is None:

        raise HTTPException(
            status_code=404,
            detail="Task not found."
        )

    if task["status"] in TERMINAL_STATUSES:

        raise HTTPException(
            status_code=409,
            detail="Task has already finished."
        )

    cancelled = task_manager.cancel_task(
        task_id
    )

    if not cancelled:

        raise HTTPException(
            status_code=409,
            detail="Unable to cancel task."
        )

    return {

        "task_id": task_id,

        "status": "success",

        "message": "Cancellation requested.",

        "task": task_manager.get_task(task_id)
    }


# ============================================================
# DELETE INDIVIDUAL FINISHED TASK
# ============================================================

@router.delete("/{task_id}")
async def delete_task(task_id: str):

    task = task_manager.get_task(task_id)

    if task is None:

        raise HTTPException(
            status_code=404,
            detail="Task not found."
        )

    if task["status"] in ACTIVE_STATUSES:

        raise HTTPException(

            status_code=409,

            detail=(
                "Cannot delete an active task. "
                "Cancel it first and wait for it to stop."
            )
        )

    deleted = task_manager.delete_task(
        task_id
    )

    if not deleted:

        raise HTTPException(
            status_code=409,
            detail="Unable to delete task."
        )

    return {

        "task_id": task_id,

        "status": "success",

        "message": "Task removed from history."
    }
