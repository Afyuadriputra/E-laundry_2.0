"""Self-tests for all 16 reusable domain test data factories on PostgreSQL 17."""

from __future__ import annotations

import pytest
from sqlalchemy.orm import Session

from app.modules.pickup_delivery.models import DeliveryTaskType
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
    create_payment,
    create_payment_void,
    create_pickup_request,
    create_service,
    create_staff,
    create_tracking_token,
)


@pytest.mark.postgres
@pytest.mark.smoke
def test_all_16_domain_factories_persist_cleanly_in_postgres(pg_seq_session: Session):
    biz = create_business(pg_seq_session)
    settings = create_business_settings(pg_seq_session, biz.id)
    owner = create_owner(pg_seq_session, biz.id)
    cashier = create_cashier(pg_seq_session, biz.id)
    staff = create_staff(pg_seq_session, biz.id)
    courier = create_courier(pg_seq_session, biz.id)
    customer = create_customer(pg_seq_session, biz.id)
    service = create_service(pg_seq_session, biz.id)
    order = create_order(pg_seq_session, biz.id, customer.id, cashier.id)
    item = create_order_item(pg_seq_session, order.id, service)
    payment = create_payment(pg_seq_session, order.id, cashier.id)
    void_rec = create_payment_void(pg_seq_session, payment.id, owner.id)
    expense = create_expense(pg_seq_session, biz.id, cashier.id)
    pickup = create_pickup_request(pg_seq_session, biz.id, customer_id=customer.id)
    task = create_delivery_task(
        pg_seq_session,
        biz.id,
        cashier.id,
        task_type=DeliveryTaskType.DELIVERY.value,
        order_id=order.id,
        courier_user_id=courier.id,
    )
    token_rec, raw_token = create_tracking_token(
        pg_seq_session,
        order_id=order.id,
        created_by=cashier.id,
    )

    assert settings.business_id == biz.id
    assert staff.role == "STAFF"
    assert item.order_id == order.id
    assert void_rec.payment_id == payment.id
    assert expense.business_id == biz.id
    assert pickup.business_id == biz.id
    assert task.courier_user_id == courier.id
    assert token_rec.order_id == order.id
    assert len(raw_token) >= 32
