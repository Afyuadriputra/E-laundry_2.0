"""M4 Real PostgreSQL 17 Integration & Concurrency Test Suite.

All tests execute against isolated PostgreSQL `laundry_test` (never SQLite).
Concurrency tests use independent PostgreSQL connections synchronized via `threading.Barrier`.
"""

from __future__ import annotations

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.exceptions import BusinessInvariantException, ConflictException, ValidationException
from app.modules.audit.models import AuditLog
from app.modules.idempotency.models import IdempotencyRecord
from app.modules.idempotency.service import IdempotencyService
from app.modules.orders.domain.state_machine import OperationalStatus
from app.modules.orders.models import Order, OrderHandoff
from app.modules.orders.schemas import OrderCreate, OrderItemCreate, OrderStatusTransitionRequest
from app.modules.orders.service import OrderService
from app.modules.payments.domain.invariants import OverpaymentNotAllowedError
from app.modules.payments.schemas import PaymentCreate, PaymentMethod, PaymentVoidCreate
from app.modules.payments.service import PaymentService
from app.modules.pickup_delivery.models import (
    DeliveryTaskStatus,
    DeliveryTaskType,
    PickupStatus,
)
from app.modules.pickup_delivery.schemas import (
    DeliveryTaskStatusUpdate,
    PickupConfirmPayload,
    PickupConvertToOrderPayload,
)
from app.modules.pickup_delivery.service import PickupDeliveryService
from app.modules.reports.service import ReportsService
from app.modules.services.models import Service
from app.modules.tracking.models import TrackingToken
from app.modules.tracking.service import TrackingService
from tests.factories.domain_factories import (
    create_business,
    create_business_settings,
    create_cashier,
    create_courier,
    create_customer,
    create_delivery_task,
    create_expense,
    create_order,
    create_order_item,
    create_owner,
    create_pickup_request,
    create_service,
)


@pytest.mark.integration
@pytest.mark.postgres
@pytest.mark.concurrency
def test_it_ord_01_concurrent_optimistic_locking_on_postgres(
    pg_concurrent_session_factory: sessionmaker[Session],
):
    with pg_concurrent_session_factory() as setup_db:
        biz = create_business(setup_db)
        create_business_settings(setup_db, biz.id)
        cashier = create_cashier(setup_db, biz.id)
        cust = create_customer(setup_db, biz.id)
        srv = create_service(setup_db, biz.id)
        order = create_order(setup_db, biz.id, cust.id, cashier.id, version=1)
        create_order_item(setup_db, order.id, srv)
        setup_db.commit()
        biz_id, cashier_id, order_id = biz.id, cashier.id, order.id

    barrier = threading.Barrier(2)

    def worker_transition() -> str:
        with pg_concurrent_session_factory() as db:
            barrier.wait(timeout=5)
            try:
                OrderService.transition_status(
                    db=db,
                    business_id=biz_id,
                    user_id=cashier_id,
                    order_id=order_id,
                    request=OrderStatusTransitionRequest(
                        to_status=OperationalStatus.QUEUED,
                        expected_version=1,
                        reason="Concurrent transition",
                    ),
                )
                return "SUCCESS"
            except ConflictException as exc:
                assert exc.code == "VERSION_CONFLICT"
                return "CONFLICT"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = [f.result() for f in (pool.submit(worker_transition), pool.submit(worker_transition))]

    assert sorted(results) == ["CONFLICT", "SUCCESS"]
    with pg_concurrent_session_factory() as verify_db:
        refreshed = verify_db.scalar(select(Order).where(Order.id == order_id))
        assert refreshed is not None
        assert refreshed.version == 2
        assert refreshed.operational_status == OperationalStatus.QUEUED.value


