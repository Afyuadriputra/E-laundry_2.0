"""Deterministic, reusable test data factories for all 16 core domain entities.

Uses `db.flush()` by default so records participate cleanly in both
savepoint-isolated sequential PostgreSQL sessions and committed concurrency setups.
"""

from __future__ import annotations

import itertools
import uuid
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.modules.businesses.models import Business, BusinessSettings
from app.modules.customers.models import Customer
from app.modules.expenses.models import Expense
from app.modules.orders.domain.state_machine import OperationalStatus
from app.modules.orders.models import Order, OrderItem
from app.modules.payments.models import Payment, PaymentVoid
from app.modules.pickup_delivery.models import (
    DeliveryTask,
    DeliveryTaskStatus,
    DeliveryTaskType,
    PickupRequest,
    PickupStatus,
)
from app.modules.services.models import Service
from app.modules.tracking.models import TrackingToken
from app.modules.tracking.service import TrackingService
from app.modules.users.models import User, UserRole

_seq = itertools.count(1)


def _next_seq() -> int:
    return next(_seq)


def create_business(
    db: Session,
    *,
    name: str | None = None,
    phone_e164: str | None = None,
    address: str = "Jl. Melati No. 10, Jakarta",
    timezone: str = "Asia/Jakarta",
    is_active: bool = True,
) -> Business:
    n = _next_seq()
    biz = Business(
        id=uuid.uuid4(),
        name=name or f"Laundry Uji {n}",
        phone_e164=phone_e164 or f"+628110000{n:04d}",
        address=address,
        timezone=timezone,
        is_active=is_active,
    )
    db.add(biz)
    db.flush()
    return biz


def create_business_settings(
    db: Session,
    business_id: uuid.UUID,
    *,
    pickup_enabled: bool = True,
    delivery_enabled: bool = True,
    default_delivery_fee: int = 5000,
    default_completion_hours: int = 48,
    weight_precision: int = 1,
    weight_rounding_mode: str = "HALF_UP",
) -> BusinessSettings:
    bs = BusinessSettings(
        id=uuid.uuid4(),
        business_id=business_id,
        pickup_enabled=pickup_enabled,
        delivery_enabled=delivery_enabled,
        default_delivery_fee=default_delivery_fee,
        default_completion_hours=default_completion_hours,
        weight_precision=weight_precision,
        weight_rounding_mode=weight_rounding_mode,
        operating_hours={"monday_friday": "08:00 - 21:00"},
    )
    db.add(bs)
    db.flush()
    return bs


def create_user(
    db: Session,
    business_id: uuid.UUID,
    *,
    role: UserRole = UserRole.CASHIER,
    username: str | None = None,
    full_name: str | None = None,
    password: str = "TestPass123!",
    phone_e164: str | None = None,
    is_active: bool = True,
) -> User:
    n = _next_seq()
    user = User(
        id=uuid.uuid4(),
        business_id=business_id,
        username=username or f"{role.value.lower()}_{n}",
        full_name=full_name or f"{role.value.title()} Test {n}",
        password_hash=hash_password(password),
        role=role.value,
        phone_e164=phone_e164 or f"+628120000{n:04d}",
        is_active=is_active,
    )
    db.add(user)
    db.flush()
    return user


def create_owner(db: Session, business_id: uuid.UUID, **kwargs) -> User:
    return create_user(db, business_id, role=UserRole.OWNER, **kwargs)


def create_cashier(db: Session, business_id: uuid.UUID, **kwargs) -> User:
    return create_user(db, business_id, role=UserRole.CASHIER, **kwargs)


def create_staff(db: Session, business_id: uuid.UUID, **kwargs) -> User:
    return create_user(db, business_id, role=UserRole.STAFF, **kwargs)


def create_courier(db: Session, business_id: uuid.UUID, **kwargs) -> User:
    return create_user(db, business_id, role=UserRole.COURIER, **kwargs)


