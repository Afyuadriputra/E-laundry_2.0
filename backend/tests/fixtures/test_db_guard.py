"""Self-tests for the fail-closed PostgreSQL Test Database Safety Guard."""

import pytest

from tests.fixtures.db_guard import (
    UnsafeTestDatabaseError,
    assert_safe_test_database,
)


@pytest.mark.unit
@pytest.mark.smoke
def test_db_guard_accepts_dedicated_local_test_databases():
    res = assert_safe_test_database(
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/laundry_test",
        app_env="test",
    )
    assert res.database_name == "laundry_test"
    assert res.host == "localhost"
    assert "secret_pw" not in res.safe_display_url

    res_disposable = assert_safe_test_database(
        "postgresql+psycopg://postgres:secret_pw@127.0.0.1:5432/laundry_m2_migration_verify",
        app_env="development",
    )
    assert res_disposable.database_name == "laundry_m2_migration_verify"


@pytest.mark.unit
@pytest.mark.smoke
@pytest.mark.parametrize(
    "bad_url",
    [
        None,
        "",
        "   ",
        "sqlite:///:memory:",
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/laundry_dev",
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/postgres",
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/laundry_prod",
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/elaundry_db",
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/custom_db",
        "postgresql+psycopg://postgres:secret_pw@remote.prod.internal:5432/laundry_test",
        "postgresql+psycopg://postgres:secret_pw@localhost:5432/",
        "not_a_valid_url",
    ],
)
def test_db_guard_rejects_unsafe_urls_and_redacts_secrets(bad_url):
    with pytest.raises(UnsafeTestDatabaseError) as exc_info:
        assert_safe_test_database(bad_url, app_env="test")
    assert "secret_pw" not in str(exc_info.value)


@pytest.mark.unit
@pytest.mark.smoke
@pytest.mark.parametrize("bad_env", ["production", "prod", "staging", "stage", "live"])
def test_db_guard_rejects_forbidden_environments(bad_env):
    with pytest.raises(UnsafeTestDatabaseError):
        assert_safe_test_database(
            "postgresql+psycopg://postgres:pw@localhost:5432/laundry_test",
            app_env=bad_env,
        )
