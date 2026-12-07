"""M6 Real Backend End-to-End Business Journey Tests (E2E-01 to E2E-10).

Architecture: httpx.Client -> Live Uvicorn/FastAPI -> Middleware/Auth/CSRF -> PostgreSQL 17.
Zero mocks on business services or database.
"""

from __future__ import annotations

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.modules.audit.models import AuditLog
from app.modules.orders.models import Order, OrderHandoff
from app.modules.payments.models import PaymentVoid
from app.modules.pickup_delivery.models import PickupRequest
from tests.factories.domain_factories import (
    create_business,
    create_business_settings,
    create_cashier,
    create_courier,
    create_owner,
    create_service,
    create_staff,
)
from tests.fixtures.auth_clients import DEFAULT_TEST_PASSWORD


def _http_login(base_url: str, username: str, password: str = DEFAULT_TEST_PASSWORD) -> tuple[httpx.Client, str]:
    client = httpx.Client(base_url=base_url, timeout=10.0)
    r_csrf = client.get("/api/v1/auth/csrf")
    assert r_csrf.status_code == 200
    csrf = r_csrf.json()["data"]["csrf_token"]
    r_login = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password},
        headers={"X-CSRF-Token": csrf},
    )
    assert r_login.status_code == 200
    session_csrf = r_login.json()["data"]["csrf_token"]
    return client, session_csrf


def _seed_outlet(session_factory: sessionmaker[Session]):
    with session_factory() as db:
        biz = create_business(db, name="E2E Laundry Express")
        create_business_settings(db, biz.id)
        owner = create_owner(db, biz.id, username="e2e_owner")
        cashier = create_cashier(db, biz.id, username="e2e_cashier")
        staff = create_staff(db, biz.id, username="e2e_staff")
        courier = create_courier(db, biz.id, username="e2e_courier")
        srv_kilo = create_service(
            db,
            biz.id,
            name="Cuci Komplit",
            pricing_type="PER_KG",
            unit="KG",
            unit_price=10000,
            requires_ironing=True,
        )
        db.commit()
        return biz.id, owner.username, cashier.username, staff.username, courier.username, courier.id, srv_kilo.id


