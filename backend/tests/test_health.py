"""Tests for the Phase 1 health-check endpoint and API plumbing."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client():
    # The context manager runs the app lifespan (startup/shutdown events).
    with TestClient(app) as test_client:
        yield test_client


def test_health_returns_200_with_ok_status(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["environment"] == "test"
    assert body["app"] == "Care Compass Backend"
    assert body["version"] == "0.1.0"


def test_unknown_path_returns_json_404(client: TestClient):
    response = client.get("/definitely-not-a-route")
    assert response.status_code == 404
    assert "detail" in response.json()


def test_cors_allows_configured_frontend_origin(client: TestClient):
    response = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_blocks_unconfigured_origin(client: TestClient):
    response = client.get("/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in response.headers


def test_swagger_docs_are_available(client: TestClient):
    response = client.get("/docs")
    assert response.status_code == 200
