
"""
LLM-Based Research Paper Knowledge Graph Explorer
Main FastAPI Application Entry Point
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from routers import (
    papers,
    graph,
    authors,
    analysis,
    hypothesis,
    timeline,
)

from database.neo4j_client import neo4j_client
from config import settings


# Startup and shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await neo4j_client.connect()
        print("Neo4j connected successfully")
        yield
    finally:
        await neo4j_client.close()


# FastAPI application
app = FastAPI(
    title="Research KG Explorer API",
    description="LLM-powered Knowledge Graph for Research Papers",
    version="1.0.0",
    lifespan=lifespan,
)


# CORS configuration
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


# API routers
app.include_router(
    papers.router, prefix="/api/papers", tags=["Papers"]
)

app.include_router(
    graph.router, prefix="/api/graph", tags=["Graph"]
)

app.include_router(
    authors.router, prefix="/api/authors", tags=["Authors"]
)

app.include_router(
    analysis.router, prefix="/api/analysis", tags=["Analysis"]
)

app.include_router(
    hypothesis.router, prefix="/api/hypothesis", tags=["Hypothesis"]
)

app.include_router(
    timeline.router, prefix="/api/timeline", tags=["Timeline"]
)


# Health check
@app.get("/health")
async def health():
    return {
        "status": "ok",
        "version": "1.0.0"
    }


# Root endpoint
@app.get("/")
async def root():
    return {
        "message": "Research KG Explorer API is running. Visit /docs for API documentation."
    }
