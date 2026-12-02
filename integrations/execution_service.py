
"""PostgreSQL-backed execution of approved CommerceOps inventory adjustments."""

from copy import deepcopy
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database.connection import engine
from database.models import InventoryExecution
from integrations import approval_service
from integrations.audit_log import record_audit_event
from integrations.online_store_client import (
    fetch_online_inventory,
    update_online_inventory,
)
from integrations.erp_client import (
    fetch_erp_inventory,
    update_erp_inventory,
)


RECOVERY_LEASE_DURATION = timedelta(minutes=10)


def _parse_approval_id(approval_id: str) -> UUID | None:
    """Convert an approval ID to UUID."""

    try:
        return UUID(str(approval_id))
    except (ValueError, TypeError, AttributeError):
        return None


def _execution_to_dict(execution: InventoryExecution) -> dict:
    """Convert a database execution into the existing API dictionary format."""

    return {
        "approval_id": str(execution.approval_id),
        "status": execution.status,
        "sku": execution.sku,
        "target_quantity": execution.target_quantity,
        "updated_services": deepcopy(execution.updated_services),
        "verification_passed": execution.verification_passed,
        "created_at": execution.created_at.isoformat(),
        "completed_at": (
            execution.completed_at.isoformat()
            if execution.completed_at
            else None
        ),
        "failure_type": execution.failure_type,
        "failure_message": execution.failure_message,
        "observed_quantities": deepcopy(
            execution.observed_quantities
        ),
        "reconciliation_error": execution.reconciliation_error,
        "recovery_attempts": execution.recovery_attempts,
        "recovered_at": (
            execution.recovered_at.isoformat()
            if execution.recovered_at
            else None
        ),
        "last_recovery_error": execution.last_recovery_error,
    }


def _validate_proposed_changes(changes: dict) -> dict:
    """Validate an approved inventory adjustment proposal."""

    required_fields = {
        "sku",
        "target_quantity",
        "physical_count",
        "count_reference",
        "reason",
        "expected_online_quantity",
        "expected_erp_quantity",
    }

    if not isinstance(changes, dict):
        raise ValueError("Proposed changes must be a dictionary")

    if set(changes) != required_fields:
        raise ValueError("Invalid inventory adjustment fields")

    sku = changes["sku"]

    if not isinstance(sku, str) or not sku.strip():
        raise ValueError("SKU cannot be empty")

    quantity_fields = (
        "target_quantity",
        "physical_count",
        "expected_online_quantity",
        "expected_erp_quantity",
    )

    for field in quantity_fields:
        value = changes[field]

        if type(value) is not int or value < 0:
            raise ValueError(
                f"{field} must be a non-negative integer"
            )

    if changes["target_quantity"] != changes["physical_count"]:
        raise ValueError(
            "Target quantity must match the physical count"
        )

    for field in ("count_reference", "reason"):
        value = changes[field]

        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field} cannot be empty")

    return deepcopy(changes)


def get_execution(approval_id: str) -> dict | None:
    """Retrieve an execution record for an approval."""

    parsed_id = _parse_approval_id(approval_id)

    if parsed_id is None:
        return None

    with Session(engine) as session:
        execution = session.get(InventoryExecution, parsed_id)

        if execution is None:
            return None

        return _execution_to_dict(execution)


def list_executions() -> list[dict]:
    """Retrieve all execution records, newest first."""

    statement = select(InventoryExecution).order_by(
        InventoryExecution.created_at.desc()
    )

    with Session(engine) as session:
        executions = session.scalars(statement).all()

        return [
            _execution_to_dict(execution)
            for execution in executions
        ]


def _save_execution(
        approval_id: UUID,
        values: dict,
        recovery_token: UUID | None = None,
    ) -> None:
    """Update an execution record in a short database transaction."""

    with Session(engine) as session:
        with session.begin():
            execution = session.scalar(
                select(InventoryExecution)
                .where(
                    InventoryExecution.approval_id == approval_id
                )
                .with_for_update()
            )

            if execution is None:
                raise ValueError("Execution record not found")

            if recovery_token is not None:
                if execution.recovery_lease_token != recovery_token:
                    raise RuntimeError(
                        "Recovery lease ownership lost. "
                        "This worker cannot update the execution record."
                    )

            for field, value in values.items():
                setattr(execution, field, deepcopy(value))


