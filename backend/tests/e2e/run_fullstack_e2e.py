"""Isolated Full-Stack E2E Runner for M8.9 (PostgreSQL laundry_test + Uvicorn + Vite + Playwright)."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.request
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

from alembic.config import Config
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from alembic import command

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent
FRONTEND_DIR = ROOT_DIR / "frontend"

sys.path.insert(0, str(BACKEND_DIR))

from app.core.security import hash_password  # noqa: E402
from app.modules.businesses.models import Business, BusinessSettings  # noqa: E402
from app.modules.customers.models import Customer  # noqa: E402
from app.modules.orders.models import Order, OrderItem, OrderStatusHistory  # noqa: E402
from app.modules.payments.models import Payment  # noqa: E402
from app.modules.services.models import Service  # noqa: E402
from app.modules.users.models import User  # noqa: E402
from tests.fixtures.postgres import (  # noqa: E402
    DEFAULT_PG_TEST_URL,
    get_verified_pg_test_url,
    truncate_all_business_tables,
)


def seed_isolated_fullstack_db(pg_url: str) -> None:
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", pg_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(pg_url)
    _, verified = get_verified_pg_test_url()
    truncate_all_business_tables(engine, verified)

    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    with SessionLocal() as db:
        biz = Business(
            name="E-Laundry M8 Test",
            phone_e164="+628111000111",
            address="Jl. Pengujian No. 8, Jakarta",
            timezone="Asia/Jakarta",
            is_active=True,
        )
        db.add(biz)
        db.flush()

        settings = BusinessSettings(
            business_id=biz.id,
            pickup_enabled=True,
            delivery_enabled=True,
            default_delivery_fee=5000,
            default_completion_hours=48,
            weight_precision=1,
            weight_rounding_mode="HALF_UP",
        )
        db.add(settings)

        owner = User(
            business_id=biz.id,
            username="owner_m8",
            full_name="Owner M8",
            password_hash=hash_password("Owner123!"),
            role="OWNER",
            phone_e164="+628111000101",
            is_active=True,
        )
        cashier = User(
            business_id=biz.id,
            username="kasir_m8",
            full_name="Kasir M8",
            password_hash=hash_password("Kasir123!"),
            role="CASHIER",
            phone_e164="+628111000102",
            is_active=True,
        )
        staff = User(
            business_id=biz.id,
            username="staff_m8",
            full_name="Staff M8",
            password_hash=hash_password("Staff123!"),
            role="STAFF",
            phone_e164="+628111000103",
            is_active=True,
        )
        courier = User(
            business_id=biz.id,
            username="kurir_m8",
            full_name="Kurir M8",
            password_hash=hash_password("Kurir123!"),
            role="COURIER",
            phone_e164="+628111000104",
            is_active=True,
        )
        db.add_all([owner, cashier, staff, courier])
        db.flush()

        svc_kiloan = Service(
            business_id=biz.id,
            name="Cuci Komplit Kiloan",
            pricing_type="PER_KG",
            unit="KG",
            unit_price=10000,
            estimated_hours=48,
            requires_ironing=True,
            is_active=True,
        )
        svc_satuan = Service(
            business_id=biz.id,
            name="Bedcover Satuan",
            pricing_type="PER_ITEM",
            unit="PCS",
            unit_price=25000,
            estimated_hours=48,
            requires_ironing=False,
            is_active=True,
        )
        db.add_all([svc_kiloan, svc_satuan])

        cust_base = Customer(
            business_id=biz.id,
            full_name="Pelanggan Baseline",
            phone_e164="+6281200000001",
            address="Jl. Baseline No. 1",
            is_active=True,
        )
        db.add(cust_base)
        db.flush()

        # Seed BUG-USER-01 baseline: Rp 100.000 completed & paid order today (WIB)
        now_wib = datetime.now(ZoneInfo("Asia/Jakarta"))
        today_utc = now_wib.astimezone(UTC)
        base_order = Order(
            business_id=biz.id,
            order_number="ORD-BASE-100K",
            customer_id=cust_base.id,
            operational_status="COMPLETED",
            intake_method="DROP_OFF",
            return_method="SELF_PICKUP",
            subtotal_amount=100000,
            extra_charge_amount=0,
            delivery_fee_amount=0,
            total_amount=100000,
            estimated_completion_at=today_utc + timedelta(hours=24),
            completed_at=today_utc,
            created_by=cashier.id,
            version=1,
        )
        db.add(base_order)
        db.flush()

        db.add(
            OrderItem(
                order_id=base_order.id,
                service_id=svc_kiloan.id,
                service_name_snapshot=svc_kiloan.name,
                pricing_type_snapshot="PER_KG",
                unit_snapshot="KG",
                quantity=Decimal("10.0"),
                unit_price_snapshot=10000,
                line_total_amount=100000,
                requires_ironing_snapshot=True,
            )
        )
        db.add(
            OrderStatusHistory(
                order_id=base_order.id,
                from_status=None,
                to_status="COMPLETED",
                changed_by=cashier.id,
                reason="Baseline Rp 100.000",
            )
        )
        db.add(
            Payment(
                order_id=base_order.id,
                amount=100000,
                method="CASH",
                verification_status="VERIFIED",
                payment_time=today_utc,
                verified_by=cashier.id,
                verified_at=today_utc,
                reference_note="Baseline kas Rp 100.000",
            )
        )
        db.commit()
    engine.dispose()


def wait_for_http(url: str, timeout_s: float = 30.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status < 500:
                    return
        except Exception:
            time.sleep(0.4)
    raise RuntimeError(f"Timed out waiting for {url}")


def main() -> int:
    pg_url, _ = get_verified_pg_test_url()
    if not pg_url:
        pg_url = DEFAULT_PG_TEST_URL

    print(f"[M8.9] Seeding isolated test DB: {pg_url.split('@')[-1]}")
    seed_isolated_fullstack_db(pg_url)

    backend_env = os.environ.copy()
    backend_env["DATABASE_URL"] = pg_url
    backend_env["ALLOWED_ORIGINS"] = "http://127.0.0.1:5174,http://localhost:5174"
    backend_env["ENVIRONMENT"] = "test"
    backend_env["COOKIE_SECURE"] = "false"

    frontend_env = os.environ.copy()
    frontend_env["VITE_API_TARGET"] = "http://127.0.0.1:8009"

    uvicorn_proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8009",
        ],
        cwd=str(BACKEND_DIR),
        env=backend_env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )

    vite_cmd = "npx.cmd" if os.name == "nt" else "npx"
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    print("[M8.9/M9] Building production frontend bundle for preview server...")
    subprocess.run([npm_cmd, "run", "build"], cwd=str(FRONTEND_DIR), env=frontend_env, check=True)

    vite_proc = subprocess.Popen(
        [vite_cmd, "vite", "preview", "--host", "127.0.0.1", "--port", "5174", "--strictPort"],
        cwd=str(FRONTEND_DIR),
        env=frontend_env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )

    try:
        wait_for_http("http://127.0.0.1:8009/api/v1/health/live", 30)
        wait_for_http("http://127.0.0.1:5174/", 30)
        print("[M8.9] Backend (8009) and Frontend (5174) are UP. Running Playwright...")

        pw_cmd = "npx.cmd" if os.name == "nt" else "npx"
        res1 = subprocess.run(
            [
                pw_cmd,
                "playwright",
                "test",
                "e2e/m8-fullstack-e2e.spec.ts",
                "--config=playwright.fullstack.config.ts",
                "--reporter=list",
            ],
            cwd=str(FRONTEND_DIR),
            env=frontend_env,
        )
        if res1.returncode != 0:
            return res1.returncode
        result = subprocess.run(
            [
                pw_cmd,
                "playwright",
                "test",
                "e2e/m11-tracking-e2e.spec.ts",
                "--config=playwright.fullstack.config.ts",
                "--reporter=list",
            ],
            cwd=str(FRONTEND_DIR),
            env=frontend_env,
        )
        return result.returncode
    finally:
        for proc in (vite_proc, uvicorn_proc):
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
        cleanup_engine = create_engine(pg_url)
        _, verified = get_verified_pg_test_url()
        truncate_all_business_tables(cleanup_engine, verified)
        cleanup_engine.dispose()


if __name__ == "__main__":
    raise SystemExit(main())
