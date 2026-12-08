"""Realistic Pekanbaru Business Data Seeder for E-Laundry 2.0 (M10).

Safety:
- Default mode is non-destructive (`--seed-only` requires an empty target DB, `--dry-run` writes nothing).
- Resetting requires explicit `--reset-and-seed --confirm-reset` and is strictly guarded to local
  non-production databases (`laundry_dev`, `laundry_test`, or names containing dev/test/demo).
"""

from __future__ import annotations

import argparse
import hashlib
import random
import sys
import uuid
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import create_engine, func, text
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

import app.db.models_registry  # noqa: E402, F401
from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.modules.audit.models import AuditLog  # noqa: E402
from app.modules.businesses.models import Business, BusinessSettings  # noqa: E402
from app.modules.customers.models import Customer  # noqa: E402
from app.modules.expenses.models import Expense  # noqa: E402
from app.modules.orders.domain.pricing import PricingEngine  # noqa: E402
from app.modules.orders.models import Order, OrderHandoff, OrderItem, OrderStatusHistory  # noqa: E402
from app.modules.payments.domain.balance import calculate_payment_balance  # noqa: E402
from app.modules.payments.models import Payment, PaymentVoid  # noqa: E402
from app.modules.pickup_delivery.models import (  # noqa: E402
    DeliveryStatusHistory,
    DeliveryTask,
    PickupRequest,
)
from app.modules.services.models import Service  # noqa: E402
from app.modules.tracking.models import TrackingToken  # noqa: E402
from app.modules.tracking.service import TrackingService  # noqa: E402
from app.modules.users.models import User  # noqa: E402

WIB = ZoneInfo("Asia/Jakarta")

PROFILES: dict[str, dict[str, int]] = {
    "small": {"customers": 30, "orders": 100, "days": 30, "expenses": 25, "pickups": 24},
    "standard": {"customers": 150, "orders": 1200, "days": 180, "expenses": 125, "pickups": 165},
    "large": {"customers": 300, "orders": 3000, "days": 365, "expenses": 240, "pickups": 320},
}

FIRST_NAMES = [
    "Muhammad", "Nur", "Rafi", "Intan", "Rahmat", "Nadia", "Salsabila", "Kevin",
    "Melati", "Wahyu", "Dinda", "Farhan", "Aulia", "Bagus", "Putri", "Ilham",
    "Tari", "Reza", "Anisa", "Fauzan", "Fitri", "Teguh", "Yuni", "Hafiz",
    "Lestari", "Iqbal", "Riska", "Bayu", "Sari", "Galih", "Wulan", "Yusuf",
    "Citra", "Agus", "Kartika", "Naufal", "Maya", "Adi", "Dewi", "Rian",
]

LAST_NAMES = [
    "Ramadhan", "Putri", "Akbar", "Permatasari", "Hidayat", "Safitri", "Aditya",
    "Anggraini", "Pratama", "Maharani", "Saputra", "Wijaya", "Kusuma", "Sari",
    "Nugroho", "Handayani", "Maulana", "Puspita", "Santoso", "Utami", "Hakim",
    "Wulandari", "Firmansyah", "Rahayu", "Setiawan", "Marlina", "Gunawan", "Nasution",
    "Lubis", "Siregar", "Harahap", "Tanjung", "Chaniago", "Pohan",
]

PEKANBARU_AREAS = [
    ("Panam", ["Jl. HR. Soebrantas", "Jl. Garuda Sakti", "Jl. Bina Widya", "Jl. Bangau Sakti"]),
    ("Simpang Baru", ["Jl. Taman Karya", "Jl. Purwodadi", "Jl. Cipta Karya", "Jl. Merak Sakti"]),
    ("Tuah Karya", ["Jl. Suka Karya", "Jl. Kualu", "Jl. Kubang Raya", "Jl. Rimbo Panjang"]),
    ("Air Putih", ["Jl. Delima", "Jl. Melati Indah", "Jl. Naga Sakti", "Jl. Rajawali Sakti"]),
    ("Sidomulyo", ["Jl. Soekarno-Hatta", "Jl. Paus", "Jl. Duyung", "Jl. Adi Sucipto"]),
    ("Marpoyan Damai", ["Jl. Kaharuddin Nasution", "Jl. Kartama", "Jl. Arifin Ahmad", "Jl. Paus Ujung"]),
    ("Sukajadi", ["Jl. Ahmad Yani", "Jl. Rajawali", "Jl. Pepaya", "Jl. Durian"]),
    ("Rumbai", ["Jl. Yos Sudarso", "Jl. Sekolah", "Jl. Paus Rumbai", "Jl. Umban Sari"]),
    ("Tenayan Raya", ["Jl. Hangtuah Ujung", "Jl. Harapan Raya", "Jl. Kulim", "Jl. Bambu Kuning"]),
    ("Bukit Raya", ["Jl. Sudirman Ujung", "Jl. Parit Indah", "Jl. Labersa", "Jl. Tengku Bey"]),
    ("Sail", ["Jl. Hangtuah", "Jl. Thamrin", "Jl. Diponegoro", "Jl. Ronggowarsito"]),
    ("Senapelan", ["Jl. Riau", "Jl. Jend. Sudirman", "Jl. Ahmad Dahlan", "Jl. Teratai"]),
    ("Lima Puluh", ["Jl. Sultan Syarif Kasim", "Jl. Dr. Sutomo", "Jl. Sisingamangaraja", "Jl. Kuantan"]),
    ("Payung Sekaki", ["Jl. Tuanku Tambusai", "Jl. Darma Bakti", "Jl. Pemuda", "Jl. Fajar"]),
]