@pytest.mark.e2e
@pytest.mark.postgres
def test_e2e_01_walk_in_order_lifecycle_and_dashboard(live_e2e_backend):
    base_url, sf = live_e2e_backend
    biz_id, owner_u, cashier_u, _, _, _, srv_id = _seed_outlet(sf)

    cashier_http, c_csrf = _http_login(base_url, cashier_u)
    owner_http, _ = _http_login(base_url, owner_u)
    try:
        # 1. Create customer
        r_cust = cashier_http.post(
            "/api/v1/customers",
            json={"full_name": "Ibu Dewi E2E", "phone_e164": "081234567801"},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_cust.status_code == 200
        cust_id = r_cust.json()["data"]["id"]

        # 2. Create order (4.0 kg * 10,000 = 40,000)
        r_ord = cashier_http.post(
            "/api/v1/orders",
            json={"customer_id": cust_id, "items": [{"service_id": str(srv_id), "quantity": "4.0"}]},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_ord.status_code == 200
        order_id = r_ord.json()["data"]["id"]
        ver = r_ord.json()["data"]["version"]
        assert r_ord.json()["data"]["total_amount"] == 40000

        # 3. Advance workflow RECEIVED -> READY
        for st in ["QUEUED", "WASHING", "DRYING", "IRONING", "QC_PACKING", "READY"]:
            r_tr = cashier_http.post(
                f"/api/v1/orders/{order_id}/transition",
                json={"to_status": st, "expected_version": ver},
                headers={"X-CSRF-Token": c_csrf},
            )
            assert r_tr.status_code == 200
            ver = r_tr.json()["data"]["version"]

        # 4. Record full payment
        r_pay = cashier_http.post(
            f"/api/v1/orders/{order_id}/payments",
            json={"amount": 40000, "method": "CASH"},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_pay.status_code == 200

        # 5. Generate invoice & complete handoff
        r_inv = cashier_http.get(f"/api/v1/invoices/{order_id}")
        assert r_inv.status_code == 200
        assert r_inv.json()["data"]["total_amount"] == 40000

        r_comp = cashier_http.post(
            f"/api/v1/orders/{order_id}/transition",
            json={"to_status": "COMPLETED", "expected_version": ver, "received_by_name": "Ibu Dewi"},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_comp.status_code == 200

        # 6. Verify dashboard & DB checkpoint
        d_res = owner_http.get("/api/v1/reports/dashboard").json()["data"]
        assert d_res["completed_orders_today"] == 1
        assert d_res["cash_received_period"] == 40000
        assert d_res["outstanding_receivables"] == 0

        with sf() as db:
            ord_db = db.scalar(select(Order).where(Order.id == uuid.UUID(order_id)))
            assert ord_db is not None and ord_db.completed_at is not None
            assert db.scalar(select(OrderHandoff).where(OrderHandoff.order_id == ord_db.id)) is not None
    finally:
        cashier_http.close()
        owner_http.close()


@pytest.mark.e2e
@pytest.mark.postgres
def test_e2e_02_and_e2e_03_partial_payment_void_and_reconciliation(live_e2e_backend):
    base_url, sf = live_e2e_backend
    biz_id, owner_u, cashier_u, _, _, _, srv_id = _seed_outlet(sf)

    cashier_http, c_csrf = _http_login(base_url, cashier_u)
    owner_http, o_csrf = _http_login(base_url, owner_u)
    try:
        r_cust = cashier_http.post(
            "/api/v1/customers",
            json={"full_name": "Pak Budi Void", "phone_e164": "081234567802"},
            headers={"X-CSRF-Token": c_csrf},
        )
        cust_id = r_cust.json()["data"]["id"]
        r_ord = cashier_http.post(
            "/api/v1/orders",
            json={"customer_id": cust_id, "items": [{"service_id": str(srv_id), "quantity": "5.0"}]},
            headers={"X-CSRF-Token": c_csrf},
        )
        order_id = r_ord.json()["data"]["id"]  # 50,000

        # DP 20,000 -> cash 20,000, receivable 30,000
        r_dp = cashier_http.post(
            f"/api/v1/orders/{order_id}/payments",
            json={"amount": 20000, "method": "CASH"},
            headers={"X-CSRF-Token": c_csrf},
        )
        pay_id = r_dp.json()["data"]["id"]
        fin1 = owner_http.get("/api/v1/reports/finances").json()["data"]
        assert fin1["total_cash_received"] == 20000
        assert fin1["outstanding_receivables"] == 30000

        # Owner voids DP
        r_void = owner_http.post(
            f"/api/v1/payments/{pay_id}/void",
            json={"reason": "Salah nominal DP"},
            headers={"X-CSRF-Token": o_csrf},
        )
        assert r_void.status_code == 200
        assert r_void.json()["data"]["is_voided"] is True

        # Settle full 50,000
        r_full = cashier_http.post(
            f"/api/v1/orders/{order_id}/payments",
            json={"amount": 50000, "method": "BANK_TRANSFER"},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_full.status_code == 200

        fin2 = owner_http.get("/api/v1/reports/finances").json()["data"]
        assert fin2["total_cash_received"] == 50000
        assert fin2["outstanding_receivables"] == 0

        with sf() as db:
            assert db.scalar(select(PaymentVoid).where(PaymentVoid.payment_id == uuid.UUID(pay_id))) is not None
            assert db.scalar(select(AuditLog).where(AuditLog.action == "PAYMENT_VOIDED")) is not None
    finally:
        cashier_http.close()
        owner_http.close()


@pytest.mark.e2e
@pytest.mark.postgres
def test_e2e_04_and_e2e_05_pickup_conversion_and_delivery_reschedule(live_e2e_backend):
    base_url, sf = live_e2e_backend
    biz_id, _, cashier_u, _, courier_u, courier_id, srv_id = _seed_outlet(sf)

    pub_http = httpx.Client(base_url=base_url, timeout=10.0)
    cashier_http, c_csrf = _http_login(base_url, cashier_u)
    courier_http, k_csrf = _http_login(base_url, courier_u)
    try:
        # E2E-04: Public pickup -> Confirm -> Courier completes pickup -> Convert to order
        r_pub = pub_http.post(
            f"/api/v1/pickup-delivery/requests/public?business_id={biz_id}",
            json={
                "requester_name": "Ibu Susi Pickup",
                "phone_e164": "+6281234567803",
                "pickup_address": "Jl. Anggrek 3",
                "requested_date": str(date.today() + timedelta(days=1)),
                "requested_time_start": "09:00:00",
                "requested_time_end": "11:00:00",
            },
        )
        assert r_pub.status_code == 201
        pickup_id = r_pub.json()["data"]["id"]

        r_conf = cashier_http.post(
            f"/api/v1/pickup-delivery/requests/{pickup_id}/confirm",
            json={
                "confirmed_start_at": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
                "confirmed_end_at": (datetime.now(UTC) + timedelta(hours=3)).isoformat(),
                "courier_user_id": str(courier_id),
            },
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_conf.status_code == 200

        tasks = courier_http.get("/api/v1/pickup-delivery/tasks/my-tasks").json()["data"]
        p_task_id = tasks[0]["id"]
        assert (
            courier_http.post(
                f"/api/v1/pickup-delivery/tasks/{p_task_id}/status",
                json={"to_status": "COMPLETED"},
                headers={"X-CSRF-Token": k_csrf},
            ).status_code
            == 200
        )

        r_conv = cashier_http.post(
            f"/api/v1/pickup-delivery/requests/{pickup_id}/convert-order",
            json={"service_id": str(srv_id), "quantity": "3.0"},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_conv.status_code == 201
        order_id = r_conv.json()["data"]["order_id"]

        # Duplicate conversion must fail
        assert (
            cashier_http.post(
                f"/api/v1/pickup-delivery/requests/{pickup_id}/convert-order",
                json={"service_id": str(srv_id), "quantity": "3.0"},
                headers={"X-CSRF-Token": c_csrf},
            ).status_code
            == 422
        )

        # E2E-05: Ready & Pay order -> Delivery task -> FAILED -> Reschedule ASSIGNED -> COMPLETED
        ver = cashier_http.get(f"/api/v1/orders/{order_id}").json()["data"]["version"]
        for st in ["QUEUED", "WASHING", "DRYING", "IRONING", "QC_PACKING", "READY"]:
            r_tr = cashier_http.post(
                f"/api/v1/orders/{order_id}/transition",
                json={"to_status": st, "expected_version": ver},
                headers={"X-CSRF-Token": c_csrf},
            )
            ver = r_tr.json()["data"]["version"]

        assert (
            cashier_http.post(
                f"/api/v1/orders/{order_id}/payments",
                json={"amount": 30000, "method": "CASH"},
                headers={"X-CSRF-Token": c_csrf},
            ).status_code
            == 200
        )

        r_dt = cashier_http.post(
            "/api/v1/pickup-delivery/tasks",
            json={
                "task_type": "DELIVERY",
                "order_id": order_id,
                "courier_user_id": str(courier_id),
                "destination_address": "Jl. Anggrek 3",
                "recipient_name": "Ibu Susi",
            },
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_dt.status_code == 201
        dt_id = r_dt.json()["data"]["id"]

        assert (
            courier_http.post(
                f"/api/v1/pickup-delivery/tasks/{dt_id}/status",
                json={"to_status": "EN_ROUTE"},
                headers={"X-CSRF-Token": k_csrf},
            ).status_code
            == 200
        )
        assert (
            courier_http.post(
                f"/api/v1/pickup-delivery/tasks/{dt_id}/status",
                json={"to_status": "FAILED", "failure_reason": "Rumah kosong"},
                headers={"X-CSRF-Token": k_csrf},
            ).status_code
            == 200
        )
        assert (
            cashier_http.post(
                f"/api/v1/pickup-delivery/tasks/{dt_id}/status",
                json={"to_status": "ASSIGNED", "notes": "Antar ulang sore"},
                headers={"X-CSRF-Token": c_csrf},
            ).status_code
            == 200
        )
        assert (
            courier_http.post(
                f"/api/v1/pickup-delivery/tasks/{dt_id}/status",
                json={"to_status": "COMPLETED", "received_by_name": "Ibu Susi"},
                headers={"X-CSRF-Token": k_csrf},
            ).status_code
            == 200
        )

        with sf() as db:
            ord_db = db.scalar(select(Order).where(Order.id == uuid.UUID(order_id)))
            assert ord_db is not None and ord_db.operational_status == "COMPLETED"
            assert ord_db.completed_at is not None
            pck_db = db.scalar(select(PickupRequest).where(PickupRequest.id == uuid.UUID(pickup_id)))
            assert pck_db is not None and pck_db.status == "CONVERTED"
    finally:
        pub_http.close()
        cashier_http.close()
        courier_http.close()


@pytest.mark.e2e
@pytest.mark.postgres
def test_e2e_06_and_e2e_07_and_e2e_08_tracking_rbac_and_rollback(live_e2e_backend):
    base_url, sf = live_e2e_backend
    biz_id, _, cashier_u, staff_u, courier_u, _, srv_id = _seed_outlet(sf)

    pub_http = httpx.Client(base_url=base_url, timeout=10.0)
    cashier_http, c_csrf = _http_login(base_url, cashier_u)
    staff_http, s_csrf = _http_login(base_url, staff_u)
    courier_http, _ = _http_login(base_url, courier_u)
    try:
        # E2E-08: Transaction rollback on invalid service item (no orphan order)
        r_cust = cashier_http.post(
            "/api/v1/customers",
            json={"full_name": "Budi Rollback", "phone_e164": "081234567804"},
            headers={"X-CSRF-Token": c_csrf},
        )
        cust_id = r_cust.json()["data"]["id"]
        r_fail = cashier_http.post(
            "/api/v1/orders",
            json={
                "customer_id": cust_id,
                "items": [
                    {"service_id": str(srv_id), "quantity": "3.0"},
                    {"service_id": str(uuid.uuid4()), "quantity": "1.0"},
                ],
            },
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_fail.status_code == 404
        with sf() as db:
            assert db.query(Order).count() == 0

        # Retry valid order + E2E-06 Public Tracking
        r_ok = cashier_http.post(
            "/api/v1/orders",
            json={"customer_id": cust_id, "items": [{"service_id": str(srv_id), "quantity": "3.0"}]},
            headers={"X-CSRF-Token": c_csrf},
        )
        assert r_ok.status_code == 200
        order_id = r_ok.json()["data"]["id"]

        inv_data = cashier_http.get(f"/api/v1/invoices/{order_id}").json()["data"]
        raw_token = inv_data["tracking_url"].split("/track/")[-1]

        r_trk = pub_http.get(f"/api/v1/tracking/{raw_token}")
        assert r_trk.status_code == 200
        assert "Budi" not in r_trk.json()["data"]["customer_name_masked"]
        assert r_trk.json()["data"]["can_cancel"] is False
        assert pub_http.post(f"/api/v1/tracking/{raw_token}/cancel", json={"reason": "Batal"}).status_code == 403

        # E2E-07: STAFF cannot cancel via /transition; COURIER cannot access finances
        assert (
            staff_http.post(
                f"/api/v1/orders/{order_id}/transition",
                json={"to_status": "CANCELLED", "cancellation_reason": "x", "expected_version": 1},
                headers={"X-CSRF-Token": s_csrf},
            ).status_code
            == 403
        )
        assert courier_http.get("/api/v1/reports/finances").status_code == 403
    finally:
        pub_http.close()
        cashier_http.close()
        staff_http.close()
        courier_http.close()


@pytest.mark.e2e
@pytest.mark.postgres
@pytest.mark.concurrency
def test_e2e_09_and_e2e_10_concurrency_and_financial_reconciliation(live_e2e_backend):
    base_url, sf = live_e2e_backend
    biz_id, owner_u, cashier_u, _, _, _, srv_id = _seed_outlet(sf)

    c1, csrf1 = _http_login(base_url, cashier_u)
    c2, csrf2 = _http_login(base_url, cashier_u)
    owner_http, _ = _http_login(base_url, owner_u)
    try:
        cust_id = c1.post(
            "/api/v1/customers",
            json={"full_name": "E2E Reconcile", "phone_e164": "081234567805"},
            headers={"X-CSRF-Token": csrf1},
        ).json()["data"]["id"]

        ord_id = c1.post(
            "/api/v1/orders",
            json={"customer_id": cust_id, "items": [{"service_id": str(srv_id), "quantity": "5.0"}]},
            headers={"X-CSRF-Token": csrf1},
        ).json()["data"]["id"]  # 50,000

        # E2E-09: Parallel payments of 30,000 over real HTTP
        def pay_worker(client: httpx.Client, csrf: str) -> int:
            return client.post(
                f"/api/v1/orders/{ord_id}/payments",
                json={"amount": 30000, "method": "CASH"},
                headers={"X-CSRF-Token": csrf},
            ).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            codes = sorted([pool.submit(pay_worker, c1, csrf1).result(), pool.submit(pay_worker, c2, csrf2).result()])
        assert codes == [200, 422]

        # E2E-10: Expense + Dashboard + Finances + Outstanding + CSV reconciliation
        assert (
            c1.post(
                "/api/v1/expenses",
                json={
                    "category": "DETERGENT",
                    "amount": 10000,
                    "expense_date": str(date.today()),
                    "description": "Deterjen E2E",
                },
                headers={"X-CSRF-Token": csrf1},
            ).status_code
            == 200
        )

        dash = owner_http.get("/api/v1/reports/dashboard").json()["data"]
        fin = owner_http.get("/api/v1/reports/finances").json()["data"]
        out = owner_http.get("/api/v1/reports/outstanding").json()["data"]
        csv_ord = owner_http.get("/api/v1/reports/export/orders.csv")
        csv_pay = owner_http.get("/api/v1/reports/export/payments.csv")
        csv_exp = owner_http.get("/api/v1/reports/export/expenses.csv")

        assert dash["cash_received_period"] == fin["total_cash_received"] == 30000
        assert dash["expenses_period"] == fin["total_expenses"] == 10000
        assert dash["simple_cash_difference"] == fin["simple_cash_difference"] == 20000
        assert dash["outstanding_receivables"] == fin["outstanding_receivables"] == 20000
        assert len(out) == 1 and out[0]["remaining_amount"] == 20000
        assert csv_ord.status_code == 200 and "30000" in csv_ord.text
        assert csv_pay.status_code == 200 and "30000" in csv_pay.text
        assert csv_exp.status_code == 200 and "10000" in csv_exp.text
    finally:
        c1.close()
        c2.close()
        owner_http.close()