@pytest.mark.integration
@pytest.mark.postgres
@pytest.mark.concurrency
def test_it_ord_02_concurrent_order_number_generation_no_collision(
    pg_concurrent_session_factory: sessionmaker[Session],
):
    with pg_concurrent_session_factory() as setup_db:
        biz = create_business(setup_db)
        create_business_settings(setup_db, biz.id)
        cashier = create_cashier(setup_db, biz.id)
        cust = create_customer(setup_db, biz.id)
        srv = create_service(setup_db, biz.id)
        setup_db.commit()
        biz_id, cashier_id, cust_id, srv_id = biz.id, cashier.id, cust.id, srv.id

    barrier = threading.Barrier(5)

    def worker_create() -> str:
        with pg_concurrent_session_factory() as db:
            barrier.wait(timeout=5)
            ord_obj = OrderService.create_order(
                db=db,
                business_id=biz_id,
                user_id=cashier_id,
                data=OrderCreate(
                    customer_id=cust_id,
                    items=[OrderItemCreate(service_id=srv_id, quantity=Decimal("3.0"))],
                ),
            )
            return ord_obj.order_number

    with ThreadPoolExecutor(max_workers=5) as pool:
        order_numbers = [f.result() for f in [pool.submit(worker_create) for _ in range(5)]]

    assert len(set(order_numbers)) == 5


@pytest.mark.integration
@pytest.mark.postgres
@pytest.mark.concurrency
def test_it_pay_01_concurrent_payments_prevent_overpayment(
    pg_concurrent_session_factory: sessionmaker[Session],
):
    with pg_concurrent_session_factory() as setup_db:
        biz = create_business(setup_db)
        cashier = create_cashier(setup_db, biz.id)
        cust = create_customer(setup_db, biz.id)
        order = create_order(setup_db, biz.id, cust.id, cashier.id, subtotal_amount=50000, total_amount=50000)
        setup_db.commit()
        biz_id, cashier_id, order_id = biz.id, cashier.id, order.id

    barrier = threading.Barrier(2)

    def worker_pay() -> str:
        with pg_concurrent_session_factory() as db:
            barrier.wait(timeout=5)
            try:
                PaymentService.record_payment(
                    db=db,
                    order_id=order_id,
                    business_id=biz_id,
                    verified_by_user_id=cashier_id,
                    payload=PaymentCreate(amount=30000, method=PaymentMethod.CASH),
                )
                return "PAID"
            except OverpaymentNotAllowedError:
                return "REJECTED"

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = [f.result() for f in (pool.submit(worker_pay), pool.submit(worker_pay))]

    assert sorted(outcomes) == ["PAID", "REJECTED"]


@pytest.mark.integration
@pytest.mark.postgres
def test_it_pay_02_idempotency_single_commit_and_failed_recovery(pg_seq_session: Session):
    biz = create_business(pg_seq_session)
    cashier = create_cashier(pg_seq_session, biz.id)
    cust = create_customer(pg_seq_session, biz.id)
    order = create_order(pg_seq_session, biz.id, cust.id, cashier.id, subtotal_amount=40000, total_amount=40000)
    pg_seq_session.flush()

    idem_key = f"pay-idem-{uuid.uuid4().hex}"
    # Seed a stale FAILED idempotency record to verify recovery (BUG-M1-05)
    failed_rec = IdempotencyRecord(
        id=uuid.uuid4(),
        scope_key=str(biz.id),
        operation="RECORD_PAYMENT",
        idempotency_key_hash=IdempotencyService._hash_string(idem_key),
        request_hash=IdempotencyService._hash_payload({"order_id": str(order.id), "amount": 20000, "method": "CASH", "reference_note": None}),
        status="FAILED",
        created_at=datetime.now(UTC),
        expires_at=datetime.now(UTC) + timedelta(minutes=30),
    )
    pg_seq_session.add(failed_rec)
    pg_seq_session.flush()

    p1 = PaymentService.record_payment(
        db=pg_seq_session,
        order_id=order.id,
        business_id=biz.id,
        verified_by_user_id=cashier.id,
        payload=PaymentCreate(amount=20000, method=PaymentMethod.CASH),
        idempotency_key=idem_key,
    )
    p2 = PaymentService.record_payment(
        db=pg_seq_session,
        order_id=order.id,
        business_id=biz.id,
        verified_by_user_id=cashier.id,
        payload=PaymentCreate(amount=20000, method=PaymentMethod.CASH),
        idempotency_key=idem_key,
    )
    assert p1.id == p2.id

    with pytest.raises(ConflictException) as exc_info:
        PaymentService.record_payment(
            db=pg_seq_session,
            order_id=order.id,
            business_id=biz.id,
            verified_by_user_id=cashier.id,
            payload=PaymentCreate(amount=10000, method=PaymentMethod.CASH),
            idempotency_key=idem_key,
        )
    assert exc_info.value.code == "IDEMPOTENCY_PAYLOAD_MISMATCH"


