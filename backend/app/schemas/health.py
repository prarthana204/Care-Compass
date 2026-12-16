"""Pydantic response/request schemas for the health endpoint."""

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Response body for GET /health."""

    status: str = Field(description="'ok' when the API is reachable and the database responds")
    app: str = Field(description="Configured application name")
    version: str = Field(description="Application version")
    environment: str = Field(description="Current environment (e.g. development, test)")
    database: str = Field(description="'ok' when a database round-trip succeeded")
