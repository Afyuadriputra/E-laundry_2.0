"""Fail-closed PostgreSQL Test Database Safety Guard.

Prevents accidental migrations, truncations, drops, or destructive tests
against development (laundry_dev), production, or ambiguous databases.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

from sqlalchemy.engine.url import URL, make_url

FORBIDDEN_DB_NAMES = frozenset({
    "laundry_dev",
    "laundry_prod",
    "laundry_production",
    "elaundry_db",
    "postgres",
    "template0",
    "template1",
})

ALLOWED_TEST_HOSTS = frozenset({
    "localhost",
    "127.0.0.1",
    "::1",
    "db",
    "postgres",
})

FORBIDDEN_ENVIRONMENTS = frozenset({
    "prod",
    "production",
    "staging",
    "stage",
    "live",
})


class UnsafeTestDatabaseError(RuntimeError):
    """Raised when a database URL or environment fails safety validation."""


@dataclass(frozen=True)
class VerifiedTestDatabase:
    database_name: str
    host: str
    port: int | None
    safe_display_url: str


def assert_safe_test_database(
    database_url: str | None,
    *,
    app_env: str | None = None,
) -> VerifiedTestDatabase:
    """Validate that `database_url` points to a dedicated, disposable PostgreSQL test DB.

    Fail-closed: raises `UnsafeTestDatabaseError` on any missing, ambiguous,
    non-PostgreSQL, non-local, or non-test database target.
    Never exposes password credentials in error messages.
    """
    env_val = (app_env if app_env is not None else os.getenv("APP_ENV", "test")).strip().lower()
    if env_val in FORBIDDEN_ENVIRONMENTS:
        raise UnsafeTestDatabaseError(
            f"Refusing destructive test operation in forbidden environment '{env_val}'."
        )

    if not database_url or not database_url.strip():
        raise UnsafeTestDatabaseError("Test database URL is empty or missing (fail-closed).")

    try:
        parsed: URL = make_url(database_url.strip())
    except Exception as exc:
        raise UnsafeTestDatabaseError(f"Invalid test database URL format: {exc}") from exc

    safe_url = parsed.render_as_string(hide_password=True)
    driver = (parsed.drivername or "").lower()
    if not driver.startswith("postgresql"):
        raise UnsafeTestDatabaseError(
            f"Expected PostgreSQL driver for PG test guard, got '{driver}' ({safe_url})."
        )

    host = (parsed.host or "").strip().lower()
    if not host or host not in ALLOWED_TEST_HOSTS:
        raise UnsafeTestDatabaseError(
            f"Refusing test database on non-local/unapproved host '{host}' ({safe_url})."
        )

    db_name = (parsed.database or "").strip()
    if not db_name:
        raise UnsafeTestDatabaseError(f"Database name is missing in URL ({safe_url}).")

    db_lower = db_name.lower()
    if db_lower in FORBIDDEN_DB_NAMES:
        raise UnsafeTestDatabaseError(
            f"Refusing operation on protected database '{db_name}' ({safe_url})."
        )

    if any(token in db_lower for token in ("prod", "production", "staging", "_dev")):
        raise UnsafeTestDatabaseError(
            f"Refusing operation on ambiguous/non-test database '{db_name}' ({safe_url})."
        )

    is_explicit_test_db = (
        db_lower == "laundry_test"
        or db_lower.endswith("_test")
        or db_lower.startswith("test_")
        or "_test_" in db_lower
        or db_lower.startswith("laundry_m2_")
    )
    if not is_explicit_test_db:
        raise UnsafeTestDatabaseError(
            f"Database '{db_name}' is not explicitly marked as a disposable test DB ({safe_url})."
        )

    return VerifiedTestDatabase(
        database_name=db_name,
        host=host,
        port=parsed.port,
        safe_display_url=safe_url,
    )