@pytest.mark.integration
@pytest.mark.postgres
@pytest.mark.concurrency
def test_it_pud_01_concurrent_pickup_conversion_single_order_invariant(
    pg_concurrent_session_factory: sessionmaker[Session],
):
    with pg_concurrent_session_factory() as setup_db:
        biz = create_business(setup_db)
        create_business_settings(setup_db, biz.id)
        cashier = create_cashier(setup_db, biz.id)
        cust = create_customer(setup_db, biz.id)
        srv = create_service(setup_db, biz.id)
        pickup = create_pickup_request(
            setup_db, biz.id, customer_id=cust.id, status=PickupStatus.AT_LAUNDRY.value
        )
        setup_db.commit()
        biz_id, cashier_id, pickup_id, srv_id = biz.id, cashier.id, pickup.id, srv.id

    barrier = threading.Barrier(2)

    def worker_convert() -> str:
        with pg_concurrent_session_factory() as db:
            barrier.wait(timeout=5)
            try:
                PickupDeliveryService.convert_pickup_to_order(
                    db=db,
                    pickup_id=pickup_id,
                    business_id=biz_id,
                    payload=PickupConvertToOrderPayload(service_id=srv_id, quantity=Decimal("3.0")),
                    staff_id=cashier_id,
                )
                return "CONVERTED"
            except ValidationException:
                return "ALREADY_CONVERTED"

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = [f.result() for f in (pool.submit(worker_convert), pool.submit(worker_convert))]

    assert sorted(outcomes) == ["ALREADY_CONVERTED", "CONVERTED"]


