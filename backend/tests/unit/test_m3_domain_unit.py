"""M3 Pure Unit Test Suite (no database, no network).

Covers UT-ORD-01..04, UT-PAY-01, UT-FIN-01, UT-DEL-01, UT-TRK-01, UT-CSV-01, UT-AUTH-01.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace

import pytest

from app.core.exceptions import BusinessInvariantException
from app.core.security import (
    generate_csrf_token,
    generate_session_token,
    hash_password,
    hash_session_token,
    verify_csrf_token,
    verify_password,
)
from app.modules.audit.service import _redact_dict
from app.modules.auth.service import _ensure_utc as auth_ensure_utc
from app.modules.customers.schemas import normalize_phone_e164
from app.modules.orders.domain.pricing import PricingEngine
from app.modules.orders.domain.state_machine import OperationalStatus, OrderStateMachine
from app.modules.payments.domain.balance import PaymentStatus, calculate_payment_balance
from app.modules.pickup_delivery.models import DeliveryTaskStatus
from app.modules.pickup_delivery.state_machine import DeliveryTaskStateMachine
from app.modules.reports.csv_export import sanitize_csv_cell
from app.modules.reports.service import (
    ACTIVE_OPERATIONAL_STATUSES,
    business_date_range_to_utc,
    compute_financial_snapshot,
)
from app.modules.tracking.service import mask_customer_name, mask_phone_number


@pytest.mark.unit
@pytest.mark.parametrize(
    ("weight", "precision", "mode", "min_w", "expected_billable", "expected_total"),
    [
        (Decimal("1.04"), 1, "HALF_UP", Decimal("3.0"), Decimal("3.0"), 24000),
        (Decimal("3.24"), 1, "HALF_UP", Decimal("3.0"), Decimal("3.2"), 25600),
        (Decimal("3.25"), 1, "HALF_UP", Decimal("3.0"), Decimal("3.3"), 26400),
        (Decimal("1.80"), 1, "HALF_UP", Decimal("2.0"), Decimal("2.0"), 16000),
        (Decimal("3.21"), 1, "CEILING", Decimal("3.0"), Decimal("3.3"), 26400),
        (Decimal("3.29"), 1, "DOWN", Decimal("3.0"), Decimal("3.2"), 25600),
        (Decimal("3.256"), 2, "HALF_UP", Decimal("3.0"), Decimal("3.26"), 26080),
    ],
)
def test_ut_ord_01_weight_precision_and_rounding(
    weight: Decimal,
    precision: int,
    mode: str,
    min_w: Decimal,
    expected_billable: Decimal,
    expected_total: int,
):
    res = PricingEngine.calculate_line_item(
        "PER_KG",
        weight,
        8000,
        weight_precision=precision,
        rounding_mode=mode,
        min_weight=min_w,
    )
    assert res.billable_quantity == expected_billable
    assert res.line_total == expected_total


@pytest.mark.unit
@pytest.mark.parametrize("bad_qty", [Decimal("0"), Decimal("-1"), Decimal("1.5")])
def test_ut_ord_02_per_item_quantity_validation(bad_qty: Decimal):
    with pytest.raises(ValueError):
        PricingEngine.calculate_line_item("PER_ITEM", bad_qty, 15000)


@pytest.mark.unit
def test_ut_ord_03_multi_item_and_negative_fees():
    res = PricingEngine.calculate_order(
        items=[
            ("PER_KG", Decimal("3.5"), 8000),
            ("PER_ITEM", Decimal("2"), 25000),
        ],
        extra_charge_amount=5000,
        delivery_fee_amount=7000,
    )
    assert res.subtotal_amount == 28000 + 50000
    assert res.total_amount == 90000

    with pytest.raises(ValueError):
        PricingEngine.calculate_order([("PER_ITEM", Decimal("1"), 10000)], extra_charge_amount=-1)
    with pytest.raises(ValueError):
        PricingEngine.calculate_order([("PER_ITEM", Decimal("1"), 10000)], delivery_fee_amount=-1)
    with pytest.raises(ValueError):
        PricingEngine.calculate_order([])


@pytest.mark.unit
def test_ut_ord_04_state_machine_canonical_and_completion_invariants():
    assert OrderStateMachine.can_transition("DRYING", "IRONING", requires_ironing=True)
    assert not OrderStateMachine.can_transition("DRYING", "IRONING", requires_ironing=False)
    assert OrderStateMachine.can_transition("DRYING", "QC_PACKING", requires_ironing=False)
    assert OrderStateMachine.can_transition("QC_PACKING", "READY")

    with pytest.raises(BusinessInvariantException):
        OrderStateMachine.validate_transition("READY", "COMPLETED", has_handoff=False, is_fully_paid=True)
    with pytest.raises(BusinessInvariantException):
        OrderStateMachine.validate_transition("READY", "COMPLETED", has_handoff=True, is_fully_paid=False)
    OrderStateMachine.validate_transition("READY", "COMPLETED", has_handoff=True, is_fully_paid=True)

    with pytest.raises(BusinessInvariantException):
        OrderStateMachine.validate_transition("RECEIVED", "CANCELLED", cancellation_reason="   ")
    assert OrderStateMachine.is_terminal(OperationalStatus.COMPLETED.value)
    assert OrderStateMachine.is_terminal(OperationalStatus.CANCELLED.value)


@pytest.mark.unit
def test_ut_pay_01_payment_balance_derivation():
    p_verified = SimpleNamespace(amount=20000, verification_status="VERIFIED", is_voided=False)
    p_pending = SimpleNamespace(amount=15000, verification_status="PENDING", is_voided=False)
    p_voided = SimpleNamespace(amount=30000, verification_status="VERIFIED", is_voided=True)

    bal_unpaid = calculate_payment_balance(50000, [p_pending, p_voided])
    assert bal_unpaid.payment_status == PaymentStatus.UNPAID
    assert bal_unpaid.remaining_amount == 50000

    bal_partial = calculate_payment_balance(50000, [p_verified, p_pending, p_voided])
    assert bal_partial.payment_status == PaymentStatus.PARTIALLY_PAID
    assert bal_partial.total_paid == 20000
    assert bal_partial.remaining_amount == 30000

    p_settle = SimpleNamespace(amount=30000, verification_status="VERIFIED", is_voided=False)
    bal_paid = calculate_payment_balance(50000, [p_verified, p_settle, p_voided])
    assert bal_paid.payment_status == PaymentStatus.PAID
    assert bal_paid.remaining_amount == 0


@pytest.mark.unit
def test_ut_fin_01_financial_snapshot_bug_user_01_cash_vs_receivables():
    # Base cash = 100,000; new order 50,000 with 20,000 DP -> cash 120,000, receivable 30,000
    snap_dp = compute_financial_snapshot(
        order_totals_non_cancelled=[(100000, 100000), (50000, 20000)],
        cash_received_period=120000,
        expenses_period=10000,
    )
    assert snap_dp["order_value_period"] == 150000
    assert snap_dp["cash_received_period"] == 120000
    assert snap_dp["outstanding_receivables"] == 30000
    assert snap_dp["simple_cash_difference"] == 110000

    # After settlement +30,000 -> cash 150,000, receivable 0
    snap_paid = compute_financial_snapshot(
        order_totals_non_cancelled=[(100000, 100000), (50000, 50000)],
        cash_received_period=150000,
        expenses_period=10000,
    )
    assert snap_paid["cash_received_period"] == 150000
    assert snap_paid["outstanding_receivables"] == 0
    assert snap_paid["simple_cash_difference"] == 140000


@pytest.mark.unit
def test_ut_del_01_delivery_task_state_machine():
    assert DeliveryTaskStateMachine.can_transition("PENDING", "ASSIGNED")
    assert DeliveryTaskStateMachine.can_transition("ASSIGNED", "EN_ROUTE")
    assert DeliveryTaskStateMachine.can_transition("EN_ROUTE", "ARRIVED")
    assert DeliveryTaskStateMachine.can_transition("ARRIVED", "COMPLETED")
    assert DeliveryTaskStateMachine.can_transition("FAILED", "ASSIGNED")

    # Illegal jumps
    assert not DeliveryTaskStateMachine.can_transition("FAILED", "COMPLETED")
    assert not DeliveryTaskStateMachine.can_transition("EN_ROUTE", "PENDING")
    assert not DeliveryTaskStateMachine.can_transition("COMPLETED", "ASSIGNED")

    with pytest.raises(BusinessInvariantException):
        DeliveryTaskStateMachine.validate_transition("ASSIGNED", "FAILED", failure_reason="   ")
    with pytest.raises(BusinessInvariantException):
        DeliveryTaskStateMachine.validate_transition("FAILED", DeliveryTaskStatus.COMPLETED.value)


@pytest.mark.unit
def test_ut_trk_01_pii_masking_and_phone_normalization():
    assert mask_customer_name("Ibu Ratna") == "I** R****"
    assert mask_customer_name("A") == "A"
    assert mask_customer_name("Ab") == "A*"
    assert mask_customer_name("   ") == "Pelanggan"
    assert mask_customer_name("Siti Nurhaliza") == "S*** N********"

    assert mask_phone_number("+6281234567890") == "+62812****7890"
    assert mask_phone_number("0812") == "08****"
    assert mask_phone_number(None) == "-"

    assert normalize_phone_e164("0812-3456-7890") == "+6281234567890"


@pytest.mark.unit
def test_ut_csv_01_sanitization_timezone_and_active_statuses():
    assert sanitize_csv_cell("=SUM(A1)") == "'=SUM(A1)"
    assert sanitize_csv_cell("+628123") == "'+628123"
    assert sanitize_csv_cell("-100") == "'-100"
    assert sanitize_csv_cell("@cmd") == "'@cmd"
    assert sanitize_csv_cell("Normal Text") == "Normal Text"

    assert "QC_PACKING" in ACTIVE_OPERATIONAL_STATUSES
    assert "PACKING" not in ACTIVE_OPERATIONAL_STATUSES

    # 2026-12-07 00:00 WIB == 2026-12-06 17:00 UTC
    start_utc, end_utc = business_date_range_to_utc(
        date(2026, 12, 7),
        date(2026, 12, 7),
        "Asia/Jakarta",
    )
    assert start_utc == datetime(2026, 12, 6, 17, 0, tzinfo=UTC)
    assert end_utc > start_utc + timedelta(hours=23)


@pytest.mark.unit
def test_ut_auth_01_security_helpers_and_audit_redaction():
    hashed = hash_password("Secret123!")
    assert verify_password("Secret123!", hashed)
    assert not verify_password("Wrong!", hashed)

    raw_sess = generate_session_token()
    assert len(hash_session_token(raw_sess)) == 64

    csrf = generate_csrf_token()
    assert verify_csrf_token(csrf, csrf)
    assert not verify_csrf_token(csrf, "other")

    naive_dt = datetime(2026, 12, 7, 10, 0, 0)
    assert auth_ensure_utc(naive_dt).tzinfo == UTC

    redacted = _redact_dict(
        {
            "username": "kasir",
            "password": "plain_password",
            "password_hash": "hash123",
            "nested": {"raw_token": "tok123", "id": str(uuid.uuid4())},
        }
    )
    assert redacted is not None
    assert redacted["password"] == "[REDACTED]"
    assert redacted["password_hash"] == "[REDACTED]"
    assert redacted["nested"]["raw_token"] == "[REDACTED]"
    assert redacted["username"] == "kasir"