def execute_approved_inventory_adjustment(
    approval_id: str,
) -> dict:
    """Execute and independently verify an approved inventory adjustment."""

    if not isinstance(approval_id, str) or not approval_id.strip():
        raise ValueError("Approval ID cannot be empty")

    parsed_id = _parse_approval_id(approval_id)

    if parsed_id is None:
        raise ValueError("Approval not found")

    approval = approval_service.get_approval(approval_id)

    if approval is None:
        raise ValueError("Approval not found")

    if approval["status"] != "approved":
        raise ValueError("Approval must be approved before execution")

    if approval["action_type"] != "inventory_adjustment":
        raise ValueError(
            "Only inventory adjustments can be executed here"
        )

    changes = _validate_proposed_changes(
        approval["proposed_changes"]
    )

    created_at = datetime.now(timezone.utc)

    execution = InventoryExecution(
        approval_id=parsed_id,
        status="in_progress",
        sku=changes["sku"],
        target_quantity=changes["target_quantity"],
        updated_services=[],
        verification_passed=False,
        created_at=created_at,
        completed_at=None,
        failure_type=None,
        failure_message=None,
        observed_quantities=None,
        reconciliation_error=None,
        recovery_attempts=0,
        recovered_at=None,
        last_recovery_error=None,
        recovery_started_at=None,
    )

    # Persist the in-progress record before external side effects.
    # The primary key prevents duplicate execution attempts.
    try:
        with Session(engine) as session:
            with session.begin():
                session.add(execution)
                session.flush()

                record_audit_event(
                    "inventory_execution_started",
                    {
                        "approval_id": approval_id,
                        "sku": changes["sku"],
                        "target_quantity": changes["target_quantity"],
                        "count_reference": changes["count_reference"],
                    },
                )

    except IntegrityError as exc:
        raise ValueError(
            "An execution attempt already exists for this approval"
        ) from exc

    except Exception:
        # An audit failure rolls back the initial database transaction.
        raise

    updated_services = []
    verification_passed = False

    sku = changes["sku"]
    target_quantity = changes["target_quantity"]

    try:
        # 1. Fetch both systems before making any changes.
        online_inventory = fetch_online_inventory()
        erp_inventory = fetch_erp_inventory()

        if sku not in online_inventory:
            raise ValueError("SKU is missing from the Online Store")

        if sku not in erp_inventory:
            raise ValueError("SKU is missing from the ERP")

        # 2. Check for changes since approval.
        if (
            online_inventory[sku]["quantity"]
            != changes["expected_online_quantity"]
        ):
            raise ValueError(
                "Online Store inventory changed since approval"
            )

        if (
            erp_inventory[sku]["quantity"]
            != changes["expected_erp_quantity"]
        ):
            raise ValueError(
                "ERP inventory changed since approval"
            )

        record_audit_event(
            "inventory_pre_execution_check_passed",
            {
                "approval_id": approval_id,
                "sku": sku,
                "online_quantity": online_inventory[sku]["quantity"],
                "erp_quantity": erp_inventory[sku]["quantity"],
            },
        )

        # 3. Update the Online Store.
        online_result = update_online_inventory(
            sku=sku,
            quantity=target_quantity,
        )

        if (
            online_result.get("status") != "updated"
            or online_result.get("sku") != sku
            or online_result.get("new_quantity") != target_quantity
        ):
            raise RuntimeError(
                "Online Store update response could not be verified"
            )

        updated_services.append("online_store")

        _save_execution(
            parsed_id,
            {"updated_services": updated_services},
        )

        # 4. Update the ERP.
        erp_result = update_erp_inventory(
            sku=sku,
            quantity=target_quantity,
        )

        if (
            erp_result.get("status") != "updated"
            or erp_result.get("sku") != sku
            or erp_result.get("new_quantity") != target_quantity
        ):
            raise RuntimeError(
                "ERP update response could not be verified"
            )

        updated_services.append("erp")

        _save_execution(
            parsed_id,
            {"updated_services": updated_services},
        )

        # 5. Fetch both systems again to verify the final state.
        verified_online = fetch_online_inventory()
        verified_erp = fetch_erp_inventory()

        online_final = verified_online.get(sku)
        erp_final = verified_erp.get(sku)

        if online_final is None or erp_final is None:
            raise RuntimeError(
                "SKU missing during final inventory verification"
            )

        if online_final["quantity"] != target_quantity:
            raise RuntimeError(
                "Online Store final quantity verification failed"
            )

        if erp_final["quantity"] != target_quantity:
            raise RuntimeError(
                "ERP final quantity verification failed"
            )

        verification_passed = True

        # 6. Record successful execution.
        record_audit_event(
            "inventory_execution_completed",
            {
                "approval_id": approval_id,
                "sku": sku,
                "target_quantity": target_quantity,
                "count_reference": changes["count_reference"],
                "verified_online_quantity": online_final["quantity"],
                "verified_erp_quantity": erp_final["quantity"],
            },
        )

        completed_at = datetime.now(timezone.utc)

        _save_execution(
            parsed_id,
            {
                "status": "completed",
                "updated_services": updated_services,
                "verification_passed": True,
                "completed_at": completed_at,
            },
        )

        result = get_execution(approval_id)

        if result is None:
            raise RuntimeError("Execution record could not be retrieved")

        return result

    except Exception as exc:
        # Reconcile actual remote state after an execution error.
        observed_quantities = {}
        reconciliation_error = None

        try:
            online_inventory = fetch_online_inventory()
            erp_inventory = fetch_erp_inventory()

            online_record = online_inventory.get(sku)
            erp_record = erp_inventory.get(sku)

            observed_quantities = {
                "online_store": (
                    online_record.get("quantity")
                    if online_record is not None
                    else None
                ),
                "erp": (
                    erp_record.get("quantity")
                    if erp_record is not None
                    else None
                ),
            }

            if (
                changes["expected_online_quantity"] != target_quantity
                and observed_quantities["online_store"] == target_quantity
                and "online_store" not in updated_services
            ):
                updated_services.append("online_store")

            if (
                changes["expected_erp_quantity"] != target_quantity
                and observed_quantities["erp"] == target_quantity
                and "erp" not in updated_services
            ):
                updated_services.append("erp")

        except Exception as reconciliation_exc:
            reconciliation_error = str(reconciliation_exc)

        both_at_target = (
            observed_quantities.get("online_store") == target_quantity
            and observed_quantities.get("erp") == target_quantity
        )

        if both_at_target:
            verification_passed = True

            try:
                record_audit_event(
                    "inventory_execution_reconciled",
                    {
                        "approval_id": approval_id,
                        "sku": sku,
                        "target_quantity": target_quantity,
                        "count_reference": changes["count_reference"],
                        "updated_services": list(updated_services),
                        "observed_quantities": observed_quantities,
                        "original_failure_type": type(exc).__name__,
                        "original_failure_message": str(exc),
                    },
                )

            except Exception as audit_exc:
                reconciliation_error = (
                    "Both systems reached the target quantity, "
                    "but reconciliation audit recording failed: "
                    f"{audit_exc}"
                )
                failure_status = "audit_failure"

            else:
                _save_execution(
                    parsed_id,
                    {
                        "status": "reconciled",
                        "updated_services": updated_services,
                        "verification_passed": True,
                        "observed_quantities": observed_quantities,
                        "reconciliation_error": None,
                        "failure_type": type(exc).__name__,
                        "failure_message": str(exc),
                        "completed_at": datetime.now(timezone.utc),
                    },
                )

                result = get_execution(approval_id)

                if result is None:
                    raise RuntimeError(
                        "Execution record could not be retrieved"
                    )

                return result

        else:
            if len(updated_services) == 0:
                failure_status = "failed"
            elif len(updated_services) == 1:
                failure_status = "partial_failure"
            elif not verification_passed:
                failure_status = "verification_failed"
            else:
                failure_status = "audit_failure"

        _save_execution(
            parsed_id,
            {
                "status": failure_status,
                "updated_services": updated_services,
                "verification_passed": verification_passed,
                "failure_type": type(exc).__name__,
                "failure_message": str(exc),
                "observed_quantities": observed_quantities,
                "reconciliation_error": reconciliation_error,
            },
        )

        try:
            record_audit_event(
                "inventory_execution_failed",
                {
                    "approval_id": approval_id,
                    "status": failure_status,
                    "updated_services": list(updated_services),
                    "verification_passed": verification_passed,
                    "observed_quantities": observed_quantities,
                    "reconciliation_error": reconciliation_error,
                    "failure_type": type(exc).__name__,
                    "failure_message": str(exc),
                },
            )
        except Exception:
            pass

        raise RuntimeError(
            "Inventory adjustment execution failed. "
            "Inspect the execution record and reconcile both systems "
            "before attempting another adjustment."
        ) from exc


