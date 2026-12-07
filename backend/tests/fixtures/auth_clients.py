"""Authentication & Real HTTP E2E Client Fixtures for E-Laundry 2.0.

Uses real `/api/v1/auth/csrf` and `/api/v1/auth/login` endpoints with genuine
Argon2id verification, HttpOnly session cookies, and X-CSRF-Token headers.
No auth mocks are used.
"""

from __future__ import annotations

import socket
import threading
import time
from collections.abc import Generator
from dataclasses import dataclass

import httpx
import pytest
import uvicorn
from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.db.session import get_db
from app.main import app
from app.modules.businesses.models import Business
from app.modules.users.models import User
from tests.factories.domain_factories import (
    create_business,
    create_business_settings,
    create_cashier,
    create_courier,
    create_owner,
    create_staff,
)
from tests.fixtures.postgres import (
    get_verified_pg_test_url,
    truncate_all_business_tables,
)

DEFAULT_TEST_PASSWORD = "TestPass123!"


@dataclass
class AuthenticatedClient:
    """Wrapper holding a TestClient with real session cookies and CSRF header."""

    client: TestClient
    user: User
    csrf_token: str

    @property
    def headers(self) -> dict[str, str]:
        return {"X-CSRF-Token": self.csrf_token}

    def get(self, url: str, **kwargs):  # type: ignore[no-untyped-def]
        return self.client.get(url, **kwargs)

    def post(self, url: str, **kwargs):  # type: ignore[no-untyped-def]
        headers = {**self.headers, **kwargs.pop("headers", {})}
        return self.client.post(url, headers=headers, **kwargs)

    def put(self, url: str, **kwargs):  # type: ignore[no-untyped-def]
        headers = {**self.headers, **kwargs.pop("headers", {})}
        return self.client.put(url, headers=headers, **kwargs)

    def patch(self, url: str, **kwargs):  # type: ignore[no-untyped-def]
        headers = {**self.headers, **kwargs.pop("headers", {})}
        return self.client.patch(url, headers=headers, **kwargs)

    def delete(self, url: str, **kwargs):  # type: ignore[no-untyped-def]
        headers = {**self.headers, **kwargs.pop("headers", {})}
        return self.client.delete(url, headers=headers, **kwargs)


def login_test_client(
    db_session: Session,
    user: User,
    password: str = DEFAULT_TEST_PASSWORD,
) -> AuthenticatedClient:
    """Create an isolated TestClient logged in as `user` via real auth endpoints."""

    def _override_get_db() -> Generator[Session, None, None]:
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    client = TestClient(app)
    client.__enter__()

    csrf_res = client.get("/api/v1/auth/csrf")
    assert csrf_res.status_code == 200, f"CSRF fetch failed: {csrf_res.text}"
    csrf_token = csrf_res.json()["data"]["csrf_token"]

    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": user.username, "password": password},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert login_res.status_code == 200, f"Login failed for {user.username}: {login_res.text}"
    session_csrf = login_res.json()["data"]["csrf_token"]

    return AuthenticatedClient(client=client, user=user, csrf_token=session_csrf)


@dataclass
class RoleClientsBundle:
    business: Business
    owner: AuthenticatedClient
    cashier: AuthenticatedClient
    staff: AuthenticatedClient
    courier: AuthenticatedClient
    public: TestClient
    unauthorized: TestClient
    cross_tenant_business: Business
    cross_tenant_owner: AuthenticatedClient


@pytest.fixture
def pg_role_clients(pg_seq_session: Session) -> Generator[RoleClientsBundle, None, None]:
    """Provide real authenticated clients for all roles + public + cross-tenant."""
    biz = create_business(pg_seq_session, name="Primary Laundry M2")
    create_business_settings(pg_seq_session, biz.id)
    owner_u = create_owner(pg_seq_session, biz.id)
    cashier_u = create_cashier(pg_seq_session, biz.id)
    staff_u = create_staff(pg_seq_session, biz.id)
    courier_u = create_courier(pg_seq_session, biz.id)

    biz_other = create_business(pg_seq_session, name="Cross-Tenant Laundry M2")
    create_business_settings(pg_seq_session, biz_other.id)
    other_owner_u = create_owner(pg_seq_session, biz_other.id)

    pg_seq_session.flush()

    owner_c = login_test_client(pg_seq_session, owner_u)
    cashier_c = login_test_client(pg_seq_session, cashier_u)
    staff_c = login_test_client(pg_seq_session, staff_u)
    courier_c = login_test_client(pg_seq_session, courier_u)
    other_owner_c = login_test_client(pg_seq_session, other_owner_u)

    public_c = TestClient(app)
    public_c.__enter__()
    unauth_c = TestClient(app)
    unauth_c.__enter__()

    try:
        yield RoleClientsBundle(
            business=biz,
            owner=owner_c,
            cashier=cashier_c,
            staff=staff_c,
            courier=courier_c,
            public=public_c,
            unauthorized=unauth_c,
            cross_tenant_business=biz_other,
            cross_tenant_owner=other_owner_c,
        )
    finally:
        for c in (owner_c.client, cashier_c.client, staff_c.client, courier_c.client, other_owner_c.client, public_c, unauth_c):
            c.__exit__(None, None, None)
        app.dependency_overrides.clear()


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture
def live_e2e_backend(
    pg_test_engine: Engine,
) -> Generator[tuple[str, sessionmaker[Session]], None, None]:
    """Boot a real Uvicorn HTTP server backed by PostgreSQL `laundry_test` for E2E tests.

    No mocks: HTTP Client -> Uvicorn/FastAPI -> PostgreSQL Test DB.
    """
    _, verified = get_verified_pg_test_url()
    truncate_all_business_tables(pg_test_engine, verified)

    factory = sessionmaker(
        bind=pg_test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )

    def _override_pg_db() -> Generator[Session, None, None]:
        db = factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_pg_db
    port = _find_free_port()
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning")
    server = uvicorn.Server(config)

    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    base_url = f"http://127.0.0.1:{port}"
    deadline = time.time() + 10.0
    while time.time() < deadline:
        try:
            r = httpx.get(f"{base_url}/api/v1/health/live", timeout=1.0)
            if r.status_code == 200:
                break
        except Exception:
            time.sleep(0.1)
    else:
        server.should_exit = True
        thread.join(timeout=3)
        app.dependency_overrides.clear()
        raise RuntimeError("Live Uvicorn E2E test server failed to start within 10s.")

    try:
        yield base_url, factory
    finally:
        server.should_exit = True
        thread.join(timeout=5)
        app.dependency_overrides.clear()
        truncate_all_business_tables(pg_test_engine, verified)
