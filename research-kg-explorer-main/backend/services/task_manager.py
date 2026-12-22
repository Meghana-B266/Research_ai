
"""
Centralized Background Task Manager.

Manages long-running AI operations independently
of frontend page navigation.

Features:
- Background task execution
- Task status tracking
- Progress updates
- Duplicate task prevention
- Controlled concurrency
- Task cancellation
- Error handling
- Result storage
- Task history
"""

import asyncio
import logging
import uuid

from copy import deepcopy
from datetime import datetime, timezone
from typing import Any, Callable, Awaitable, Optional


logger = logging.getLogger(__name__)


# ============================================================
# CONFIGURATION
# ============================================================

MAX_CONCURRENT_AI_TASKS = 1

MAX_TASK_HISTORY = 100

ACTIVE_STATUSES = {
    "queued",
    "running",
}

TERMINAL_STATUSES = {
    "completed",
    "failed",
    "cancelled",
}


# ============================================================
# TIME HELPER
# ============================================================

def current_time() -> str:

    return datetime.now(
        timezone.utc
    ).isoformat()


# ============================================================
# CENTRALIZED TASK MANAGER
# ============================================================

class TaskManager:

    def __init__(self):

        # Stores task information and results.
        self.tasks: dict[str, dict] = {}

        # Stores active asyncio task references.
        self.running_tasks: dict[
            str, asyncio.Task
        ] = {}

        # Limits simultaneous AI operations.
        self.ai_semaphore = asyncio.Semaphore(
            MAX_CONCURRENT_AI_TASKS
        )

        self.accepting_tasks = True


    # ========================================================
    # CREATE TASK
    # ========================================================

    def create_task(
        self,
        task_type: str,
        title: str,
        resource_id: Optional[str] = None,
        metadata: Optional[dict] = None,
    ) -> dict:

        if not self.accepting_tasks:

            raise RuntimeError(
                "Task manager is shutting down."
            )

        task_id = str(uuid.uuid4())

        task = {

            "id": task_id,

            "type": task_type,

            "title": title,

            "resource_id": resource_id,

            "status": "queued",

            "progress": 0,

            "message": "Waiting to start...",

            "result": None,

            "error": None,

            "metadata": deepcopy(metadata or {}),

            "created_at": current_time(),

            "updated_at": current_time(),

            "started_at": None,

            "completed_at": None,
        }

        self.tasks[task_id] = task

        logger.info(
            "Task created: %s (%s)",
            task_id,
            task_type
        )

        self.cleanup_history()

        return deepcopy(task)


    # ========================================================
    # UPDATE TASK
    # ========================================================

    def update_task(
        self,
        task_id: str,
        **updates
    ):

        task = self.tasks.get(task_id)

        if not task:
            return

        if task["status"] in TERMINAL_STATUSES:
            return

        task.update(updates)

        task["updated_at"] = current_time()


    # ========================================================
    # UPDATE PROGRESS
    # ========================================================

    def update_progress(
        self,
        task_id: str,
        progress: int,
        message: Optional[str] = None,
    ):

        task = self.tasks.get(task_id)

        if not task:
            return

        progress = max(
            0,
            min(99, int(progress))
        )

        updates = {
            "progress": max(
                task["progress"],
                progress
            )
        }

        if message is not None:

            updates["message"] = message

        self.update_task(
            task_id,
            **updates
        )


    # ========================================================
    # GET SINGLE TASK
    # ========================================================

    def get_task(
        self,
        task_id: str
    ) -> Optional[dict]:

        task = self.tasks.get(task_id)

        return deepcopy(task) if task else None


    # ========================================================
    # GET ALL TASKS
    # ========================================================

    def get_all_tasks(
        self,
        include_results: bool = False,
    ) -> list[dict]:

        tasks = sorted(
            self.tasks.values(),
            key=lambda task: task["created_at"],
            reverse=True
        )

        results = []

        for task in tasks:

            item = {
                key: deepcopy(value)
                for key, value in task.items()
                if include_results or key != "result"
            }

            results.append(item)

        return results


    # ========================================================
    # GET ACTIVE TASKS
    # ========================================================

    def get_active_tasks(self) -> list[dict]:

        return [
            task
            for task in self.get_all_tasks()
            if task["status"] in ACTIVE_STATUSES
        ]


    # ========================================================
    # GET TASKS BY TYPE
    # ========================================================

    def get_tasks_by_type(
        self,
        task_type: str
    ) -> list[dict]:

        return [
            task
            for task in self.get_all_tasks()
            if task["type"] == task_type
        ]


    # ========================================================
    # DUPLICATE TASK DETECTION
    # ========================================================

    def find_active_task(
        self,
        task_type: str,
        resource_id: Optional[str] = None,
    ) -> Optional[dict]:

        for task in self.tasks.values():

            if (

                task["type"] == task_type

                and task["resource_id"] == resource_id

                and task["status"] in ACTIVE_STATUSES

            ):

                return deepcopy(task)

        return None


    # ========================================================
    # COMPLETE TASK
    # ========================================================

    def complete_task(
        self,
        task_id: str,
        result: Any = None,
    ):

        self.update_task(

            task_id,

            status="completed",

            progress=100,

            message="Task completed successfully.",

            result=result,

            error=None,

            completed_at=current_time()
        )

        logger.info(
            "Task completed: %s",
            task_id
        )


    # ========================================================
    # FAIL TASK
    # ========================================================

    def fail_task(
        self,
        task_id: str,
        error: str,
    ):

        self.update_task(

            task_id,

            status="failed",

            message="Task execution failed.",

            error=error,

            completed_at=current_time()
        )

        logger.error(
            "Task failed: %s - %s",
            task_id,
            error
        )


    # ========================================================
    # BACKGROUND TASK EXECUTION
    # ========================================================

    async def execute_task(
        self,
        task_id: str,
        operation: Callable[
            [str], Awaitable[Any]
        ],
        requires_ai: bool = True,
    ):

        async def run_operation():

            self.update_task(

                task_id,

                status="running",

                progress=1,

                message="Processing task...",

                started_at=current_time()
            )

            result = await operation(task_id)

            self.complete_task(
                task_id,
                result
            )

        try:

            if requires_ai:

                self.update_task(

                    task_id,

                    message="Waiting for AI resources..."
                )

                async with self.ai_semaphore:

                    await run_operation()

            else:

                await run_operation()

        except asyncio.CancelledError:

            self.update_task(

                task_id,

                status="cancelled",

                message="Task cancelled.",

                completed_at=current_time()
            )

            logger.info(
                "Task cancelled: %s",
                task_id
            )

            raise

        except Exception:

            logger.exception(
                "Background task execution failed: %s",
                task_id
            )

            self.fail_task(

                task_id,

                "Processing failed. Check the backend logs."
            )

        finally:

            self.running_tasks.pop(
                task_id,
                None
            )

            self.cleanup_history()


    # ========================================================
    # START BACKGROUND TASK
    # ========================================================

    def start_task(
        self,
        task_type: str,
        title: str,
        operation: Callable[
            [str], Awaitable[Any]
        ],
        resource_id: Optional[str] = None,
        metadata: Optional[dict] = None,
        requires_ai: bool = True,
        prevent_duplicate: bool = True,
    ) -> dict:

        if not self.accepting_tasks:

            raise RuntimeError(
                "Task manager is shutting down."
            )

        # Ensure this method is called inside an async server.
        loop = asyncio.get_running_loop()

        if prevent_duplicate:

            existing_task = self.find_active_task(

                task_type,

                resource_id
            )

            if existing_task:

                existing_task["duplicate"] = True

                return existing_task

        task = self.create_task(

            task_type=task_type,

            title=title,

            resource_id=resource_id,

            metadata=metadata
        )

        task_id = task["id"]

        background_task = loop.create_task(

            self.execute_task(

                task_id=task_id,

                operation=operation,

                requires_ai=requires_ai
            ),

            name=f"{task_type}:{task_id}"
        )

        self.running_tasks[task_id] = (
            background_task
        )

        # Also handles cancellation before execution starts.
        background_task.add_done_callback(

            lambda finished, tid=task_id:
                self.handle_task_done(tid, finished)
        )

        task["duplicate"] = False

        return task


    # ========================================================
    # HANDLE FINISHED ASYNCIO TASK
    # ========================================================

    def handle_task_done(
        self,
        task_id: str,
        finished: asyncio.Task,
    ):

        self.running_tasks.pop(
            task_id,
            None
        )

        task = self.tasks.get(task_id)

        if task and task["status"] in ACTIVE_STATUSES:

            if finished.cancelled():

                self.update_task(

                    task_id,

                    status="cancelled",

                    message="Task cancelled.",

                    completed_at=current_time()
                )

            elif finished.exception() is not None:

                self.fail_task(
                    task_id,
                    "Unexpected background task error."
                )

        self.cleanup_history()


    # ========================================================
    # CANCEL TASK
    # ========================================================

    def cancel_task(
        self,
        task_id: str
    ) -> bool:

        task = self.tasks.get(task_id)

        if not task:
            return False

        if task["status"] not in ACTIVE_STATUSES:
            return False

        running_task = self.running_tasks.get(
            task_id
        )

        if running_task and not running_task.done():

            self.update_task(
                task_id,
                message="Cancellation requested..."
            )

            return running_task.cancel()

        self.update_task(

            task_id,

            status="cancelled",

            message="Task cancelled.",

            completed_at=current_time()
        )

        return True


    # ========================================================
    # DELETE COMPLETED TASK
    # ========================================================

    def delete_task(
        self,
        task_id: str
    ) -> bool:

        task = self.tasks.get(task_id)

        if not task:
            return False

        if task["status"] in ACTIVE_STATUSES:
            return False

        self.tasks.pop(
            task_id,
            None
        )

        return True


    # ========================================================
    # CLEAR FINISHED TASKS
    # ========================================================

    def clear_finished_tasks(self) -> int:

        finished_ids = [

            task_id

            for task_id, task in self.tasks.items()

            if task["status"] in TERMINAL_STATUSES
        ]

        for task_id in finished_ids:

            self.tasks.pop(
                task_id,
                None
            )

        return len(finished_ids)


    # ========================================================
    # TASK HISTORY CLEANUP
    # ========================================================

    def cleanup_history(self):

        if len(self.tasks) <= MAX_TASK_HISTORY:
            return

        finished_tasks = sorted(

            [

                task

                for task in self.tasks.values()

                if task["status"] in TERMINAL_STATUSES

            ],

            key=lambda task: (
                task["completed_at"]
                or task["created_at"]
            )
        )

        excess = len(self.tasks) - MAX_TASK_HISTORY

        for task in finished_tasks[:excess]:

            self.tasks.pop(
                task["id"],
                None
            )


    # ========================================================
    # TASK STATISTICS
    # ========================================================

    def get_statistics(self) -> dict:

        stats = {

            "total": len(self.tasks),

            "queued": 0,

            "running": 0,

            "completed": 0,

            "failed": 0,

            "cancelled": 0,

            "active": 0,
        }

        for task in self.tasks.values():

            status = task["status"]

            if status in {

                "queued",

                "running",

                "completed",

                "failed",

                "cancelled"

            }:

                stats[status] += 1

        stats["active"] = (

            stats["queued"]

            + stats["running"]
        )

        return stats


    # ========================================================
    # GRACEFUL SHUTDOWN
    # ========================================================

    async def shutdown(self):

        self.accepting_tasks = False

        active_tasks = list(
            self.running_tasks.values()
        )

        for task in active_tasks:

            if not task.done():

                task.cancel()

        if active_tasks:

            await asyncio.gather(

                *active_tasks,

                return_exceptions=True
            )

        self.running_tasks.clear()

        logger.info(
            "Background task manager shut down."
        )


# ============================================================
# GLOBAL TASK MANAGER INSTANCE
# ============================================================

task_manager = TaskManager()
