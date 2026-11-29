
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from collections import deque
from integrations.request_context import request_id_var

logger = logging.getLogger(__name__)

AUDIT_DIRECTORY = Path("audit_logs")
AUDIT_FILE = AUDIT_DIRECTORY / "audit.jsonl"

_audit_lock = Lock()


def record_audit_event(
    event_type: str,
    details: dict | None = None,
) -> None:
    """
    Append one structured audit event to the JSONL audit file.
    """

    event = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "request_id": request_id_var.get(),
        "event_type": event_type,
        "service": "commerceops-ai",
        "details": details or {},
    }

    try:
        AUDIT_DIRECTORY.mkdir(parents=True, exist_ok=True)

        with _audit_lock:
            with AUDIT_FILE.open("a", encoding="utf-8") as file:
                file.write(json.dumps(event, default=str) + "\n")

    except OSError:
        logger.exception(
            "Failed to write audit event: %s",
            event_type,
        )
        raise
def read_recent_audit_events(limit: int = 20) -> list[dict]:
    """Read the most recent valid audit events, newest first."""

    recent_events = deque(maxlen=limit)

    try:
        with _audit_lock:
            with AUDIT_FILE.open("r", encoding="utf-8") as file:
                for line in file:
                    try:
                        event = json.loads(line)

                        if isinstance(event, dict):
                            recent_events.append(event)
                        else:
                            logger.warning(
                                "Skipping invalid audit log entry."
                            )

                    except json.JSONDecodeError:
                        logger.warning(
                            "Skipping malformed audit log entry."
                        )

    except FileNotFoundError:
        return []

    return list(reversed(recent_events))

def read_investigation_notes(sku: str) -> list[dict]:
    """Return investigation notes for a specific SKU, newest first."""

    notes = []

    try:
        with _audit_lock:
            with AUDIT_FILE.open("r", encoding="utf-8") as file:
                for line in file:
                    try:
                        event = json.loads(line)

                        if (
                            isinstance(event, dict)
                            and event.get("event_type")
                            == "inventory_investigation_note_added"
                        ):
                            details = event.get("details", {})

                            if (
                                isinstance(details, dict)
                                and details.get("sku") == sku
                            ):
                                notes.append({
                                    "timestamp": event.get("timestamp"),
                                    "request_id": event.get("request_id"),
                                    "sku": details.get("sku"),
                                    "product_name": details.get("product_name"),
                                    "note": details.get("note"),
                                    "created_by": details.get("created_by"),
                                })

                    except json.JSONDecodeError:
                        logger.warning(
                            "Skipping malformed audit log entry."
                        )

    except FileNotFoundError:
        return []

    return list(reversed(notes))


def read_inventory_execution_history() -> list[dict]:
    """Reconstruct inventory execution history from audit events."""

    history = {}

    relevant_events = {
        "inventory_execution_started",
        "inventory_pre_execution_check_passed",
        "inventory_execution_completed",
        "inventory_execution_reconciled",
        "inventory_execution_failed",
        "inventory_recovery_started",
        "inventory_recovery_precheck_passed",
        "inventory_recovery_completed",
        "inventory_recovery_failed",
    }

    try:
        with _audit_lock:
            with AUDIT_FILE.open("r", encoding="utf-8") as file:
                for line in file:
                    try:
                        event = json.loads(line)

                    except json.JSONDecodeError:
                        logger.warning(
                            "Skipping malformed audit log entry."
                        )
                        continue

                    if not isinstance(event, dict):
                        continue

                    event_type = event.get("event_type")

                    if event_type not in relevant_events:
                        continue

                    details = event.get("details", {})

                    if not isinstance(details, dict):
                        continue

                    approval_id = details.get("approval_id")

                    if not isinstance(approval_id, str):
                        continue

                    if approval_id not in history:
                        history[approval_id] = {
                            "approval_id": approval_id,
                            "sku": None,
                            "target_quantity": None,
                            "status": "in_progress",
                            "verification_passed": False,
                            "created_at": None,
                            "completed_at": None,
                            "updated_services": [],
                            "observed_quantities": None,
                            "recovery_attempts": 0,
                            "failure_message": None,
                            "events": [],
                        }

                    execution = history[approval_id]

                    execution["events"].append(event)

                    if event_type == "inventory_execution_started":
                        execution["sku"] = details.get("sku")
                        execution["target_quantity"] = details.get(
                            "target_quantity"
                        )
                        execution["created_at"] = event.get("timestamp")

                    elif event_type == "inventory_execution_completed":
                        execution["status"] = "completed"
                        execution["verification_passed"] = True
                        execution["completed_at"] = event.get("timestamp")
                        execution["observed_quantities"] = {
                            "online_store": details.get(
                                "verified_online_quantity"
                            ),
                            "erp": details.get("verified_erp_quantity"),
                        }
                        execution["updated_services"] = [
                            "online_store",
                            "erp",
                        ]

                    elif event_type == "inventory_execution_reconciled":
                        execution["status"] = "reconciled"
                        execution["verification_passed"] = True
                        execution["completed_at"] = event.get("timestamp")
                        execution["observed_quantities"] = details.get(
                            "observed_quantities"
                        )
                        execution["updated_services"] = details.get(
                            "updated_services", []
                        )

                    elif event_type == "inventory_execution_failed":
                        execution["status"] = details.get(
                            "status", "failed"
                        )
                        execution["verification_passed"] = details.get(
                            "verification_passed", False
                        )
                        execution["updated_services"] = details.get(
                            "updated_services", []
                        )
                        execution["observed_quantities"] = details.get(
                            "observed_quantities"
                        )
                        execution["failure_message"] = details.get(
                            "failure_message"
                        )

                    elif event_type in (
                        "inventory_recovery_started",
                        "inventory_recovery_completed",
                        "inventory_recovery_failed",
                    ):
                        execution["recovery_attempts"] = max(
                            execution["recovery_attempts"],
                            details.get("attempt_number", 0),
                        )

                        if event_type == "inventory_recovery_completed":
                            execution["status"] = "recovered"
                            execution["verification_passed"] = True
                            execution["completed_at"] = event.get(
                                "timestamp"
                            )
                            execution["updated_services"] = details.get(
                                "updated_services", []
                            )
                            execution["observed_quantities"] = details.get(
                                "observed_quantities"
                            )
                            execution["failure_message"] = None

                        elif event_type == "inventory_recovery_failed":
                            execution["status"] = "partial_failure"
                            execution["verification_passed"] = False
                            execution["observed_quantities"] = details.get(
                                "observed_quantities"
                            )
                            execution["failure_message"] = details.get(
                                "failure_message"
                            )

    except FileNotFoundError:
        return []

    return sorted(
        history.values(),
        key=lambda execution: execution.get("created_at") or "",
        reverse=True,
    )