def create_customer(
    db: Session,
    business_id: uuid.UUID,
    *,
    full_name: str | None = None,
    phone_e164: str | None = None,
    address: str = "Jl. Pelanggan No. 1",
    is_active: bool = True,
) -> Customer:
    n = _next_seq()
    cust = Customer(
        id=uuid.uuid4(),
        business_id=business_id,
        full_name=full_name or f"Pelanggan Uji {n}",
        phone_e164=phone_e164 or f"+628130000{n:04d}",
        address=address,
        is_active=is_active,
    )
    db.add(cust)
    db.flush()
    return cust


def create_service(
    db: Session,
    business_id: uuid.UUID,
    *,
    name: str | None = None,
    pricing_type: str = "PER_KG",
    unit: str = "KG",
    unit_price: int = 8000,
    estimated_hours: int = 48,
    requires_ironing: bool = True,
    is_active: bool = True,
) -> Service:
    n = _next_seq()
    srv = Service(
        id=uuid.uuid4(),
        business_id=business_id,
        name=name or f"Layanan Uji {n}",
        pricing_type=pricing_type,
        unit=unit,
        unit_price=unit_price,
        estimated_hours=estimated_hours,
        requires_ironing=requires_ironing,
        is_active=is_active,
        version=1,
    )
    db.add(srv)
    db.flush()
    return srv


def create_order(
    db: Session,
    business_id: uuid.UUID,
    customer_id: uuid.UUID,
    created_by: uuid.UUID,
    *,
    order_number: str | None = None,
    operational_status: str = OperationalStatus.RECEIVED.value,
    intake_method: str = "DROP_OFF",
    return_method: str = "SELF_PICKUP",
    subtotal_amount: int = 24000,
    extra_charge_amount: int = 0,
    delivery_fee_amount: int = 0,
    total_amount: int | None = None,
    estimated_completion_at: datetime | None = None,
    version: int = 1,
    pickup_request_id: uuid.UUID | None = None,
) -> Order:
    n = _next_seq()
    date_part = datetime.now(UTC).strftime("%Y%m%d")
    computed_total = (
        total_amount
        if total_amount is not None
        else subtotal_amount + extra_charge_amount + delivery_fee_amount
    )
    order = Order(
        id=uuid.uuid4(),
        business_id=business_id,
        customer_id=customer_id,
        created_by=created_by,
        pickup_request_id=pickup_request_id,
        order_number=order_number or f"ORD-{date_part}-{n:04d}",
        operational_status=operational_status,
        intake_method=intake_method,
        return_method=return_method,
        subtotal_amount=subtotal_amount,
        extra_charge_amount=extra_charge_amount,
        delivery_fee_amount=delivery_fee_amount,
        total_amount=computed_total,
        estimated_completion_at=estimated_completion_at or (datetime.now(UTC) + timedelta(days=2)),
        version=version,
    )
    db.add(order)
    db.flush()
    return order


def create_order_item(
    db: Session,
    order_id: uuid.UUID,
    service: Service,
    *,
    quantity: Decimal = Decimal("3.000"),
    line_total_amount: int | None = None,
) -> OrderItem:
    total = line_total_amount if line_total_amount is not None else int(quantity * service.unit_price)
    item = OrderItem(
        id=uuid.uuid4(),
        order_id=order_id,
        service_id=service.id,
        service_name_snapshot=service.name,
        pricing_type_snapshot=service.pricing_type,
        unit_snapshot=service.unit,
        quantity=quantity,
        unit_price_snapshot=service.unit_price,
        line_total_amount=total,
        requires_ironing_snapshot=service.requires_ironing,
    )
    db.add(item)
    db.flush()
    return item