CANONICAL_TABLES = [
    "audit_logs",
    "business_settings",
    "businesses",
    "customers",
    "delivery_status_history",
    "delivery_tasks",
    "expenses",
    "idempotency_records",
    "order_handoffs",
    "order_items",
    "order_status_history",
    "orders",
    "payment_voids",
    "payments",
    "pickup_requests",
    "services",
    "tracking_tokens",
    "user_sessions",
    "users",
]


def assert_safe_demo_target(db_url: str) -> str:
    url = create_engine(db_url).url
    host = (url.host or "").lower()
    db_name = (url.database or "").lower()
    if host not in {"localhost", "127.0.0.1", "::1"}:
        raise RuntimeError(f"Blocked non-local database host: {host}")
    if not any(tag in db_name for tag in ("dev", "test", "demo")):
        raise RuntimeError(f"Blocked unsafe database name: {db_name}")
    if "prod" in db_name:
        raise RuntimeError(f"Blocked production database name: {db_name}")
    return db_name


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Seed realistic Pekanbaru demo data for E-Laundry 2.0.")
    parser.add_argument("--profile", choices=["small", "standard", "large"], default="standard")
    parser.add_argument("--seed", type=int, default=20261207)
    parser.add_argument("--reference-date", type=str, default=None, help="YYYY-MM-DD in Asia/Jakarta")
    parser.add_argument("--customers", type=int, default=None)
    parser.add_argument("--orders", type=int, default=None)
    parser.add_argument("--days", type=int, default=None)
    parser.add_argument("--database-url", type=str, default=None, help="Override target DB URL (dev/test only)")
    parser.add_argument("--dry-run", action="store_true", help="Simulate and print summary without DB writes")
    parser.add_argument("--seed-only", action="store_true", help="Fail if DB already contains business data")
    parser.add_argument("--reset-and-seed", action="store_true", help="Truncate canonical tables before seeding")
    parser.add_argument("--confirm-reset", action="store_true", help="Explicit confirmation required with --reset-and-seed")
    return parser.parse_args()


def _status_targets(total_orders: int) -> dict[str, int]:
    if total_orders == 1200:
        return {
            "COMPLETED": 1095,
            "CANCELLED": 40,
            "RECEIVED": 10,
            "QUEUED": 10,
            "WASHING": 12,
            "DRYING": 10,
            "IRONING": 8,
            "QC_PACKING": 5,
            "READY": 10,
        }
    active_weights = {
        "RECEIVED": 10,
        "QUEUED": 10,
        "WASHING": 12,
        "DRYING": 10,
        "IRONING": 8,
        "QC_PACKING": 5,
        "READY": 10,
    }
    active_total = max(7, round(total_orders * (65 / 1200)))
    cancelled = max(2, round(total_orders * (40 / 1200)))
    completed = total_orders - active_total - cancelled
    dist: dict[str, int] = {"COMPLETED": completed, "CANCELLED": cancelled}
    assigned = 0
    keys = list(active_weights.keys())
    for idx, k in enumerate(keys):
        if idx == len(keys) - 1:
            dist[k] = max(1, active_total - assigned)
        else:
            cnt = max(1, round(active_total * (active_weights[k] / 65)))
            dist[k] = cnt
            assigned += cnt
    return dist


