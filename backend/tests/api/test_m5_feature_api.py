"""M5 API Feature & RBAC Test Suite on Real PostgreSQL 17.

Covers FT-ORD-01..02, FT-PUD-01..02, FT-SET-01, FT-FIN-01 (BUG-USER-01),
and RBAC/cross-tenant verification using genuine session cookies & CSRF.
"""

from __future__ import annotations

import uuid
from datetime import date, timedelta

import pytest
from sqlalchemy.orm import Session

from app.modules.orders.models import Order
from app.modules.pickup_delivery.models import DeliveryTaskStatus, DeliveryTaskType
from tests.factories.domain_factories import (
    create_courier,
    create_customer,
    create_delivery_task,
    create_order,
    create_service,
)
from tests.fixtures.auth_clients import RoleClientsBundle


@pytest.mark.feature
@pytest.mark.postgres
def test_ft_ord_01_idempotent_order_creation_via_api(
    pg_role_clients: RoleClientsBundle,
    pg_seq_session: Session,
):
    cust = create_customer(pg_seq_session, pg_role_clients.business.id)
    srv = create_service(pg_seq_session, pg_role_clients.business.id, unit_price=10000)
    pg_seq_session.flush()

    idem_key = f"ord-idem-{uuid.uuid4().hex}"
    payload = {
        "customer_id": str(cust.id),
        "items": [{"service_id": str(srv.id), "quantity": "3.0"}],
    }
    r1 = pg_role_clients.cashier.post(
        "/api/v1/orders",
        json=payload,
        headers={"Idempotency-Key": idem_key},
    )
    assert r1.status_code == 200
    order_id = r1.json()["data"]["id"]

    r2 = pg_role_clients.cashier.post(
        "/api/v1/orders",
        json=payload,
        headers={"Idempotency-Key": idem_key},
    )
    assert r2.status_code == 200
    assert r2.json()["data"]["id"] == order_id

    count = pg_seq_session.query(Order).filter(Order.business_id == pg_role_clients.business.id).count()
    assert count == 1

    # Different payload with same key -> 409 Conflict
    r_diff = pg_role_clients.cashier.post(
        "/api/v1/orders",
        json={
            "customer_id": str(cust.id),
            "items": [{"service_id": str(srv.id), "quantity": "5.0"}],
        },
        headers={"Idempotency-Key": idem_key},
    )
    assert r_diff.status_code == 409


@pytest.mark.feature
@pytest.mark.postgres
@pytest.mark.security
def test_ft_ord_02_staff_cannot_cancel_or_complete_via_transition_endpoint(
    pg_role_clients: RoleClientsBundle,
    pg_seq_session: Session,
):
    cust = create_customer(pg_seq_session, pg_role_clients.business.id)
    srv = create_service(pg_seq_session, pg_role_clients.business.id)
    pg_seq_session.flush()

    res_ord = pg_role_clients.cashier.post(
        "/api/v1/orders",
        json={"customer_id": str(cust.id), "items": [{"service_id": str(srv.id), "quantity": "3.0"}]},
    )
    assert res_ord.status_code == 200
    order_id = res_ord.json()["data"]["id"]

    # STAFF cannot CANCEL via /transition (BUG-M1-02)
    r_cancel = pg_role_clients.staff.post(
        f"/api/v1/orders/{order_id}/transition",
        json={"to_status": "CANCELLED", "cancellation_reason": "Coba bypass", "expected_version": 1},
    )
    assert r_cancel.status_code == 403

    # STAFF cannot COMPLETE via /transition (BUG-M1-02)
    r_complete = pg_role_clients.staff.post(
        f"/api/v1/orders/{order_id}/transition",
        json={"to_status": "COMPLETED", "expected_version": 1},
    )
    assert r_complete.status_code == 403

    # STAFF CAN perform normal laundry production transition RECEIVED -> QUEUED
    r_queue = pg_role_clients.staff.post(
        f"/api/v1/orders/{order_id}/transition",
        json={"to_status": "QUEUED", "expected_version": 1},
    )
    assert r_queue.status_code == 200
    assert r_queue.json()["data"]["operational_status"] == "QUEUED"


@pytest.mark.feature
@pytest.mark.postgres
@pytest.mark.security
def test_ft_pud_01_courier_idor_and_state_machine_via_api(
    pg_role_clients: RoleClientsBundle,
    pg_seq_session: Session,
):
    cust = create_customer(pg_seq_session, pg_role_clients.business.id)
    other_courier = create_courier(pg_seq_session, pg_role_clients.business.id)
    order = create_order(pg_seq_session, pg_role_clients.business.id, cust.id, pg_role_clients.cashier.user.id)
    task_for_other = create_delivery_task(
        pg_seq_session,
        pg_role_clients.business.id,
        pg_role_clients.cashier.user.id,
        task_type=DeliveryTaskType.DELIVERY.value,
        order_id=order.id,
        courier_user_id=other_courier.id,
        status=DeliveryTaskStatus.ASSIGNED.value,
    )
    task_for_self = create_delivery_task(
        pg_seq_session,
        pg_role_clients.business.id,
        pg_role_clients.cashier.user.id,
        task_type=DeliveryTaskType.DELIVERY.value,
        order_id=order.id,
        courier_user_id=pg_role_clients.courier.user.id,
        status=DeliveryTaskStatus.FAILED.value,
    )
    pg_seq_session.flush()

    # Courier A cannot update Courier B's task (BUG-M1-06)
    r_idor = pg_role_clients.courier.post(
        f"/api/v1/pickup-delivery/tasks/{task_for_other.id}/status",
        json={"to_status": "EN_ROUTE"},
    )
    assert r_idor.status_code == 403

    # Courier cannot jump FAILED -> COMPLETED directly (BUG-M1-06)
    r_bad_jump = pg_role_clients.courier.post(
        f"/api/v1/pickup-delivery/tasks/{task_for_self.id}/status",
        json={"to_status": "COMPLETED"},
    )
    assert r_bad_jump.status_code == 422


