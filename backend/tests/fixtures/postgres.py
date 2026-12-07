"""Isolated PostgreSQL 17 Test Fixtures for E-Laundry 2.0.

All operations pass through `assert_safe_test_database` (fail-closed) before
connecting, migrating, truncating, or executing tests.
"""

from __future__ import annotations

import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.db.session import get_db
from app.main import app
from tests.fixtures.db_guard import VerifiedTestDatabase, assert_safe_test_database

DEFAULT_PG_TEST_URL = "postgresql+psycopg://postgres:afyu@localhost:5432/laundry_test"

CANONICAL_19_BSD_TABLES = frozenset({
    "businesses",
    "business_settings",
    "users",
    "user_sessions",
    "customers",
    "services",
    "orders",
    "order_items",
    "order_status_history",
    "order_handoffs",
    "payments",
    "payment_voids",
    "expenses",
    "idempotency_records",
    "tracking_tokens",
    "pickup_requests",
    "delivery_tasks",
    "delivery_status_history",
    "audit_logs",
})


def get_verified_pg_test_url() -> tuple[str, VerifiedTestDatabase]:
    """Return validated PostgreSQL test URL after fail-closed safety guard."""
    raw_url = os.getenv("REAL_PG_TEST_URL", DEFAULT_PG_TEST_URL)
    verified = assert_safe_test_database(raw_url)
    return raw_url, verified


def truncate_all_business_tables(engine: Engine, verified: VerifiedTestDatabase) -> None:
    """Safely truncate all 19 canonical business tables in a verified test DB."""
    assert_safe_test_database(str(engine.url.render_as_string(hide_password=False)))
    assert verified.database_name
    table_list = ", ".join(sorted(CANONICAL_19_BSD_TABLES))
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE TABLE {table_list} RESTART IDENTITY CASCADE"))


@pytest.fixture(scope="session")
def pg_test_engine() -> Generator[Engine, None, None]:
    """Session-scoped PostgreSQL 17 engine guarded by `assert_safe_test_database`."""
    raw_url, _ = get_verified_pg_test_url()
    engine = create_engine(
        raw_url,
        pool_pre_ping=True,
        pool_size=10,
        max_overflow=10,
    )
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        engine.dispose()
        pytest.skip(f"PostgreSQL 17 test database unavailable: {exc}")
        return

    yield engine
    engine.dispose()


@pytest.fixture
def pg_seq_session(pg_test_engine: Engine) -> Generator[Session, None, None]:
    """Sequential PostgreSQL session using nested SAVEPOINT isolation.

    Even if application services invoke `db.commit()`, the outer transaction
    is rolled back at teardown so no test data leaks across sequential tests.
    """
    connection = pg_test_engine.connect()
    outer_tx = connection.begin()
    session_factory = sessionmaker(
        bind=connection,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        join_transaction_mode="create_savepoint",
    )
    session = session_factory()

    @event.listens_for(session, "after_transaction_end")
    def restart_savepoint(sess: Session, trans) -> None:  # type: ignore[no-untyped-def]
        if trans.nested and not trans._parent.nested:
            sess.begin_nested()

    session.begin_nested()
    try:
        yield session
    finally:
        session.close()
        if outer_tx.is_active:
            outer_tx.rollback()
        connection.close()


@pytest.fixture
def pg_concurrent_session_factory(
    pg_test_engine: Engine,
) -> Generator[sessionmaker[Session], None, None]:
    """Multi-connection session factory for real PostgreSQL concurrency & E2E tests.

    Truncates all 19 canonical tables before and after the test using the
    safety-guarded test database.
    """
    _, verified = get_verified_pg_test_url()
    truncate_all_business_tables(pg_test_engine, verified)
    factory = sessionmaker(
        bind=pg_test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    try:
        yield factory
    finally:
        truncate_all_business_tables(pg_test_engine, verified)


@pytest.fixture
def pg_app_client(pg_seq_session: Session) -> Generator[TestClient, None, None]:
    """FastAPI TestClient backed by the isolated sequential PostgreSQL session."""

    def _override_get_db() -> Generator[Session, None, None]:
        try:
            yield pg_seq_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