def build_realistic_dataset(
    db: Session,
    rng: random.Random,
    ref_date: date,
    num_customers: int,
    num_orders: int,
    num_days: int,
    num_expenses: int,
    num_pickups: int,
) -> dict[str, Any]:
    # 1. Business Profile & Settings (M10.3 & M10.4)
    biz = Business(
        id=uuid.uuid4(),
        name="Rapi Laundry Pekanbaru",
        phone_e164="+628117500001",
        address="Jl. HR. Soebrantas No. 88, Simpang Baru, Panam, Kota Pekanbaru, Riau",
        timezone="Asia/Jakarta",
        is_active=True,
    )
    db.add(biz)
    db.flush()

    biz_settings = BusinessSettings(
        id=uuid.uuid4(),
        business_id=biz.id,
        pickup_enabled=True,
        delivery_enabled=True,
        default_delivery_fee=8000,
        default_completion_hours=48,
        weight_precision=1,
        weight_rounding_mode="HALF_UP",
        operating_hours={"open": "08:00", "close": "21:00", "timezone": "Asia/Jakarta"},
    )
    db.add(biz_settings)
    db.flush()

    # 2. Employees & Demo Accounts (M10.5)
    emp_specs = [
        ("Budi Setiawan", "owner", "OWNER", "Owner123!", "+628117500101", True),
        ("Rina Marlina", "kasir.rina", "CASHIER", "Kasir123!", "+628117500102", True),
        ("Dimas Pratama", "kasir.dimas", "CASHIER", "Kasir123!", "+628117500103", True),
        ("Siti Rahmawati", "staf.siti", "STAFF", "Staff123!", "+628117500104", True),
        ("Andi Saputra", "staf.andi", "STAFF", "Staff123!", "+628117500105", True),
        ("Dewi Lestari", "staf.dewi", "STAFF", "Staff123!", "+628117500106", True),
        ("Fajar Ramadhan", "staf.fajar", "STAFF", "Staff123!", "+628117500107", True),
        ("Rizky Maulana", "kurir.rizky", "COURIER", "Kurir123!", "+628117500108", True),
        ("Arif Hidayat", "kurir.arif", "COURIER", "Kurir123!", "+628117500109", True),
        ("Hendra Wijaya", "staf.hendra", "STAFF", "Staff123!", "+628117500199", False),
    ]
    users_by_role: dict[str, list[User]] = {"OWNER": [], "CASHIER": [], "STAFF": [], "COURIER": []}
    for full_name, username, role, raw_pw, phone, is_active in emp_specs:
        u = User(
            id=uuid.uuid4(),
            business_id=biz.id,
            username=username,
            full_name=full_name,
            password_hash=hash_password(raw_pw),
            role=role,
            phone_e164=phone,
            is_active=is_active,
        )
        db.add(u)
        if is_active:
            users_by_role[role].append(u)
    db.flush()

    owner_user = users_by_role["OWNER"][0]
    cashiers = users_by_role["CASHIER"]
    staff_users = users_by_role["STAFF"]
    couriers = users_by_role["COURIER"]
    biz_settings.updated_by = owner_user.id

    db.add(
        AuditLog(
            id=uuid.uuid4(),
            actor_user_id=owner_user.id,
            action="BUSINESS_SETTINGS_UPDATED",
            resource_type="business_settings",
            resource_id=biz_settings.id,
            after_data={"default_delivery_fee": 8000, "weight_precision": 1, "weight_rounding_mode": "HALF_UP"},
        )
    )

    # 3. Laundry Services Catalog (M10.6)
    svc_specs = [
        ("Cuci Kering Lipat Reguler", "PER_KG", "KG", 6000, 48, False, True),
        ("Cuci Setrika Reguler", "PER_KG", "KG", 8000, 48, True, True),
        ("Cuci Setrika Express", "PER_KG", "KG", 12000, 24, True, True),
        ("Cuci Setrika Same Day", "PER_KG", "KG", 18000, 8, True, True),
        ("Setrika Saja", "PER_KG", "KG", 5000, 24, True, True),
        ("Bed Cover Single", "PER_ITEM", "PCS", 25000, 48, False, True),
        ("Bed Cover Double", "PER_ITEM", "PCS", 35000, 48, False, True),
        ("Selimut Tebal", "PER_ITEM", "PCS", 30000, 48, False, True),
        ("Sprei", "PER_ITEM", "PCS", 15000, 48, True, True),
        ("Jaket", "PER_ITEM", "PCS", 20000, 48, False, True),
        ("Jas", "PER_ITEM", "PCS", 35000, 72, True, True),
        ("Sepatu Sneakers (Pasang)", "PER_ITEM", "PCS", 40000, 72, False, True),
        ("Boneka Kecil", "PER_ITEM", "PCS", 20000, 48, False, True),
        ("Boneka Besar", "PER_ITEM", "PCS", 45000, 72, False, True),
        ("Gorden", "PER_KG", "KG", 15000, 72, True, True),
        ("Cuci Karpet Standar (Arsip)", "PER_KG", "KG", 20000, 96, False, False),
    ]
    services: list[Service] = []
    for name, ptype, unit, price, hours, ironing, active in svc_specs:
        s = Service(
            id=uuid.uuid4(),
            business_id=biz.id,
            name=name,
            pricing_type=ptype,
            unit=unit,
            unit_price=price,
            estimated_hours=hours,
            requires_ironing=ironing,
            is_active=active,
        )
        db.add(s)
        if active:
            services.append(s)
    db.flush()

    kiloan_services = [s for s in services if s.pricing_type == "PER_KG"]
    satuan_services = [s for s in services if s.pricing_type == "PER_ITEM"]

    # 4. Realistic Pekanbaru Customers (M10.7)
    customers: list[Customer] = []
    used_names: set[str] = set()
    shared_phones: list[str] = ["+6281275900101", "+6281275900102", "+6281275900103", "+6281275900104", "+6281275900105"]
    persona_notes = [
        "Mahasiswa kos kawasan Panam",
        "Pelanggan langganan mingguan keluarga",
        "Pekerja kantoran, biasa antar-jemput sore",
        "Suka pewangi sakura lembut",
        "Pisahkan pakaian putih dan berwarna",
        "Sering ambil layanan express",
        None,
    ]
    for i in range(num_customers):
        for _ in range(20):
            fn = rng.choice(FIRST_NAMES)
            ln = rng.choice(LAST_NAMES)
            candidate = f"{fn} {ln}" if fn != ln else f"{fn} {rng.choice(LAST_NAMES)}"
            if candidate not in used_names:
                used_names.add(candidate)
                break
        else:
            candidate = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)} {rng.choice(['Jr', 'Alamsyah', 'Syahputra'])}"

        area, streets = rng.choice(PEKANBARU_AREAS)
        street = rng.choice(streets)
        house_no = rng.randint(1, 185)
        if i % 4 == 0:
            addr = f"{street} Kos Pondok {rng.choice(['Melati', 'Bintang', 'Cendana', 'Mawar'])} Kamar {rng.randint(1, 24)}, {area}, Pekanbaru"
        else:
            addr = f"{street} Blok {rng.choice(['A', 'B', 'C', 'D'])} No. {house_no}, {area}, Pekanbaru"

        if i < 10:
            phone = shared_phones[i // 2]  # 5 family pairs sharing phones
        else:
            phone = f"+6281275{100000 + i:06d}"

        is_active = i < int(num_customers * 0.94)
        c = Customer(
            id=uuid.uuid4(),
            business_id=biz.id,
            full_name=candidate,
            phone_e164=phone,
            address=addr,
            notes=rng.choice(persona_notes),
            is_active=is_active,
        )
        db.add(c)
        customers.append(c)
    db.flush()

    active_customers = [c for c in customers if c.is_active]
    # Non-uniform weights so VIP/regular customers repeat more often
    cust_weights = [4.0 if idx < 25 else (2.0 if idx < 70 else 1.0) for idx in range(len(active_customers))]

    # 5. Orders & Payments over History (M10.8 & M10.9)
    status_dist = _status_targets(num_orders)
    order_statuses_pool: list[str] = []
    for st, cnt in status_dist.items():
        order_statuses_pool.extend([st] * cnt)
    rng.shuffle(order_statuses_pool)

    # Ensure today (ref_date) has active + completed + overdue presence
    today_statuses = ["RECEIVED", "QUEUED", "WASHING", "DRYING", "IRONING", "QC_PACKING", "READY", "COMPLETED", "COMPLETED", "COMPLETED", "COMPLETED", "COMPLETED", "COMPLETED", "COMPLETED", "COMPLETED"]
    for idx_t, st in enumerate(today_statuses):
        if st in order_statuses_pool:
            order_statuses_pool.remove(st)
            order_statuses_pool.insert(idx_t, st)

    daily_seq: dict[date, int] = {}
    orders_created: list[Order] = []
    payments_created: list[Payment] = []
    voids_count = 0
    handoffs_count = 0
    order_items_count = 0
    status_hist_count = 0
    overdue_assigned = 0

    for idx, target_status in enumerate(order_statuses_pool):
        cust = rng.choices(active_customers, weights=cust_weights, k=1)[0]
        cashier = rng.choice(cashiers)
        staff = rng.choice(staff_users)

        is_today = idx < min(len(today_statuses), num_orders)
        if is_today:
            order_day = ref_date
        elif target_status not in ("COMPLETED", "CANCELLED"):
            # Active orders within last 1..5 days; make 5 of them overdue!
            if overdue_assigned < 5 and target_status in ("WASHING", "DRYING", "IRONING", "QC_PACKING", "QUEUED"):
                order_day = ref_date - timedelta(days=rng.randint(4, 6))
                overdue_assigned += 1
            else:
                order_day = ref_date - timedelta(days=rng.randint(0, 2))
        else:
            # Historical orders distributed across 1..num_days with weekend uptick
            offset = rng.randint(1, max(1, num_days - 1))
            order_day = ref_date - timedelta(days=offset)

        daily_seq[order_day] = daily_seq.get(order_day, 0) + 1
        order_number = f"ORD-{order_day.strftime('%Y%m%d')}-{daily_seq[order_day]:04d}"

        hour = rng.randint(8, 20)
        minute = rng.randint(0, 59)
        created_wib = datetime.combine(order_day, time(hour, minute), tzinfo=WIB)
        created_utc = created_wib.astimezone(UTC)

        # Pick 1-2 services (ensure ironing service when target_status is IRONING)
        if target_status == "IRONING":
            ironing_pool = [s for s in services if s.requires_ironing]
            chosen_services = [rng.choice(ironing_pool)]
        else:
            chosen_services = [rng.choice(kiloan_services if rng.random() < 0.78 else satuan_services)]
        if rng.random() < 0.25:
            extra_s = rng.choice(satuan_services)
            if extra_s.id != chosen_services[0].id:
                chosen_services.append(extra_s)

        pricing_inputs: list[tuple[str, Decimal, int]] = []
        for s in chosen_services:
            if s.pricing_type == "PER_KG":
                raw_w = round(rng.uniform(1.5, 11.5), 1)
                qty = Decimal(str(raw_w))
            else:
                qty = Decimal(str(rng.randint(1, 3)))
            pricing_inputs.append((s.pricing_type, qty, s.unit_price))

        intake_method = "COURIER_PICKUP" if rng.random() < 0.18 else "DROP_OFF"
        return_method = "HOME_DELIVERY" if rng.random() < 0.22 else "SELF_PICKUP"
        extra_charge = 5000 if rng.random() < 0.1 else 0
        delivery_fee = 8000 if return_method == "HOME_DELIVERY" else 0

        price_res = PricingEngine.calculate_order(
            items=pricing_inputs,
            extra_charge_amount=extra_charge,
            delivery_fee_amount=delivery_fee,
            weight_precision=1,
            rounding_mode="HALF_UP",
        )
        max_hours = max(s.estimated_hours or 48 for s in chosen_services)
        est_completion_utc = created_utc + timedelta(hours=max_hours)

        any_ironing = any(s.requires_ironing for s in chosen_services)
        chain = ["RECEIVED", "QUEUED", "WASHING", "DRYING"]
        if any_ironing:
            chain.append("IRONING")
        chain.extend(["QC_PACKING", "READY", "COMPLETED"])

        order_id = uuid.uuid4()
        completed_at_utc = None
        cancelled_at_utc = None
        cancellation_reason = None

        if target_status == "COMPLETED":
            completed_wib = min(
                datetime.combine(ref_date, time(20, 45), tzinfo=WIB),
                created_wib + timedelta(hours=rng.randint(12, max(14, max_hours))),
            )
            if completed_wib <= created_wib:
                completed_wib = created_wib + timedelta(hours=4)
            completed_at_utc = completed_wib.astimezone(UTC)
        elif target_status == "CANCELLED":
            cancelled_at_utc = (created_wib + timedelta(hours=1)).astimezone(UTC)
            cancellation_reason = rng.choice([
                "Pelanggan membatalkan sebelum pencucian",
                "Salah input layanan oleh kasir",
                "Pakaian mengandung noda khusus yang tidak bisa diproses",
            ])

        order = Order(
            id=order_id,
            business_id=biz.id,
            order_number=order_number,
            customer_id=cust.id,
            created_by=cashier.id,
            operational_status=target_status,
            intake_method=intake_method,
            return_method=return_method,
            subtotal_amount=price_res.subtotal_amount,
            extra_charge_amount=price_res.extra_charge_amount,
            delivery_fee_amount=price_res.delivery_fee_amount,
            total_amount=price_res.total_amount,
            estimated_completion_at=est_completion_utc,
            customer_notes="Pisahkan warna terang" if idx % 7 == 0 else None,
            version=1,
            completed_at=completed_at_utc,
            cancelled_at=cancelled_at_utc,
            cancellation_reason=cancellation_reason,
            created_at=created_utc,
            updated_at=completed_at_utc or cancelled_at_utc or created_utc,
        )
        db.add(order)
        orders_created.append(order)

        for s, line in zip(chosen_services, price_res.line_results, strict=True):
            db.add(
                OrderItem(
                    id=uuid.uuid4(),
                    order_id=order_id,
                    service_id=s.id,
                    service_name_snapshot=s.name,
                    pricing_type_snapshot=s.pricing_type,
                    unit_snapshot=s.unit,
                    quantity=line.billable_quantity,
                    unit_price_snapshot=line.unit_price,
                    line_total_amount=line.line_total,
                    requires_ironing_snapshot=s.requires_ironing,
                    created_at=created_utc,
                )
            )
            order_items_count += 1

        # Status history progression
        if target_status == "CANCELLED":
            hist_steps = ["RECEIVED", "CANCELLED"]
        else:
            end_pos = chain.index(target_status)
            hist_steps = chain[: end_pos + 1]

        prev_st = None
        for step_i, st in enumerate(hist_steps):
            step_ts = created_utc + timedelta(hours=step_i * 3)
            if st == "COMPLETED" and completed_at_utc:
                step_ts = completed_at_utc
            elif st == "CANCELLED" and cancelled_at_utc:
                step_ts = cancelled_at_utc
            db.add(
                OrderStatusHistory(
                    id=uuid.uuid4(),
                    order_id=order_id,
                    from_status=prev_st,
                    to_status=st,
                    changed_by=cashier.id if st in ("RECEIVED", "COMPLETED", "CANCELLED") else staff.id,
                    reason=cancellation_reason if st == "CANCELLED" else f"Proses {st}",
                    created_at=step_ts,
                )
            )
            status_hist_count += 1
            prev_st = st

        # Handoff for COMPLETED orders
        if target_status == "COMPLETED" and completed_at_utc:
            db.add(
                OrderHandoff(
                    id=uuid.uuid4(),
                    order_id=order_id,
                    handoff_method="HOME_DELIVERY" if return_method == "HOME_DELIVERY" else "CUSTOMER_PICKUP",
                    received_by_name=cust.full_name,
                    confirmed_by_user_id=cashier.id,
                    confirmed_at=completed_at_utc,
                    notes="Serah terima terverifikasi",
                    created_at=completed_at_utc,
                )
            )
            handoffs_count += 1

        # Payments matching financial invariants
        total = price_res.total_amount
        methods = ["CASH", "BANK_TRANSFER", "QRIS_MANUAL"]
        if target_status == "COMPLETED":
            pay_ts = completed_at_utc or created_utc
            if idx % 5 == 0 and total >= 20000:
                dp = (total // 2 // 1000) * 1000
                rem = total - dp
                p1 = Payment(
                    id=uuid.uuid4(), order_id=order_id, amount=dp, method=rng.choice(methods),
                    verification_status="VERIFIED", payment_time=created_utc + timedelta(minutes=5),
                    verified_by=cashier.id, verified_at=created_utc + timedelta(minutes=5),
                    reference_note="DP saat terima cucian", created_at=created_utc + timedelta(minutes=5),
                )
                p2 = Payment(
                    id=uuid.uuid4(), order_id=order_id, amount=rem, method=rng.choice(methods),
                    verification_status="VERIFIED", payment_time=pay_ts,
                    verified_by=cashier.id, verified_at=pay_ts,
                    reference_note="Pelunasan saat ambil", created_at=pay_ts,
                )
                db.add_all([p1, p2])
                payments_created.extend([p1, p2])
            else:
                p = Payment(
                    id=uuid.uuid4(), order_id=order_id, amount=total, method=rng.choice(methods),
                    verification_status="VERIFIED", payment_time=pay_ts,
                    verified_by=cashier.id, verified_at=pay_ts,
                    reference_note="Lunas", created_at=pay_ts,
                )
                db.add(p)
                payments_created.append(p)
        elif target_status != "CANCELLED":
            # Active order: 40% DP, 20% full paid, 40% unpaid (piutang!)
            roll = rng.random()
            if roll < 0.40 and total >= 10000:
                dp = max(5000, (total // 2 // 1000) * 1000)
                p = Payment(
                    id=uuid.uuid4(), order_id=order_id, amount=dp, method=rng.choice(methods),
                    verification_status="VERIFIED", payment_time=created_utc + timedelta(minutes=10),
                    verified_by=cashier.id, verified_at=created_utc + timedelta(minutes=10),
                    reference_note="DP pesanan aktif", created_at=created_utc + timedelta(minutes=10),
                )
                db.add(p)
                payments_created.append(p)
            elif roll < 0.60:
                p = Payment(
                    id=uuid.uuid4(), order_id=order_id, amount=total, method=rng.choice(methods),
                    verification_status="VERIFIED", payment_time=created_utc + timedelta(minutes=5),
                    verified_by=cashier.id, verified_at=created_utc + timedelta(minutes=5),
                    reference_note="Lunas di muka", created_at=created_utc + timedelta(minutes=5),
                )
                db.add(p)
                payments_created.append(p)

        # Add tracking tokens for active & latest 40 orders (zero plaintext stored!)
        if target_status not in ("COMPLETED", "CANCELLED") or idx < 40:
            tok_id = uuid.uuid4()
            raw_tok = TrackingService._derive_token_for_id(tok_id)
            tok_hash = hashlib.sha256(raw_tok.encode("utf-8")).hexdigest()
            db.add(
                TrackingToken(
                    id=tok_id,
                    order_id=order_id,
                    pickup_request_id=None,
                    token_hash=tok_hash,
                    expires_at=created_utc + timedelta(days=90),
                    created_by=cashier.id,
                    created_at=created_utc,
                )
            )

    db.flush()

    # Add 5 realistic PaymentVoid records on historical active/paid orders (not COMPLETED so COMPLETED stays 100% paid)
    for ord_obj in [o for o in orders_created if o.operational_status in ("WASHING", "READY")][:3]:
        pv_pay = Payment(
            id=uuid.uuid4(), order_id=ord_obj.id, amount=10000, method="BANK_TRANSFER",
            verification_status="VERIFIED", payment_time=ord_obj.created_at + timedelta(minutes=2),
            verified_by=cashiers[0].id, verified_at=ord_obj.created_at + timedelta(minutes=2),
            reference_note="Salah transfer nominal", created_at=ord_obj.created_at + timedelta(minutes=2),
        )
        db.add(pv_pay)
        db.flush()
        db.add(
            PaymentVoid(
                id=uuid.uuid4(),
                payment_id=pv_pay.id,
                reason="Salah input nominal transfer, diganti pembayaran kasir",
                voided_by=owner_user.id,
                voided_at=ord_obj.created_at + timedelta(minutes=15),
            )
        )
        payments_created.append(pv_pay)
        voids_count += 1

    # 6. Realistic Operational Expenses (M10.10)
    expense_templates = [
        ("DETERGENT", (120000, 320000), "Pembelian deterjen cair matic 20L"),
        ("FRAGRANCE", (75000, 195000), "Pewangi pakaian sakura & lavender"),
        ("PACKAGING", (45000, 140000), "Plastik packing kiloan & gantungan baju"),
        ("ELECTRICITY", (650000, 1650000), "Tagihan token listrik PLN outlet Panam"),
        ("WATER", (180000, 520000), "Tagihan air PDAM & perawatan filter"),
        ("TRANSPORT", (35000, 95000), "BBM motor operasional kurir Pekanbaru"),
        ("EQUIPMENT_MAINTENANCE", (150000, 850000), "Servis berkala mesin cuci & pengering"),
        ("OTHER", (1500000, 3000000), "Pembayaran gaji bulanan & operasional outlet"),
    ]
    for e_idx in range(num_expenses):
        cat, (lo, hi), desc = rng.choice(expense_templates)
        exp_date = ref_date if e_idx < 2 else (ref_date - timedelta(days=rng.randint(1, max(1, num_days - 1))))
        amt = (rng.randint(lo, hi) // 5000) * 5000
        db.add(
            Expense(
                id=uuid.uuid4(),
                business_id=biz.id,
                category=cat,
                amount=amt,
                expense_date=exp_date,
                description=desc,
                created_by=owner_user.id,
                created_at=datetime.combine(exp_date, time(14, 0), tzinfo=WIB).astimezone(UTC),
            )
        )

    # 7. Pickup Requests & Delivery Tasks (M10.11)
    pickup_seq: dict[date, int] = {}
    delivery_tasks_count = 0
    delivery_hist_count = 0
    pickup_statuses = (
        ["REQUESTED"] * 8
        + ["CONFIRMED"] * 5
        + ["ASSIGNED"] * 8
        + ["AT_LAUNDRY"] * 6
        + ["REJECTED"] * 8
        + ["CONVERTED"] * max(1, num_pickups - 35)
    )
    rng.shuffle(pickup_statuses)
    converted_orders_iter = iter([o for o in orders_created if o.intake_method == "COURIER_PICKUP"])

    for p_idx, p_status in enumerate(pickup_statuses[:num_pickups]):
        cust = rng.choice(active_customers)
        courier = rng.choice(couriers)
        p_day = ref_date if p_idx < 6 else (ref_date - timedelta(days=rng.randint(1, max(1, min(num_days - 1, 90)))))
        pickup_seq[p_day] = pickup_seq.get(p_day, 0) + 1
        req_num = f"PCK-{p_day.strftime('%Y%m%d')}-{pickup_seq[p_day]:04d}"
        p_created = datetime.combine(p_day, time(rng.randint(8, 18), 0), tzinfo=WIB).astimezone(UTC)

        pickup = PickupRequest(
            id=uuid.uuid4(),
            business_id=biz.id,
            customer_id=cust.id,
            request_number=req_num,
            requester_name=cust.full_name,
            phone_e164=cust.phone_e164,
            pickup_address=cust.address or "Kawasan Panam, Pekanbaru",
            requested_date=p_day,
            requested_time_start=time(9, 0),
            requested_time_end=time(12, 0),
            confirmed_start_at=p_created + timedelta(hours=1) if p_status != "REQUESTED" else None,
            confirmed_end_at=p_created + timedelta(hours=3) if p_status != "REQUESTED" else None,
            status=p_status,
            notes="Jemput di depan pagar rumah" if p_idx % 3 == 0 else None,
            rejection_reason="Lokasi di luar area layanan kurir saat ini" if p_status == "REJECTED" else None,
            created_at=p_created,
            updated_at=p_created,
        )
        db.add(pickup)
        db.flush()

        # Tracking token for active pickups
        if p_status in ("REQUESTED", "CONFIRMED", "ASSIGNED", "AT_LAUNDRY"):
            ptok_id = uuid.uuid4()
            raw_ptok = TrackingService._derive_token_for_id(ptok_id)
            db.add(
                TrackingToken(
                    id=ptok_id,
                    order_id=None,
                    pickup_request_id=pickup.id,
                    token_hash=hashlib.sha256(raw_ptok.encode("utf-8")).hexdigest(),
                    expires_at=p_created + timedelta(days=90),
                    created_at=p_created,
                )
            )

        if p_status == "CONVERTED":
            linked_ord = next(converted_orders_iter, None)
            if linked_ord is not None:
                linked_ord.pickup_request_id = pickup.id

        if p_status in ("ASSIGNED", "AT_LAUNDRY", "CONVERTED"):
            t_status = "ASSIGNED" if p_status == "ASSIGNED" else "COMPLETED"
            task = DeliveryTask(
                id=uuid.uuid4(),
                business_id=biz.id,
                task_type="PICKUP",
                pickup_request_id=pickup.id,
                courier_user_id=courier.id,
                scheduled_start_at=p_created + timedelta(hours=1),
                scheduled_end_at=p_created + timedelta(hours=3),
                status=t_status,
                recipient_name=cust.full_name,
                destination_address=cust.address or "Panam, Pekanbaru",
                destination_phone=cust.phone_e164,
                completed_at=p_created + timedelta(hours=2) if t_status == "COMPLETED" else None,
                created_by=cashiers[0].id,
                created_at=p_created,
                updated_at=p_created,
            )
            db.add(task)
            db.flush()
            delivery_tasks_count += 1
            db.add(
                DeliveryStatusHistory(
                    id=uuid.uuid4(),
                    delivery_task_id=task.id,
                    from_status=None,
                    to_status=t_status,
                    changed_by=courier.id if t_status == "COMPLETED" else cashiers[0].id,
                    reason="Penjemputan selesai" if t_status == "COMPLETED" else "Kurir ditugaskan",
                    created_at=p_created,
                )
            )
            delivery_hist_count += 1

    # Add DELIVERY tasks for HOME_DELIVERY orders (including 2 FAILED + 3 active ASSIGNED/EN_ROUTE)
    home_deliv_orders = [o for o in orders_created if o.return_method == "HOME_DELIVERY"][:25]
    for d_idx, d_ord in enumerate(home_deliv_orders):
        courier = rng.choice(couriers)
        if d_ord.operational_status == "COMPLETED":
            dt_status = "COMPLETED"
        elif d_idx < 2:
            dt_status = "FAILED"
        else:
            dt_status = "ASSIGNED"
        dt = DeliveryTask(
            id=uuid.uuid4(),
            business_id=biz.id,
            task_type="DELIVERY",
            order_id=d_ord.id,
            courier_user_id=courier.id,
            status=dt_status,
            recipient_name=customers[0].full_name,
            destination_address="Kawasan Marpoyan Damai, Pekanbaru",
            destination_phone="+6281275100001",
            failure_reason="Rumah kosong, akan dijadwalkan ulang besok" if dt_status == "FAILED" else None,
            completed_at=d_ord.completed_at if dt_status == "COMPLETED" else None,
            created_by=cashiers[0].id,
            created_at=d_ord.created_at + timedelta(hours=12),
            updated_at=d_ord.updated_at,
        )
        db.add(dt)
        db.flush()
        delivery_tasks_count += 1
        db.add(
            DeliveryStatusHistory(
                id=uuid.uuid4(),
                delivery_task_id=dt.id,
                from_status=None,
                to_status=dt_status,
                changed_by=courier.id,
                reason=dt.failure_reason or f"Status pengantaran {dt_status}",
                created_at=dt.created_at,
            )
        )
        delivery_hist_count += 1

    db.flush()

    return {
        "business_id": str(biz.id),
        "users": len(emp_specs),
        "customers": len(customers),
        "services": len(svc_specs),
        "orders": len(orders_created),
        "order_items": order_items_count,
        "order_status_history": status_hist_count,
        "order_handoffs": handoffs_count,
        "payments": len(payments_created),
        "payment_voids": voids_count,
        "expenses": num_expenses,
        "pickup_requests": min(num_pickups, len(pickup_statuses)),
        "delivery_tasks": delivery_tasks_count,
        "delivery_status_history": delivery_hist_count,
    }


def validate_seeded_data(db: Session, business_id: uuid.UUID | None = None) -> dict[str, Any]:
    """Independently verify financial and relational invariants on the seeded DB."""
    order_q = db.query(Order)
    exp_q = db.query(func.coalesce(func.sum(Expense.amount), 0))
    if business_id is not None:
        order_q = order_q.filter(Order.business_id == business_id)
        exp_q = exp_q.filter(Expense.business_id == business_id)
    orders = order_q.all()
    total_order_value = 0
    total_verified_paid = 0
    total_outstanding = 0
    violations: list[str] = []

    for o in orders:
        pays = db.query(Payment).filter(Payment.order_id == o.id).all()
        bal = calculate_payment_balance(o.total_amount, pays)
        if bal.remaining_amount < 0:
            violations.append(f"Negative remaining balance on {o.order_number}")
        if o.operational_status == "COMPLETED":
            if bal.remaining_amount != 0 or bal.payment_status != "PAID":
                violations.append(f"COMPLETED order unpaid: {o.order_number}")
            if not o.completed_at:
                violations.append(f"COMPLETED order missing completed_at: {o.order_number}")
            if db.query(OrderHandoff).filter(OrderHandoff.order_id == o.id).count() == 0:
                violations.append(f"COMPLETED order missing handoff: {o.order_number}")
        if o.operational_status != "CANCELLED":
            total_order_value += o.total_amount
            total_verified_paid += bal.total_paid
            total_outstanding += bal.remaining_amount

    total_expenses = exp_q.scalar() or 0
    if violations:
        raise RuntimeError(f"Seed integrity violations: {violations[:5]}")

    return {
        "total_orders": len(orders),
        "total_order_value": int(total_order_value),
        "total_verified_paid": int(total_verified_paid),
        "total_outstanding": int(total_outstanding),
        "total_expenses": int(total_expenses),
        "net_cash_flow": int(total_verified_paid - total_expenses),
    }


def main() -> int:
    args = parse_args()
    prof = PROFILES[args.profile]
    num_customers = args.customers or prof["customers"]
    num_orders = args.orders or prof["orders"]
    num_days = args.days or prof["days"]
    num_expenses = prof["expenses"]
    num_pickups = prof["pickups"]

    ref_date = (
        date.fromisoformat(args.reference_date)
        if args.reference_date
        else datetime.now(WIB).date()
    )

    target_url = args.database_url or settings.DATABASE_URL
    db_name = assert_safe_demo_target(target_url)

    print(f"[SEEDER] Profile={args.profile} | Seed={args.seed} | RefDate={ref_date} | TargetDB={db_name}")
    print(f"[SEEDER] Targets: customers={num_customers}, orders={num_orders}, days={num_days}")

    if args.dry_run:
        dist = _status_targets(num_orders)
        print(f"[DRY-RUN] Planned status distribution: {dist}")
        print("[DRY-RUN] Zero database writes performed.")
        return 0

    if not args.seed_only and not args.reset_and_seed:
        print("[ERROR] Specify either --dry-run, --seed-only, or --reset-and-seed --confirm-reset.")
        return 2

    if args.reset_and_seed and not args.confirm_reset:
        print("[ERROR] --reset-and-seed requires explicit --confirm-reset flag.")
        return 2

    engine = create_engine(target_url)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    with SessionLocal() as db:
        if args.seed_only and db.query(Business).count() > 0:
            print("[ERROR] Database already contains business data. Use --reset-and-seed --confirm-reset to replace.")
            return 2

        if args.reset_and_seed:
            table_list = ", ".join(CANONICAL_TABLES)
            db.execute(text(f"TRUNCATE TABLE {table_list} RESTART IDENTITY CASCADE"))
            db.flush()

        rng = random.Random(args.seed)
        summary = build_realistic_dataset(
            db=db,
            rng=rng,
            ref_date=ref_date,
            num_customers=num_customers,
            num_orders=num_orders,
            num_days=num_days,
            num_expenses=num_expenses,
            num_pickups=num_pickups,
        )
        db.commit()
        integrity = validate_seeded_data(db)

    print("[SUCCESS] Realistic demo data seeded & validated:")
    for k, v in summary.items():
        print(f"  {k}: {v}")
    print("[FINANCIAL RECONCILIATION]")
    for k, v in integrity.items():
        print(f"  {k}: {v}")
    engine.dispose()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
