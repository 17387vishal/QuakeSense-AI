import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.core.config import settings
from backend.app.db.init_db import init_database
from backend.app.api.endpoints import health, earthquakes, regions

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("quakesense.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("QuakeSense AI system starting up...")
    try:
        init_database()
        logger.info("Database schemas and seed data verified.")
    except Exception as e:
        logger.error(f"Database initialization warning: {e}")
    yield
    logger.info("QuakeSense AI shutting down...")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "**AI-Based Regional Seismic Activity and Risk Estimation System**\n\n"
        f"**Mandatory Academic Notice:** {settings.RESEARCH_DISCLAIMER}"
    ),
    lifespan=lifespan,
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_disclaimer_header(request, call_next):
    response = await call_next(request)
    response.headers["X-QuakeSense-Disclaimer"] = settings.RESEARCH_DISCLAIMER
    return response


# Include Routers
app.include_router(health.router)
app.include_router(health.router, prefix="/api")
app.include_router(earthquakes.router, prefix="/api")
app.include_router(regions.router, prefix="/api")


@app.get("/")
def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "online",
        "docs_url": "/docs",
        "disclaimer": settings.RESEARCH_DISCLAIMER,
    }
