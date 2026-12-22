
"""
Research KG Explorer — FastAPI Backend

Features:
- Research Paper Management
- Knowledge Graph
- Author DNA
- Research Analysis
- Hypothesis Engine
- Timeline
- Smart Reading Path
- Centralized Background Task Management
"""

import logging

from contextlib import asynccontextmanager

from fastapi import FastAPI

from fastapi.middleware.cors import CORSMiddleware

from config import settings

from database.neo4j_client import neo4j_client

from services.task_manager import task_manager

from routers import (
    papers,
    graph,
    authors,
    analysis,
    hypothesis,
    timeline,
    reading_path,
    tasks,
)


# ============================================================
# LOGGING CONFIGURATION
# ============================================================

logging.basicConfig(
    level=(
        logging.DEBUG
        if settings.DEBUG
        else logging.INFO
    ),
    format=(
        "%(asctime)s | "
        "%(levelname)s | "
        "%(name)s | "
        "%(message)s"
    )
)

logger = logging.getLogger(__name__)


# ============================================================
# APPLICATION LIFESPAN
# ============================================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info(
        "Starting Research KG Explorer..."
    )

    try:

        # Connect to Neo4j.
        await neo4j_client.connect()

        logger.info(
            "Neo4j database connected successfully."
        )

        # Enable background task submissions.
        task_manager.accepting_tasks = True

        logger.info(
            "Centralized task manager initialized."
        )

        logger.info(
            "Research KG Explorer backend is ready."
        )

        yield

    except Exception:

        logger.exception(
            "Application lifespan error."
        )

        raise

    finally:

        logger.info(
            "Shutting down Research KG Explorer..."
        )

        try:

            # Stop background tasks before closing Neo4j.
            await task_manager.shutdown()

            logger.info(
                "Background tasks stopped."
            )

        finally:

            await neo4j_client.close()

            logger.info(
                "Neo4j database connection closed."
            )

        logger.info(
            "Backend shutdown completed."
        )


# ============================================================
# CREATE FASTAPI APPLICATION
# ============================================================

app = FastAPI(

    title="Research KG Explorer API",

    description=(
        "AI-powered research paper analysis, "
        "knowledge graph exploration, "
        "smart reading paths and background task management."
    ),

    version="2.0.0",

    lifespan=lifespan,

    debug=settings.DEBUG
)


# ============================================================
# CORS CONFIGURATION
# ============================================================

app.add_middleware(

    CORSMiddleware,

    allow_origins=[

        "http://localhost:3000",

        "http://127.0.0.1:3000",

        "http://localhost:5173",

        "http://127.0.0.1:5173",

    ],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],
)


# ============================================================
# REGISTER PAPER MANAGEMENT ROUTER
# ============================================================

app.include_router(

    papers.router,

    prefix="/api/papers",

    tags=["Research Papers"]
)


# ============================================================
# REGISTER KNOWLEDGE GRAPH ROUTER
# ============================================================

app.include_router(

    graph.router,

    prefix="/api/graph",

    tags=["Knowledge Graph"]
)


# ============================================================
# REGISTER AUTHOR DNA ROUTER
# ============================================================

app.include_router(

    authors.router,

    prefix="/api/authors",

    tags=["Author DNA"]
)


# ============================================================
# REGISTER RESEARCH ANALYSIS ROUTER
# ============================================================

app.include_router(

    analysis.router,

    prefix="/api/analysis",

    tags=["Research Analysis"]
)


# ============================================================
# REGISTER HYPOTHESIS ENGINE ROUTER
# ============================================================

app.include_router(

    hypothesis.router,

    prefix="/api/hypothesis",

    tags=["Hypothesis Engine"]
)


# ============================================================
# REGISTER TIMELINE ROUTER
# ============================================================

app.include_router(

    timeline.router,

    prefix="/api/timeline",

    tags=["Timeline"]
)


# ============================================================
# REGISTER SMART READING PATH ROUTER
# ============================================================

app.include_router(

    reading_path.router,

    prefix="/api/reading-path",

    tags=["Smart Reading Path"]
)


# ============================================================
# REGISTER BACKGROUND TASK ROUTER
# ============================================================

app.include_router(

    tasks.router,

    prefix="/api/tasks",

    tags=["Background Tasks"]
)


# ============================================================
# ROOT ENDPOINT
# ============================================================

@app.get("/")
async def root():

    return {

        "message": (
            "Research KG Explorer API is running."
        ),

        "version": "2.0.0",

        "documentation": "/docs",

        "health": "/health",

        "features": [

            "Research Paper Management",

            "Knowledge Graph",

            "Author DNA",

            "Research Analysis",

            "Hypothesis Engine",

            "Timeline",

            "Smart Reading Path",

            "Background Task Management"

        ]
    }


# ============================================================
# HEALTH CHECK ENDPOINT
# ============================================================

@app.get("/health")
async def health_check():

    return {

        "status": "ok",

        "version": "2.0.0",

        "task_manager": {

            "accepting_tasks": (
                task_manager.accepting_tasks
            ),

            **task_manager.get_statistics()

        }
    }