@pytest.mark.integration
@pytest.mark.postgres
def test_it_pud_02_delivery_completion_enforces_payment_completed_at_and_audit(
    pg_seq_session: Session,
):
    biz = create_business(pg_seq_session)
    create_business_settings(pg_seq_session, biz.id)
    cashier = create_cashier(pg_seq_session, biz.id)
    courier = create_courier(pg_seq_session, biz.id)
    cust = create_customer(pg_seq_session, biz.id)
    srv = create_service(pg_seq_session, biz.id)
    order = create_order(
        pg_seq_session,
        biz.id,
        cust.id,
        cashier.id,
        operational_status=OperationalStatus.READY.value,
        subtotal_amount=24000,
        total_amount=24000,
    )
    create_order_item(pg_seq_session, order.id, srv)
    task = create_delivery_task(
        pg_seq_session,
        biz.id,
        cashier.id,
        task_type=DeliveryTaskType.DELIVERY.value,
        order_id=order.id,
        courier_user_id=courier.id,
        status=DeliveryTaskStatus.EN_ROUTE.value,
    )

    # 1. Invalid courier role assignment rejected (BUG-M1-08)
    pickup = create_pickup_request(pg_seq_session, biz.id, customer_id=cust.id)
    with pytest.raises(ValidationException):
        PickupDeliveryService.confirm_pickup_request(
            db=pg_seq_session,
            pickup_id=pickup.id,
            business_id=biz.id,
            payload=PickupConfirmPayload(
                confirmed_start_at=datetime.now(UTC) + timedelta(hours=1),
                confirmed_end_at=datetime.now(UTC) + timedelta(hours=2),
                courier_user_id=cashier.id,  # Not a COURIER!
            ),
            staff_id=cashier.id,
        )

    # 2. Unpaid order cannot be COMPLETED via courier delivery (BUG-M1-01)
    with pytest.raises(BusinessInvariantException):
        PickupDeliveryService.update_delivery_task_status(
            db=pg_seq_session,
            task_id=task.id,
            business_id=biz.id,
            payload=DeliveryTaskStatusUpdate(to_status=DeliveryTaskStatus.COMPLETED.value),
            user_id=courier.id,
        )
    pg_seq_session.rollback()

    # Re-seed clean state after rollback inside savepoint and pay first
    biz = create_business(pg_seq_session)
    cashier = create_cashier(pg_seq_session, biz.id)
    courier = create_courier(pg_seq_session, biz.id)
    cust = create_customer(pg_seq_session, biz.id)
    srv = create_service(pg_seq_session, biz.id)
    order = create_order(
        pg_seq_session,
        biz.id,
        cust.id,
        cashier.id,
        operational_status=OperationalStatus.READY.value,
        subtotal_amount=24000,
        total_amount=24000,
    )
    create_order_item(pg_seq_session, order.id, srv)
    PaymentService.record_payment(
        db=pg_seq_session,
        order_id=order.id,
        business_id=biz.id,
        verified_by_user_id=cashier.id,
        payload=PaymentCreate(amount=24000, method=PaymentMethod.CASH),
    )
    task = create_delivery_task(
        pg_seq_session,
        biz.id,
        cashier.id,
        task_type=DeliveryTaskType.DELIVERY.value,
        order_id=order.id,
        courier_user_id=courier.id,
        status=DeliveryTaskStatus.ARRIVED.value,
    )
    completed_task = PickupDeliveryService.update_delivery_task_status(
        db=pg_seq_session,
        task_id=task.id,
        business_id=biz.id,
        payload=DeliveryTaskStatusUpdate(
            to_status=DeliveryTaskStatus.COMPLETED.value,
            received_by_name="Penerima Sah",
        ),
        user_id=courier.id,
    )
    assert completed_task.status == DeliveryTaskStatus.COMPLETED.value
    pg_seq_session.refresh(order)
    assert order.operational_status == OperationalStatus.COMPLETED.value
    assert order.completed_at is not None
    handoff = pg_seq_session.scalar(select(OrderHandoff).where(OrderHandoff.order_id == order.id))
    assert handoff is not None and handoff.confirmed_at is not None
    audit = pg_seq_session.scalar(
        select(AuditLog).where(
            AuditLog.resource_id == order.id,
            AuditLog.action == "ORDER_COMPLETED",
        )
    )
    assert audit is not None


@pytest.mark.integration
@pytest.mark.postgres
def test_it_rep_01_and_it_fin_01_dashboard_qc_packing_timezone_and_bug_user_01(
    pg_seq_session: Session,
):
    biz = create_business(pg_seq_session, timezone="Asia/Jakarta")
    owner = create_owner(pg_seq_session, biz.id)
    cashier = create_cashier(pg_seq_session, biz.id)
    cust = create_customer(pg_seq_session, biz.id)

    # Order 1: QC_PACKING (must be counted in active_orders_count, BUG-M1-03)
    o1 = create_order(
        pg_seq_session,
        biz.id,
        cust.id,
        cashier.id,
        operational_status=OperationalStatus.QC_PACKING.value,
        subtotal_amount=100000,
        total_amount=100000,
    )
    PaymentService.record_payment(
        db=pg_seq_session,
        order_id=o1.id,
        business_id=biz.id,
        verified_by_user_id=cashier.id,
        payload=PaymentCreate(amount=100000, method=PaymentMethod.CASH),
    )

    # Order 2: Rp 50,000, DP 20,000 -> cash 120,000, receivable 30,000 (BUG-USER-01)
    o2 = create_order(
        pg_seq_session,
        biz.id,
        cust.id,
        cashier.id,
        operational_status=OperationalStatus.WASHING.value,
        subtotal_amount=50000,
        total_amount=50000,
    )
    dp_pay = PaymentService.record_payment(
        db=pg_seq_session,
        order_id=o2.id,
        business_id=biz.id,
        verified_by_user_id=cashier.id,
        payload=PaymentCreate(amount=20000, method=PaymentMethod.CASH),
    )

    dash_dp = ReportsService.get_dashboard_summary(pg_seq_session, biz.id, "OWNER")
    assert dash_dp.active_orders_count == 2  # both QC_PACKING & WASHING counted!
    assert dash_dp.cash_received_period == 120000
    assert dash_dp.outstanding_receivables == 30000

    # Void DP and pay full 50,000 -> cash 150,000, receivable 0
    PaymentService.void_payment(
        db=pg_seq_session,
        payment_id=dp_pay.id,
        business_id=biz.id,
        voided_by_user_id=owner.id,
        payload=PaymentVoidCreate(reason="Koreksi metode bayar"),
    )
    PaymentService.record_payment(
        db=pg_seq_session,
        order_id=o2.id,
        business_id=biz.id,
        verified_by_user_id=cashier.id,
        payload=PaymentCreate(amount=50000, method=PaymentMethod.QRIS_MANUAL),
    )
    create_expense(pg_seq_session, biz.id, cashier.id, amount=10000)

    dash_final = ReportsService.get_dashboard_summary(pg_seq_session, biz.id, "OWNER")
    assert dash_final.cash_received_period == 150000
    assert dash_final.outstanding_receivables == 0
    assert dash_final.expenses_period == 10000
    assert dash_final.simple_cash_difference == 140000


