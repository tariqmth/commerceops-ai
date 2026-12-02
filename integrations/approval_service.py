
"""PostgreSQL-backed human approval workflow for CommerceOps actions."""

from copy import deepcopy
from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from database.connection import engine
from database.models import Approval
from integrations.approval_permissions import can_approve
from integrations.audit_log import record_audit_event
from integrations.request_context import request_id_var


ALLOWED_ACTION_TYPES = {
    "inventory_adjustment",
    "order_cancellation",
    "refund",
}

ALLOWED_STATUSES = {"pending", "approved", "rejected"}


def _approval_to_dict(approval: Approval) -> dict:
    """Convert a database approval into the existing API dictionary format."""

    return {
        "approval_id": str(approval.approval_id),
        "request_id": approval.request_id,
        "action_type": approval.action_type,
        "description": approval.description,
        "proposed_changes": deepcopy(approval.proposed_changes),
        "status": approval.status,
        "created_at": approval.created_at.isoformat(),
        "decided_at": (
            approval.decided_at.isoformat()
            if approval.decided_at
            else None
        ),
        "decision": deepcopy(approval.decision),
    }


def _parse_approval_id(approval_id: str) -> UUID | None:
    """Convert an approval ID to UUID, returning None if invalid."""

    try:
        return UUID(str(approval_id))
    except (ValueError, TypeError, AttributeError):
        return None


def create_approval(
    action_type: str,
    description: str,
    proposed_changes: dict,
) -> dict:
    """Create a pending approval without executing the proposed action."""

    if action_type not in ALLOWED_ACTION_TYPES:
        raise ValueError("Unsupported action type")

    if not isinstance(description, str) or not description.strip():
        raise ValueError("Description cannot be empty")

    if not isinstance(proposed_changes, dict) or not proposed_changes:
        raise ValueError("Proposed changes must be a non-empty dictionary")

    approval = Approval(
        approval_id=uuid4(),
        request_id=request_id_var.get(),
        action_type=action_type,
        description=description,
        proposed_changes=deepcopy(proposed_changes),
        status="pending",
        created_at=datetime.now(timezone.utc),
        decided_at=None,
        decision=None,
    )

    # The database transaction is committed only if the audit write succeeds.
    with Session(engine) as session:
        with session.begin():
            session.add(approval)
            session.flush()

            record_audit_event(
                "approval_created",
                {
                    "approval_id": str(approval.approval_id),
                    "action_type": action_type,
                    "status": "pending",
                },
            )

            result = _approval_to_dict(approval)

    return deepcopy(result)


def get_approval(approval_id: str) -> dict | None:
    """Return an approval by ID."""

    parsed_id = _parse_approval_id(approval_id)

    if parsed_id is None:
        return None

    with Session(engine) as session:
        approval = session.get(Approval, parsed_id)

        if approval is None:
            return None

        return _approval_to_dict(approval)


def list_approvals(status: str | None = None) -> list[dict]:
    """Return all approvals, optionally filtered by status."""

    if status is not None and status not in ALLOWED_STATUSES:
        raise ValueError("Unsupported approval status")

    statement = select(Approval).order_by(
        Approval.created_at.desc()
    )

    if status is not None:
        statement = statement.where(Approval.status == status)

    with Session(engine) as session:
        approvals = session.scalars(statement).all()

        return [
            _approval_to_dict(approval)
            for approval in approvals
        ]


def decide_approval(
    approval_id: str,
    decision: str,
    decided_by: str,
    role: str,
    comment: str = "",
) -> dict:
    """Approve or reject a pending proposal after checking permissions.

    This function changes approval status only.
    It does not execute the proposed business action.
    """

    if decision not in {"approved", "rejected"}:
        raise ValueError("Decision must be approved or rejected")

    if not isinstance(decided_by, str) or not decided_by.strip():
        raise ValueError("Decided by cannot be empty")

    if not isinstance(role, str) or not role.strip():
        raise ValueError("Role cannot be empty")

    if not isinstance(comment, str):
        raise ValueError("Comment must be a string")

    parsed_id = _parse_approval_id(approval_id)

    if parsed_id is None:
        raise ValueError("Approval not found")

    with Session(engine) as session:
        with session.begin():
            # Lock this approval row until the transaction completes.
            # This prevents two concurrent decisions from both succeeding.
            statement = (
                select(Approval)
                .where(Approval.approval_id == parsed_id)
                .with_for_update()
            )

            approval = session.scalar(statement)

            if approval is None:
                raise ValueError("Approval not found")

            if approval.status != "pending":
                raise ValueError("Approval has already been decided")

            if not can_approve(role, approval.action_type):
                raise PermissionError(
                    f"Role '{role}' cannot approve "
                    f"'{approval.action_type}'"
                )

            # Write the audit event BEFORE changing the approval status.
            # If audit storage fails, the database transaction rolls back.
            record_audit_event(
                "approval_decided",
                {
                    "approval_id": str(approval.approval_id),
                    "decision": decision,
                    "decided_by": decided_by,
                    "role": role,
                },
            )

            approval.status = decision
            approval.decided_at = datetime.now(timezone.utc)
            approval.decision = {
                "decided_by": decided_by,
                "role": role,
                "comment": comment,
            }

            session.flush()
            result = _approval_to_dict(approval)

    return deepcopy(result)
