"""M10 Seeder Tests: Safety Guards, Deterministic Generation & Financial Invariants."""

from __future__ import annotations

import random
import uuid
from datetime import date

import pytest
from sqlalchemy.orm import Session

from scripts.seed_realistic_demo import (
    assert_safe_demo_target,
    build_realistic_dataset,
    validate_seeded_data,
)


def test_seeder_blocks_production_and_remote_targets():
    with pytest.raises(RuntimeError, match="non-local"):
        assert_safe_demo_target("postgresql+psycopg://u:p@db.prod.example.com:5432/laundry_dev")
    with pytest.raises(RuntimeError, match="production"):
        assert_safe_demo_target("postgresql+psycopg://u:p@localhost:5432/laundry_prod_demo")
    with pytest.raises(RuntimeError, match="unsafe"):
        assert_safe_demo_target("postgresql+psycopg://u:p@localhost:5432/postgres")
    assert assert_safe_demo_target("postgresql+psycopg://u:p@localhost:5432/laundry_test") == "laundry_test"


@pytest.mark.integration
@pytest.mark.postgres
def test_seeder_small_profile_on_isolated_pg(pg_seq_session: Session):
    summary = build_realistic_dataset(
        db=pg_seq_session,
        rng=random.Random(42),
        ref_date=date(2026, 12, 7),
        num_customers=30,
        num_orders=100,
        num_days=30,
        num_expenses=25,
        num_pickups=24,
    )
    assert summary["users"] == 10
    assert summary["customers"] == 30
    assert summary["orders"] == 100
    assert summary["services"] == 16
    integrity = validate_seeded_data(pg_seq_session, business_id=uuid.UUID(summary["business_id"]))
    assert integrity["total_orders"] == 100
    assert integrity["total_order_value"] == integrity["total_verified_paid"] + integrity["total_outstanding"]