@pytest.mark.integration
@pytest.mark.postgres
def test_it_trk_01_token_rotation_revokes_previous_active_token(pg_seq_session: Session):
    biz = create_business(pg_seq_session)
    cashier = create_cashier(pg_seq_session, biz.id)
    cust = create_customer(pg_seq_session, biz.id)
    order = create_order(pg_seq_session, biz.id, cust.id, cashier.id)

    # Read/get_or_create is idempotent and does not revoke or proliferate tokens
    t1, raw1 = TrackingService.get_or_create_order_token(pg_seq_session, order.id, cashier.id)
    t1_again, raw1_again = TrackingService.get_or_create_order_token(pg_seq_session, order.id, cashier.id)
    assert t1.id == t1_again.id
    assert raw1 == raw1_again

    # Explicit rotation revokes t1 and issues t2
    t2, raw2 = TrackingService.rotate_order_token(pg_seq_session, order.id, cashier.id)
    assert t1.id != t2.id
    assert raw1 != raw2
    active_count = pg_seq_session.query(TrackingToken).filter(
        TrackingToken.order_id == order.id,
        TrackingToken.revoked_at.is_(None),
    ).count()
    assert active_count == 1


@pytest.mark.integration
@pytest.mark.postgres
def test_it_set_01_business_settings_applied_to_order_creation(pg_seq_session: Session):
    biz = create_business(pg_seq_session)
    create_business_settings(
        pg_seq_session,
        biz.id,
        weight_precision=2,
        weight_rounding_mode="CEILING",
        default_completion_hours=72,
    )
    cashier = create_cashier(pg_seq_session, biz.id)
    cust = create_customer(pg_seq_session, biz.id)
    srv = Service(
        id=uuid.uuid4(),
        business_id=biz.id,
        name="Kiloan Custom",
        pricing_type="PER_KG",
        unit="KG",
        unit_price=10000,
        estimated_hours=None,
        requires_ironing=False,
        is_active=True,
        version=1,
    )
    pg_seq_session.add(srv)
    pg_seq_session.flush()

    order = OrderService.create_order(
        db=pg_seq_session,
        business_id=biz.id,
        user_id=cashier.id,
        data=OrderCreate(
            customer_id=cust.id,
            items=[OrderItemCreate(service_id=srv.id, quantity=Decimal("3.111"))],
        ),
    )
    # 3.111 with precision=2, CEILING -> 3.12 kg -> 31,200
    assert order.total_amount == 31200
    delta_hours = (order.estimated_completion_at - order.created_at).total_seconds() / 3600.0
    assert 71.9 <= delta_hours <= 72.1
