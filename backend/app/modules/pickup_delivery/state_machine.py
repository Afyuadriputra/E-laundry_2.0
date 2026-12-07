"""Domain state machine for Pickup & Delivery courier tasks."""

from __future__ import annotations

from app.core.exceptions import BusinessInvariantException
from app.modules.pickup_delivery.models import DeliveryTaskStatus

TERMINAL_TASK_STATUSES: frozenset[str] = frozenset({
    DeliveryTaskStatus.COMPLETED.value,
    DeliveryTaskStatus.CANCELLED.value,
})

ALLOWED_TASK_TRANSITIONS: dict[str, frozenset[str]] = {
    DeliveryTaskStatus.PENDING.value: frozenset({
        DeliveryTaskStatus.ASSIGNED.value,
        DeliveryTaskStatus.CANCELLED.value,
    }),
    DeliveryTaskStatus.ASSIGNED.value: frozenset({
        DeliveryTaskStatus.EN_ROUTE.value,
        DeliveryTaskStatus.ARRIVED.value,
        DeliveryTaskStatus.COMPLETED.value,
        DeliveryTaskStatus.FAILED.value,
        DeliveryTaskStatus.CANCELLED.value,
    }),
    DeliveryTaskStatus.EN_ROUTE.value: frozenset({
        DeliveryTaskStatus.ARRIVED.value,
        DeliveryTaskStatus.COMPLETED.value,
        DeliveryTaskStatus.FAILED.value,
        DeliveryTaskStatus.CANCELLED.value,
    }),
    DeliveryTaskStatus.ARRIVED.value: frozenset({
        DeliveryTaskStatus.COMPLETED.value,
        DeliveryTaskStatus.FAILED.value,
        DeliveryTaskStatus.CANCELLED.value,
    }),
    DeliveryTaskStatus.FAILED.value: frozenset({
        DeliveryTaskStatus.ASSIGNED.value,
        DeliveryTaskStatus.CANCELLED.value,
    }),
    DeliveryTaskStatus.COMPLETED.value: frozenset(),
    DeliveryTaskStatus.CANCELLED.value: frozenset(),
}


class DeliveryTaskStateMachine:
    @staticmethod
    def is_terminal(status: str) -> bool:
        return status in TERMINAL_TASK_STATUSES

    @classmethod
    def can_transition(cls, from_status: str, to_status: str) -> bool:
        if cls.is_terminal(from_status):
            return False
        return to_status in ALLOWED_TASK_TRANSITIONS.get(from_status, frozenset())

    @classmethod
    def validate_transition(
        cls,
        from_status: str,
        to_status: str,
        *,
        failure_reason: str | None = None,
    ) -> None:
        if cls.is_terminal(from_status):
            raise BusinessInvariantException(
                f"Tugas yang sudah '{from_status}' tidak dapat diubah lagi."
            )

        if not cls.can_transition(from_status, to_status):
            raise BusinessInvariantException(
                f"Transisi status tugas kurir dari '{from_status}' ke '{to_status}' tidak diizinkan."
            )

        if to_status == DeliveryTaskStatus.FAILED.value and (
            not failure_reason or not failure_reason.strip()
        ):
            raise BusinessInvariantException("Status GAGAL memerlukan alasan kegagalan.")
