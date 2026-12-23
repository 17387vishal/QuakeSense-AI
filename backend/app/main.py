import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.core.config import settings
from backend.app.db.init_db import init_database
from backend.app.api.endpoints import (
    health,
    earthquakes,
    regions,
    analytics,
    risk,
    location_intel,
    seismogram,
    tsunami,
    geophysicist_agent,
    alerts,
)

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


from pathlib import Path
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles

# Include Routers
app.include_router(health.router)
app.include_router(health.router, prefix="/api")
app.include_router(earthquakes.router, prefix="/api")
app.include_router(regions.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(risk.router, prefix="/api")
app.include_router(location_intel.router, prefix="/api")
app.include_router(seismogram.router, prefix="/api")
app.include_router(tsunami.router, prefix="/api")
app.include_router(geophysicist_agent.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")

# Static files and Web Dashboard mounting
FRONTEND_DIST = settings.BASE_DIR / "frontend" / "dist"
_spa_available = FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists()

if _spa_available:
    # Serve built JS/CSS bundles
    if (FRONTEND_DIST / "assets").exists():
        app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    # Serve PWA icons directory
    if (FRONTEND_DIST / "icons").exists():
        app.mount("/icons", StaticFiles(directory=FRONTEND_DIST / "icons"), name="icons")

    # PWA files that must be served from the root
    @app.get("/manifest.json")
    async def serve_manifest():
        return FileResponse(FRONTEND_DIST / "manifest.json", media_type="application/manifest+json")

    @app.get("/sw.js")
    async def serve_sw():
        return FileResponse(
            FRONTEND_DIST / "sw.js",
            media_type="application/javascript",
            headers={"Service-Worker-Allowed": "/", "Cache-Control": "no-cache"},
        )

    @app.get("/registerSW.js")
    async def serve_register_sw():
        return FileResponse(FRONTEND_DIST / "registerSW.js", media_type="application/javascript")

    @app.get("/workbox-{rest_of_path:path}")
    async def serve_workbox(rest_of_path: str):
        file_path = FRONTEND_DIST / f"workbox-{rest_of_path}"
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path, media_type="application/javascript")
        return JSONResponse({"error": "not found"}, status_code=404)

    @app.get("/favicon.svg")
    async def serve_favicon():
        return FileResponse(FRONTEND_DIST / "favicon.svg", media_type="image/svg+xml")

    @app.get("/dashboard")
    @app.get("/dashboard/")
    async def serve_dashboard():
        return FileResponse(FRONTEND_DIST / "index.html")


@app.get("/")
def root():
    if _spa_available:
        return FileResponse(FRONTEND_DIST / "index.html")
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "online",
        "docs_url": "/docs",
        "disclaimer": settings.RESEARCH_DISCLAIMER,
    }


@app.get("/api/status")
def api_status():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "online",
        "docs_url": "/docs",
        "disclaimer": settings.RESEARCH_DISCLAIMER,
    }

