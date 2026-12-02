
"""Shared pytest fixtures for CommerceOps AI."""

from datetime import datetime, timezone
from uuid import UUID

import pytest
from sqlalchemy.orm import Session

from database.models import Approval
from database.test_connection import test_engine
from integrations import execution_service


TEST_APPROVAL_ID = "00000000-0000-4000-8000-000000000001"


@pytest.fixture
def approved_adjustment(monkeypatch):
    """Provide an approved inventory adjustment backed by PostgreSQL."""

    if test_engine.url.database != "commerceops_test":
        raise RuntimeError(
            "Tests must use the commerceops_test database."
        )

    approval_id = UUID(TEST_APPROVAL_ID)

    proposed_changes = {
        "sku": "SKU-101",
        "target_quantity": 18,
        "physical_count": 18,
        "count_reference": "COUNT-2026-001",
        "reason": "Physical stock reconciliation",
        "expected_online_quantity": 20,
        "expected_erp_quantity": 15,
    }

    now = datetime.now(timezone.utc)

    with Session(test_engine) as session:
        with session.begin():
            session.merge(
                Approval(
                    approval_id=approval_id,
                    request_id=None,
                    action_type="inventory_adjustment",
                    description="Test inventory adjustment",
                    proposed_changes=proposed_changes,
                    status="approved",
                    created_at=now,
                    decided_at=now,
                    decision={
                        "decided_by": "test_user",
                        "role": "admin",
                        "comment": "Approved for testing",
                    },
                )
            )

    approval = {
        "approval_id": TEST_APPROVAL_ID,
        "status": "approved",
        "action_type": "inventory_adjustment",
        "proposed_changes": proposed_changes,
    }

    def get_test_approval(requested_id):
        if requested_id in (
            TEST_APPROVAL_ID,
            "approval-api-test-001",
        ):
            return {
                **approval,
                "approval_id": requested_id,
            }

        return None

    monkeypatch.setattr(
        execution_service.approval_service,
        "get_approval",
        get_test_approval,
    )

    return approval
