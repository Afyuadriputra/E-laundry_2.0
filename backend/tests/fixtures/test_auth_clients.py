"""Self-tests for Authentication Role Clients & Real HTTP Uvicorn E2E Runtime."""

from __future__ import annotations

import httpx
import pytest

from tests.fixtures.auth_clients import RoleClientsBundle


@pytest.mark.postgres
@pytest.mark.security
@pytest.mark.smoke
def test_role_clients_authenticate_real_sessions_and_enforce_boundaries(
    pg_role_clients: RoleClientsBundle,
):
    assert pg_role_clients.owner.get("/api/v1/auth/me").json()["data"]["role"] == "OWNER"
    assert pg_role_clients.cashier.get("/api/v1/auth/me").json()["data"]["role"] == "CASHIER"
    assert pg_role_clients.staff.get("/api/v1/auth/me").json()["data"]["role"] == "STAFF"
    assert pg_role_clients.courier.get("/api/v1/auth/me").json()["data"]["role"] == "COURIER"
    assert (
        pg_role_clients.cross_tenant_owner.get("/api/v1/auth/me").json()["data"]["business_id"]
        == str(pg_role_clients.cross_tenant_business.id)
    )

    # Unauthorized client must get 401 on protected endpoints
    assert pg_role_clients.unauthorized.get("/api/v1/auth/me").status_code == 401
    # Public client can hit health & csrf
    assert pg_role_clients.public.get("/api/v1/health/live").status_code == 200


@pytest.mark.postgres
@pytest.mark.e2e
@pytest.mark.smoke
def test_live_e2e_backend_real_http_and_postgres(live_e2e_backend):
    base_url, _ = live_e2e_backend
    res = httpx.get(f"{base_url}/api/v1/health/ready", timeout=3.0)
    assert res.status_code == 200
    assert res.json() == {"status": "ready", "database": "connected"}
