"""Self-tests for PostgreSQL 17 fixtures, isolation, concurrency, and Alembic schema."""

from __future__ import annotations

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session, sessionmaker

from app.modules.businesses.models import Business
from tests.fixtures.postgres import CANONICAL_19_BSD_TABLES


@pytest.mark.postgres
@pytest.mark.smoke
def test_pg_schema_has_all_19_bsd_tables_and_alembic_head(pg_test_engine: Engine):
    with pg_test_engine.connect() as conn:
        tables = {
            row[0]
            for row in conn.execute(
                text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")
            ).fetchall()
        }
        alembic_head = conn.execute(text("SELECT version_num FROM alembic_version")).scalar()

    assert CANONICAL_19_BSD_TABLES.issubset(tables)
    assert alembic_head == "a619c28e401b"


@pytest.mark.postgres
@pytest.mark.smoke
def test_pg_sequential_isolation_rolls_back_even_after_commit(
    pg_seq_session: Session,
    pg_test_engine: Engine,
):
    biz_id = uuid.uuid4()
    biz = Business(
        id=biz_id,
        name="M2 Rollback Verify Laundry",
        phone_e164="+6281111119999",
        address="Jl. Uji Isolasi",
        timezone="Asia/Jakarta",
        is_active=True,
    )
    pg_seq_session.add(biz)
    pg_seq_session.commit()

    found_in_tx = pg_seq_session.scalar(select(Business).where(Business.id == biz_id))
    assert found_in_tx is not None

    # Independent connection outside the savepoint must NOT see uncommitted outer tx
    with pg_test_engine.connect() as ext_conn:
        ext_count = ext_conn.execute(
            text("SELECT COUNT(*) FROM businesses WHERE id = :bid"),
            {"bid": biz_id},
        ).scalar()
        assert ext_count == 0


@pytest.mark.postgres
@pytest.mark.postgres
@pytest.mark.concurrency
@pytest.mark.smoke
def test_pg_concurrent_connections_use_distinct_backend_pids(
    pg_concurrent_session_factory: sessionmaker[Session],
):
    def get_backend_pid() -> int:
        with pg_concurrent_session_factory() as sess:
            pid = sess.execute(text("SELECT pg_backend_pid()")).scalar()
            return int(pid)

    with ThreadPoolExecutor(max_workers=2) as pool:
        # Hold two sessions open simultaneously to guarantee distinct PG backend PIDs
        import threading

        barrier = threading.Barrier(2)

        def concurrent_pid() -> int:
            with pg_concurrent_session_factory() as sess:
                barrier.wait(timeout=5)
                return int(sess.execute(text("SELECT pg_backend_pid()")).scalar())

        f1 = pool.submit(concurrent_pid)
        f2 = pool.submit(concurrent_pid)
        pid1, pid2 = f1.result(), f2.result()

    assert pid1 != pid2


@pytest.mark.postgres
@pytest.mark.smoke
def test_pg_app_client_health_ready(pg_app_client: TestClient):
    res = pg_app_client.get("/api/v1/health/ready")
    assert res.status_code == 200
    assert res.json()["database"] == "connected"
