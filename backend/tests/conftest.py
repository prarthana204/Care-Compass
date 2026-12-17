"""Test configuration.

Points the app at a dedicated temporary SQLite database (fresh per test run)
BEFORE any application module is imported, and provides shared fixtures.
The temp database is a separate file from the development database, so tests
never touch dev data.
"""

import atexit
import os
import shutil
import sys
import tempfile
import uuid

# Make the tests/ directory importable (helpers module) regardless of how
# pytest resolves import paths.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

_TEST_DIR = os.path.join(
    tempfile.gettempdir(), f"care_compass_tests_{uuid.uuid4().hex[:8]}"
)
os.makedirs(_TEST_DIR, exist_ok=True)
atexit.register(shutil.rmtree, _TEST_DIR, ignore_errors=True)

os.environ["DATABASE_URL"] = f"sqlite:///{os.path.join(_TEST_DIR, 'test.db')}"
os.environ["ENVIRONMENT"] = "test"
# Fixed test-only secret so tokens round-trip within the test process.
os.environ["SECRET_KEY"] = "test-only-secret-key-not-for-production"
# Pin the app default zone so tests never depend on a developer's .env.
# The product default is Asia/Kolkata (final correction #3); fixture
# accounts pin their own zones explicitly for deterministic dates.
os.environ["TIMEZONE"] = "Asia/Kolkata"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from helpers import create_family, create_stranger_family  # noqa: E402


@pytest.fixture()
def client():
    # The context manager runs the app lifespan (startup/shutdown events).
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def family(client):
    """An elderly person with a profile and a linked caregiver."""
    return create_family(client)


@pytest.fixture()
def stranger(client):
    """An unrelated second family (elderly + profile + own caregiver)."""
    return create_stranger_family(client)
