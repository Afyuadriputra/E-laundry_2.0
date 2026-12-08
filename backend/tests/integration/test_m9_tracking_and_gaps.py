"""M9 Regression Tests: BUG-BE-01 Tracking Token Lifecycle, Pickup Continuity & M1 Gaps."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from app.core.exceptions import (
    ForbiddenException,
    GoneException,
    NotFoundException,
    ValidationException,
)
from app.modules.audit.models import AuditLog
from app.modules.expenses.models import Expense
from app.modules.expenses.schemas import ExpenseUpdate
from app.modules.expenses.service import ExpenseService
from app.modules.orders.schemas import OrderCreate, OrderItemCreate, ReturnMethod
from app.modules.orders.service import OrderService
from app.modules.pickup_delivery.schemas import (
    PickupConvertToOrderPayload,
    PublicPickupRequestCreate,
)
from app.modules.pickup_delivery.service import PickupDeliveryService
from app.modules.tracking.models import TrackingToken
from app.modules.tracking.service import TrackingService
from app.modules.users.schemas import UserUpdate
from app.modules.users.service import UserService
from tests.factories.domain_factories import (
    create_business,
    create_business_settings,
    create_cashier,
    create_customer,
    create_order,
    create_service,
)
from tests.fixtures.auth_clients import RoleClientsBundle


@pytest.mark.integration
@pytest.mark.postgres
def test_m9_trk_01_to_06_invoice_reads_and_prints_preserve_active_token(
    pg_role_clients: RoleClientsBundle,
    pg_seq_session: Session,
):
    """M9-TRK-01..06: Repeated invoice reads, HTML print, and thermal print preserve token & avoid proliferation."""
    cust = create_customer(pg_seq_session, pg_role_clients.business.id)
    order = create_order(pg_seq_session, pg_role_clients.business.id, cust.id, pg_role_clients.cashier.user.id)
    pg_seq_session.flush()

    inv1 = pg_role_clients.cashier.get(f"/api/v1/invoices/{order.id}")
    assert inv1.status_code == 200
    tok1 = inv1.json()["data"]["tracking_url"].split("/track/")[-1]

    # Re-open invoice, HTML print, and thermal print
    inv2 = pg_role_clients.cashier.get(f"/api/v1/invoices/{order.id}")
    html_res = pg_role_clients.cashier.get(f"/api/v1/invoices/{order.id}/html")
    therm_res = pg_role_clients.cashier.get(f"/api/v1/invoices/{order.id}/thermal")
    assert inv2.status_code == 200
    assert html_res.status_code == 200
    assert therm_res.status_code == 200
    assert inv2.json()["data"]["tracking_url"].endswith(f"/track/{tok1}")
    assert tok1 in html_res.text
    assert tok1 in therm_res.text

    # Public tracking using tok1 still works!
    trk_res = pg_role_clients.public.get(f"/api/v1/tracking/{tok1}")
    assert trk_res.status_code == 200
    assert trk_res.json()["data"]["order_number"] == order.order_number

    # Only 1 token row exists in PostgreSQL (no proliferation!)
    total_rows = pg_seq_session.query(TrackingToken).filter(TrackingToken.order_id == order.id).count()
    assert total_rows == 1


@pytest.mark.integration
@pytest.mark.postgres
def test_m9_trk_07_to_10_revoked_expired_invalid_and_isolation(pg_seq_session: Session):
    """M9-TRK-07..10: Explicit rotation revokes old token; expired/invalid rejected; isolated per order."""
    biz1 = create_business(pg_seq_session, name="Laundry A")
    biz2 = create_business(pg_seq_session, name="Laundry B")
    c1 = create_customer(pg_seq_session, biz1.id, full_name="Pelanggan Satu")
    c2 = create_customer(pg_seq_session, biz2.id, full_name="Pelanggan Dua")
    u1 = create_cashier(pg_seq_session, biz1.id)
    u2 = create_cashier(pg_seq_session, biz2.id)
    o1 = create_order(pg_seq_session, biz1.id, c1.id, u1.id)
    o2 = create_order(pg_seq_session, biz2.id, c2.id, u2.id)

    _, raw1 = TrackingService.get_or_create_order_token(pg_seq_session, o1.id, u1.id)
    _, raw2 = TrackingService.get_or_create_order_token(pg_seq_session, o2.id, u2.id)

    # Cross-customer isolation
    data1 = TrackingService.get_public_tracking_data(pg_seq_session, raw1)
    data2 = TrackingService.get_public_tracking_data(pg_seq_session, raw2)
    assert data1.order_number == o1.order_number
    assert data2.order_number == o2.order_number
    assert data1.order_number != data2.order_number

    # Explicit rotation revokes raw1
    _, raw1_new = TrackingService.rotate_order_token(pg_seq_session, o1.id, u1.id)
    with pytest.raises(GoneException):
        TrackingService.get_public_tracking_data(pg_seq_session, raw1)
    assert TrackingService.get_public_tracking_data(pg_seq_session, raw1_new).order_number == o1.order_number

    # Expired token rejected
    t_exp, raw_exp = TrackingService.create_order_tracking_token(pg_seq_session, o2.id, u2.id, ttl_days=-1)
    t_exp.expires_at = datetime.now(UTC) - timedelta(hours=1)
    pg_seq_session.flush()
    with pytest.raises(GoneException):
        TrackingService.get_public_tracking_data(pg_seq_session, raw_exp)

    # Invalid token rejected
    with pytest.raises(NotFoundException):
        TrackingService.get_public_tracking_data(pg_seq_session, "invalid_short")

    # Public cancel rejected
    with pytest.raises(ForbiddenException):
        TrackingService.cancel_order_by_customer(pg_seq_session, raw1_new, "cancel")


@pytest.mark.integration
@pytest.mark.postgres
def test_m9_trk_11_pickup_to_order_tracking_continuity(pg_seq_session: Session):
    """M9-TRK-11: Pickup tracking token works before conversion AND seamlessly tracks converted order."""
    biz = create_business(pg_seq_session)
    create_business_settings(pg_seq_session, biz.id)
    cashier = create_cashier(pg_seq_session, biz.id)
    srv = create_service(pg_seq_session, biz.id, unit_price=10000)

    pickup, raw_pickup_token = PickupDeliveryService.create_public_pickup_request(
        pg_seq_session,
        biz.id,
        PublicPickupRequestCreate(
            requester_name="Ibu Continuity",
            phone_e164="+628125550001",
            pickup_address="Jl. Teratai 5",
            requested_date=date.today(),
            requested_time_start=time(9, 0),
            requested_time_end=time(12, 0),
        ),
    )

    pre = TrackingService.get_public_tracking_data(pg_seq_session, raw_pickup_token)
    assert pre.tracking_type == "PICKUP_REQUEST"
    assert pre.order_number == pickup.request_number
    assert pre.current_status == "REQUESTED"

    # Mark pickup as PICKED_UP and convert to order
    pickup.status = "PICKED_UP"
    pg_seq_session.flush()
    order = PickupDeliveryService.convert_pickup_to_order(
        pg_seq_session,
        pickup.id,
        biz.id,
        PickupConvertToOrderPayload(service_id=srv.id, quantity=Decimal("3.0")),
        cashier.id,
    )

    # Original pickup tracking token now seamlessly shows the converted ORDER!
    post = TrackingService.get_public_tracking_data(pg_seq_session, raw_pickup_token)
    assert post.tracking_type == "ORDER"
    assert post.order_number == order.order_number


@pytest.mark.integration
@pytest.mark.postgres
def test_m9_gaps_shared_phone_audit_logs_and_delivery_enabled(pg_seq_session: Session):
    """M9.3 Gaps: Shared phone identity isolation, User/Expense audit logs, & delivery_enabled enforcement."""
    biz = create_business(pg_seq_session)
    create_business_settings(pg_seq_session, biz.id, delivery_enabled=False)
    cashier = create_cashier(pg_seq_session, biz.id)
    srv = create_service(pg_seq_session, biz.id, unit_price=10000)

    # Shared phone number with different names must NOT overwrite/misattribute customer identity
    o1 = OrderService.create_order(
        pg_seq_session,
        biz.id,
        cashier.id,
        OrderCreate(
            new_customer_name="Ibu Ratna",
            new_customer_phone="08127770001",
            items=[OrderItemCreate(service_id=srv.id, quantity=Decimal("3.0"))],
        ),
    )
    o2 = OrderService.create_order(
        pg_seq_session,
        biz.id,
        cashier.id,
        OrderCreate(
            new_customer_name="Pak Budi",
            new_customer_phone="08127770001",
            items=[OrderItemCreate(service_id=srv.id, quantity=Decimal("3.0"))],
        ),
    )
    assert o1.customer_id != o2.customer_id

    # delivery_enabled=False blocks HOME_DELIVERY order creation
    with pytest.raises(ValidationException):
        OrderService.create_order(
            pg_seq_session,
            biz.id,
            cashier.id,
            OrderCreate(
                customer_id=o1.customer_id,
                items=[OrderItemCreate(service_id=srv.id, quantity=Decimal("3.0"))],
                return_method=ReturnMethod.HOME_DELIVERY,
            ),
        )

    # USER_UPDATED audit log
    UserService.update_user(pg_seq_session, biz.id, cashier.id, UserUpdate(full_name="Kasir Updated"))
    assert pg_seq_session.query(AuditLog).filter(AuditLog.action == "USER_UPDATED", AuditLog.resource_id == cashier.id).count() == 1

    # EXPENSE_UPDATED and EXPENSE_DELETED audit logs
    exp = Expense(
        id=uuid.uuid4(),
        business_id=biz.id,
        category="DETERGENT",
        amount=20000,
        expense_date=date.today(),
        created_by=cashier.id,
    )
    pg_seq_session.add(exp)
    pg_seq_session.flush()
    ExpenseService.update_expense(pg_seq_session, exp.id, biz.id, ExpenseUpdate(amount=25000))
    ExpenseService.delete_expense(pg_seq_session, exp.id, biz.id)
    assert pg_seq_session.query(AuditLog).filter(AuditLog.action == "EXPENSE_UPDATED", AuditLog.resource_id == exp.id).count() == 1
    assert pg_seq_session.query(AuditLog).filter(AuditLog.action == "EXPENSE_DELETED", AuditLog.resource_id == exp.id).count() == 1
