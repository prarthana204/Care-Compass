"""FastAPI application factory and entry point.

Run with:  uvicorn app.main:app --reload  (from the backend/ directory)
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from .config import get_settings
from .database import engine
from .models.base import Base
from .routes import appointments, auth, conversations, health, profiles, routines

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Create tables on startup (Alembic is the schema source of truth;
    `create_all` is a convenience fallback for a fresh dev database) and
    dispose the engine on shutdown."""
    Base.metadata.create_all(bind=engine)
    logger.info("Database engine ready (%s)", engine.url)
    yield
    engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Care Compass backend: caregiver/elderly profiles, the recurring "
            "appointment agent, the daily checklist with family reports, and "
            "conversation storage (no AI yet). All feature endpoints live "
            "under /api/v1."
        ),
        lifespan=lifespan,
    )

    # Allow the Vite dev server(s) to call the API.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(profiles.router)
    app.include_router(appointments.router)
    app.include_router(routines.router)
    app.include_router(conversations.router)

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(_request: Request, _exc: IntegrityError) -> JSONResponse:
        """Map database constraint violations to 409 Conflict."""
        logger.info("Integrity error mapped to 409: %s", _exc)
        return JSONResponse(status_code=409, content={"detail": "Conflicting request"})

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
        """Return a consistent JSON body for unexpected errors (500)."""
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

    return app


app = create_app()