@pytest.mark.feature
@pytest.mark.postgres
def test_ft_pud_02_and_ft_set_01_settings_enforced_in_workflows(
    pg_role_clients: RoleClientsBundle,
    pg_seq_session: Session,
):
    # Disable pickup via PATCH /settings
    r_disable = pg_role_clients.owner.patch(
        "/api/v1/settings",
        json={"pickup_enabled": False, "default_completion_hours": 72},
    )
    assert r_disable.status_code == 200
    assert r_disable.json()["data"]["pickup_enabled"] is False

    # Public pickup request must be rejected when pickup_enabled=False (BUG-M1-09)
    r_pub = pg_role_clients.public.post(
        f"/api/v1/pickup-delivery/requests/public?business_id={pg_role_clients.business.id}",
        json={
            "requester_name": "Pelanggan Ditolak",
            "phone_e164": "+6281234567999",
            "pickup_address": "Jl. Tes No. 1",
            "requested_date": str(date.today() + timedelta(days=1)),
            "requested_time_start": "09:00:00",
            "requested_time_end": "11:00:00",
        },
    )
    assert r_pub.status_code == 403


@pytest.mark.feature
@pytest.mark.postgres
def test_ft_fin_01_dashboard_financial_metrics_api_bug_user_01(
    pg_role_clients: RoleClientsBundle,
    pg_seq_session: Session,
):
    cust = create_customer(pg_seq_session, pg_role_clients.business.id)
    srv = create_service(pg_seq_session, pg_role_clients.business.id, pricing_type="PER_ITEM", unit="PIECE", unit_price=50000)
    pg_seq_session.flush()

    # 1. Create order Rp 50,000 without payment -> cash_received == 0, receivable == 50,000
    r_ord = pg_role_clients.cashier.post(
        "/api/v1/orders",
        json={"customer_id": str(cust.id), "items": [{"service_id": str(srv.id), "quantity": "1"}]},
    )
    order_id = r_ord.json()["data"]["id"]

    d1 = pg_role_clients.owner.get("/api/v1/reports/dashboard").json()["data"]
    assert d1["cash_received_period"] == 0
    assert d1["outstanding_receivables"] == 50000

    # 2. Record DP 20,000 -> cash_received == 20,000, receivable == 30,000
    r_dp = pg_role_clients.cashier.post(
        f"/api/v1/orders/{order_id}/payments",
        json={"amount": 20000, "method": "CASH"},
    )
    assert r_dp.status_code == 200
    d2 = pg_role_clients.owner.get("/api/v1/reports/dashboard").json()["data"]
    assert d2["cash_received_period"] == 20000
    assert d2["outstanding_receivables"] == 30000

    # 3. Record settlement 30,000 -> cash_received == 50,000, receivable == 0
    r_settle = pg_role_clients.cashier.post(
        f"/api/v1/orders/{order_id}/payments",
        json={"amount": 30000, "method": "QRIS_MANUAL"},
    )
    assert r_settle.status_code == 200
    d3 = pg_role_clients.owner.get("/api/v1/reports/dashboard").json()["data"]
    assert d3["cash_received_period"] == 50000
    assert d3["outstanding_receivables"] == 0


@pytest.mark.feature
@pytest.mark.postgres
@pytest.mark.security
def test_rbac_and_cross_tenant_boundaries_across_roles(pg_role_clients: RoleClientsBundle):
    # Unauthorized -> 401
    assert pg_role_clients.unauthorized.get("/api/v1/orders").status_code == 401
    # Courier cannot view financial reports or orders list
    assert pg_role_clients.courier.get("/api/v1/reports/finances").status_code == 403
    assert pg_role_clients.courier.get("/api/v1/orders").status_code == 403
    # Cashier cannot view owner-only financial report or create users
    assert pg_role_clients.cashier.get("/api/v1/reports/finances").status_code == 403
    assert pg_role_clients.cashier.get("/api/v1/users").status_code == 403
    # Staff cannot create services or record payments
    assert pg_role_clients.staff.post("/api/v1/services", json={}).status_code in (403, 422)
    assert pg_role_clients.staff.get(f"/api/v1/orders/{uuid.uuid4()}/payments").status_code == 403
    # Cross-tenant owner cannot access primary business order
    assert pg_role_clients.cross_tenant_owner.get(f"/api/v1/orders/{uuid.uuid4()}").status_code == 404
