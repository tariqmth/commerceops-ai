
from fastapi.testclient import TestClient

import main


client = TestClient(main.app)


def test_list_executions_returns_audit_history(monkeypatch):
    sample_executions = [
        {
            "approval_id": "test-approval-001",
            "sku": "SKU-101",
            "target_quantity": 17,
            "status": "completed",
            "verification_passed": True,
            "observed_quantities": {
                "online_store": 17,
                "erp": 17,
            },
            "recovery_attempts": 0,
        }
    ]

    monkeypatch.setattr(
        main,
        "read_inventory_execution_history",
        lambda: sample_executions,
    )

    response = client.get("/executions")

    assert response.status_code == 200

    data = response.json()

    assert data["count"] == 1
    assert len(data["executions"]) == 1

    execution = data["executions"][0]

    assert execution["sku"] == "SKU-101"
    assert execution["status"] == "completed"
    assert execution["verification_passed"] is True
    assert execution["observed_quantities"]["online_store"] == 17
    assert execution["observed_quantities"]["erp"] == 17


def test_list_executions_returns_empty_history(monkeypatch):
    monkeypatch.setattr(
        main,
        "read_inventory_execution_history",
        lambda: [],
    )

    response = client.get("/executions")

    assert response.status_code == 200
    assert response.json() == {
        "count": 0,
        "executions": [],
    }