def recover_partial_inventory_execution(approval_id: str) -> dict:
    """Safely resume an approved inventory execution after partial failure."""

    if not isinstance(approval_id, str) or not approval_id.strip():
        raise ValueError("Approval ID cannot be empty")

    parsed_id = _parse_approval_id(approval_id)

    if parsed_id is None:
        raise ValueError("Execution record not found")

    now = datetime.now(timezone.utc)
    lease_expiry = now - RECOVERY_LEASE_DURATION
    recovery_token = uuid4()
    
    # Atomically claim the recovery lease.
    # Only one worker can change recovery_started_at from NULL or stale.
    with Session(engine) as session:
        with session.begin():
            claim_statement = (
                update(InventoryExecution)
                .where(
                    InventoryExecution.approval_id == parsed_id,
                    InventoryExecution.status == "partial_failure",
                    (
                        InventoryExecution.recovery_started_at.is_(None)
                        | (
                            InventoryExecution.recovery_started_at
                            < lease_expiry
                        )
                    ),
                )
               .values(
                    recovery_started_at=now,
                    recovery_lease_token=recovery_token,
                )
                .returning(InventoryExecution.approval_id)
            )

            claimed_id = session.scalar(claim_statement)

            if claimed_id is None:
                execution = session.get(
                    InventoryExecution,
                    parsed_id,
                )

                if execution is None:
                    raise ValueError("Execution record not found")

                if execution.status != "partial_failure":
                    raise ValueError(
                        "Only partial failures can be recovered"
                    )

                raise ValueError(
                    "A recovery attempt is already running"
                )

    execution_snapshot = get_execution(approval_id)

    if execution_snapshot is None:
        raise ValueError("Execution record not found")

    attempt_number = execution_snapshot.get(
        "recovery_attempts", 0
    ) + 1

    updated_services = list(
        execution_snapshot.get("updated_services", [])
    )

    observed_quantities = {}

    try:
        # 1. Re-check the original human approval.
        approval = approval_service.get_approval(approval_id)

        if approval is None:
            raise ValueError("Approval not found")

        if approval["status"] != "approved":
            raise ValueError(
                "Approval must remain approved during recovery"
            )

        if approval["action_type"] != "inventory_adjustment":
            raise ValueError(
                "Only inventory adjustments can be recovered"
            )

        changes = _validate_proposed_changes(
            approval["proposed_changes"]
        )

        sku = changes["sku"]
        target_quantity = changes["target_quantity"]

        if (
            execution_snapshot["sku"] != sku
            or execution_snapshot["target_quantity"] != target_quantity
        ):
            raise ValueError(
                "Execution record does not match the approved proposal"
            )

        record_audit_event(
            "inventory_recovery_started",
            {
                "approval_id": approval_id,
                "sku": sku,
                "target_quantity": target_quantity,
                "attempt_number": attempt_number,
                "count_reference": changes["count_reference"],
            },
        )

        # 2. Fetch both systems before making any changes.
        online_inventory = fetch_online_inventory()
        erp_inventory = fetch_erp_inventory()

        online_record = online_inventory.get(sku)
        erp_record = erp_inventory.get(sku)

        if online_record is None:
            raise ValueError(
                "SKU is missing from the Online Store"
            )

        if erp_record is None:
            raise ValueError("SKU is missing from the ERP")

        online_quantity = online_record["quantity"]
        erp_quantity = erp_record["quantity"]

        observed_quantities = {
            "online_store": online_quantity,
            "erp": erp_quantity,
        }

        # 3. Only approved original or target quantities are safe.
        expected_online = changes["expected_online_quantity"]
        expected_erp = changes["expected_erp_quantity"]

        allowed_online = {expected_online, target_quantity}
        allowed_erp = {expected_erp, target_quantity}

        if online_quantity not in allowed_online:
            raise RuntimeError(
                "Online Store quantity is unexpected. "
                "Recovery stopped without making updates."
            )

        if erp_quantity not in allowed_erp:
            raise RuntimeError(
                "ERP quantity is unexpected. "
                "Recovery stopped without making updates."
            )

        record_audit_event(
            "inventory_recovery_precheck_passed",
            {
                "approval_id": approval_id,
                "sku": sku,
                "online_quantity": online_quantity,
                "erp_quantity": erp_quantity,
            },
        )

        # 4. Update only systems still at their approved original quantity.
        if online_quantity == expected_online and (
            expected_online != target_quantity
        ):
            online_result = update_online_inventory(
                sku=sku,
                quantity=target_quantity,
            )

            if (
                online_result.get("status") != "updated"
                or online_result.get("sku") != sku
                or online_result.get("new_quantity") != target_quantity
            ):
                raise RuntimeError(
                    "Online Store recovery update could not be verified"
                )

        if erp_quantity == expected_erp and (
            expected_erp != target_quantity
        ):
            erp_result = update_erp_inventory(
                sku=sku,
                quantity=target_quantity,
            )

            if (
                erp_result.get("status") != "updated"
                or erp_result.get("sku") != sku
                or erp_result.get("new_quantity") != target_quantity
            ):
                raise RuntimeError(
                    "ERP recovery update could not be verified"
                )

        # 5. Fetch both systems again and independently verify.
        verified_online = fetch_online_inventory()
        verified_erp = fetch_erp_inventory()

        online_final = verified_online.get(sku)
        erp_final = verified_erp.get(sku)

        if online_final is None or erp_final is None:
            raise RuntimeError(
                "SKU missing during recovery verification"
            )

        observed_quantities = {
            "online_store": online_final["quantity"],
            "erp": erp_final["quantity"],
        }

        if (
            observed_quantities["online_store"] != target_quantity
            or observed_quantities["erp"] != target_quantity
        ):
            raise RuntimeError(
                "Recovery verification failed: "
                "both systems have not reached the approved target"
            )

        if "online_store" not in updated_services:
            updated_services.append("online_store")

        if "erp" not in updated_services:
            updated_services.append("erp")

        # 6. Audit success before marking the execution recovered.
        record_audit_event(
            "inventory_recovery_completed",
            {
                "approval_id": approval_id,
                "sku": sku,
                "target_quantity": target_quantity,
                "attempt_number": attempt_number,
                "updated_services": updated_services,
                "observed_quantities": observed_quantities,
                "count_reference": changes["count_reference"],
            },
        )

        # 7. Persist successful recovery and release the lease.
        _save_execution(
            parsed_id,
            {
                "status": "recovered",
                "updated_services": updated_services,
                "verification_passed": True,
                "observed_quantities": observed_quantities,
                "recovery_attempts": attempt_number,
                "recovered_at": datetime.now(timezone.utc),
                "last_recovery_error": None,
                "reconciliation_error": None,
                "recovery_started_at": None,
                "recovery_lease_token": None,
            },
            recovery_token=recovery_token,
        )

        result = get_execution(approval_id)

        if result is None:
            raise RuntimeError("Execution record could not be retrieved")

        return result

    except Exception as exc:
        # Reconcile remote state even when an update response is lost.
        reconciliation_error = None

        try:
            online_inventory = fetch_online_inventory()
            erp_inventory = fetch_erp_inventory()

            online_record = online_inventory.get(
                execution_snapshot["sku"]
            )
            erp_record = erp_inventory.get(
                execution_snapshot["sku"]
            )

            observed_quantities = {
                "online_store": (
                    online_record.get("quantity")
                    if online_record is not None
                    else None
                ),
                "erp": (
                    erp_record.get("quantity")
                    if erp_record is not None
                    else None
                ),
            }

            target = execution_snapshot["target_quantity"]

            if (
                observed_quantities["online_store"] == target
                and "online_store" not in updated_services
            ):
                updated_services.append("online_store")

            if (
                observed_quantities["erp"] == target
                and "erp" not in updated_services
            ):
                updated_services.append("erp")

        except Exception as reconciliation_exc:
            reconciliation_error = str(reconciliation_exc)

        # Keep the record recoverable and release the lease.
        _save_execution(
            parsed_id,
            {
                "status": "partial_failure",
                "updated_services": updated_services,
                "verification_passed": False,
                "observed_quantities": observed_quantities,
                "recovery_attempts": attempt_number,
                "last_recovery_error": str(exc),
                "reconciliation_error": reconciliation_error,
                "recovery_started_at": None,
                "recovery_lease_token": None,
            },
            recovery_token=recovery_token,
        )

        try:
            record_audit_event(
                "inventory_recovery_failed",
                {
                    "approval_id": approval_id,
                    "attempt_number": attempt_number,
                    "updated_services": updated_services,
                    "observed_quantities": observed_quantities,
                    "failure_type": type(exc).__name__,
                    "failure_message": str(exc),
                    "reconciliation_error": reconciliation_error,
                },
            )
        except Exception:
            pass

        raise RuntimeError(
            "Inventory recovery failed. "
            "Inspect the execution record before retrying."
        ) from exc