def create_payment(
    db: Session,
    order_id: uuid.UUID,
    verified_by: uuid.UUID,
    *,
    amount: int = 24000,
    method: str = "CASH",
    verification_status: str = "VERIFIED",
    reference_note: str | None = "Pembayaran uji",
) -> Payment:
    now = datetime.now(UTC)
    payment = Payment(
        id=uuid.uuid4(),
        order_id=order_id,
        amount=amount,
        method=method,
        verification_status=verification_status,
        payment_time=now,
        verified_by=verified_by,
        verified_at=now,
        reference_note=reference_note,
    )
    db.add(payment)
    db.flush()
    return payment


def create_payment_void(
    db: Session,
    payment_id: uuid.UUID,
    voided_by: uuid.UUID,
    *,
    reason: str = "Salah input nominal",
) -> PaymentVoid:
    pv = PaymentVoid(
        id=uuid.uuid4(),
        payment_id=payment_id,
        reason=reason,
        voided_by=voided_by,
        voided_at=datetime.now(UTC),
    )
    db.add(pv)
    db.flush()
    return pv


def create_expense(
    db: Session,
    business_id: uuid.UUID,
    created_by: uuid.UUID,
    *,
    category: str = "DETERGENT",
    amount: int = 50000,
    expense_date: date | None = None,
    description: str = "Beli deterjen uji",
) -> Expense:
    exp = Expense(
        id=uuid.uuid4(),
        business_id=business_id,
        category=category,
        amount=amount,
        expense_date=expense_date or date.today(),
        description=description,
        created_by=created_by,
    )
    db.add(exp)
    db.flush()
    return exp


def create_pickup_request(
    db: Session,
    business_id: uuid.UUID,
    *,
    customer_id: uuid.UUID | None = None,
    status: str = PickupStatus.REQUESTED.value,
    requester_name: str = "Peminta Jemput Uji",
    phone_e164: str = "+6281400000001",
    pickup_address: str = "Jl. Jemput No. 5",
) -> PickupRequest:
    n = _next_seq()
    date_part = datetime.now(UTC).strftime("%Y%m%d")
    pickup = PickupRequest(
        id=uuid.uuid4(),
        business_id=business_id,
        customer_id=customer_id,
        request_number=f"PCK-{date_part}-{n:04d}",
        requester_name=requester_name,
        phone_e164=phone_e164,
        pickup_address=pickup_address,
        requested_date=date.today() + timedelta(days=1),
        requested_time_start=time(9, 0),
        requested_time_end=time(11, 0),
        status=status,
    )
    db.add(pickup)
    db.flush()
    return pickup


def create_delivery_task(
    db: Session,
    business_id: uuid.UUID,
    created_by: uuid.UUID,
    *,
    task_type: str = DeliveryTaskType.DELIVERY.value,
    order_id: uuid.UUID | None = None,
    pickup_request_id: uuid.UUID | None = None,
    courier_user_id: uuid.UUID | None = None,
    status: str = DeliveryTaskStatus.ASSIGNED.value,
    recipient_name: str = "Penerima Uji",
    destination_address: str = "Jl. Antar No. 9",
) -> DeliveryTask:
    task = DeliveryTask(
        id=uuid.uuid4(),
        business_id=business_id,
        task_type=task_type,
        order_id=order_id,
        pickup_request_id=pickup_request_id,
        courier_user_id=courier_user_id,
        status=status,
        recipient_name=recipient_name,
        destination_address=destination_address,
        created_by=created_by,
    )
    db.add(task)
    db.flush()
    return task


def create_tracking_token(
    db: Session,
    *,
    order_id: uuid.UUID | None = None,
    pickup_request_id: uuid.UUID | None = None,
    created_by: uuid.UUID | None = None,
    ttl_days: int = 90,
) -> tuple[TrackingToken, str]:
    raw_token, token_hash = TrackingService.generate_token_pair()
    token = TrackingToken(
        id=uuid.uuid4(),
        order_id=order_id,
        pickup_request_id=pickup_request_id,
        token_hash=token_hash,
        expires_at=datetime.now(UTC) + timedelta(days=ttl_days),
        created_by=created_by,
    )
    db.add(token)
    db.flush()
    return token, raw_token
