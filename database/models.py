
"""SQLAlchemy database models for CommerceOps AI."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from database.base import Base


class Approval(Base):
    """Persistent record of a human approval request."""

    __tablename__ = "approvals"

    __table_args__ = (
        CheckConstraint(
            "action_type IN "
            "('inventory_adjustment', 'order_cancellation', 'refund')",
            name="ck_approvals_action_type",
        ),
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_approvals_status",
        ),
        Index("ix_approvals_status", "status"),
        Index("ix_approvals_created_at", "created_at"),
    )

    approval_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        nullable=False,
    )

    request_id: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    action_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    proposed_changes: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="pending",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    decided_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    decision: Mapped[dict | None] = mapped_column(
        JSONB,
        nullable=True,
    )


class InventoryExecution(Base):
    """Persistent record of an approved inventory execution."""

    __tablename__ = "inventory_executions"

    __table_args__ = (
        CheckConstraint(
            "status IN "
            "('in_progress', 'completed', 'reconciled', 'failed', "
            "'partial_failure', 'verification_failed', "
            "'audit_failure', 'recovered')",
            name="ck_inventory_executions_status",
        ),
        CheckConstraint(
            "target_quantity >= 0",
            name="ck_inventory_executions_target_quantity",
        ),
        CheckConstraint(
            "recovery_attempts >= 0",
            name="ck_inventory_executions_recovery_attempts",
        ),
        Index("ix_inventory_executions_status", "status"),
        Index("ix_inventory_executions_created_at", "created_at"),
        Index("ix_inventory_executions_sku", "sku"),
    )

    approval_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "approvals.approval_id",
            ondelete="RESTRICT",
        ),
        primary_key=True,
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
    )

    sku: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    target_quantity: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    updated_services: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
    )

    verification_passed: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    failure_type: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    failure_message: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    observed_quantities: Mapped[dict | None] = mapped_column(
        JSONB,
        nullable=True,
    )

    reconciliation_error: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    recovery_attempts: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
    )

    recovered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    last_recovery_error: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    recovery_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    
    recovery_lease_token: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        nullable=True,
    )