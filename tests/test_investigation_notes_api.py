
import json

from fastapi.testclient import TestClient

import main
from integrations import audit_log


def setup_test_audit(tmp_path, monkeypatch):
    audit_file = tmp_path / "audit.jsonl"

    monkeypatch.setattr(
        audit_log,
        "AUDIT_DIRECTORY",
        tmp_path,
    )

    monkeypatch.setattr(
        audit_log,
        "AUDIT_FILE",
        audit_file,
    )

    return audit_file


def test_add_and_retrieve_investigation_note(tmp_path, monkeypatch):
    setup_test_audit(tmp_path, monkeypatch)
    client = TestClient(main.app)

    response = client.post(
        "/inventory/SKU-101/investigation-notes",
        json={
            "note": "Checked recent stock movements.",
            "created_by": "warehouse_manager",
        },
    )

    assert response.status_code == 201
    assert response.json()["sku"] == "SKU-101"

    response = client.get(
        "/inventory/SKU-101/investigation-notes"
    )

    assert response.status_code == 200
    assert response.json()["count"] == 1
    assert response.json()["notes"][0]["note"] == (
        "Checked recent stock movements."
    )


def test_investigation_notes_are_separated_by_sku(
    tmp_path,
    monkeypatch,
):
    setup_test_audit(tmp_path, monkeypatch)
    client = TestClient(main.app)

    client.post(
        "/inventory/SKU-101/investigation-notes",
        json={"note": "Investigated SKU-101"},
    )

    client.post(
        "/inventory/SKU-102/investigation-notes",
        json={"note": "Investigated SKU-102"},
    )

    response = client.get(
        "/inventory/SKU-101/investigation-notes"
    )

    assert response.status_code == 200
    assert response.json()["count"] == 1
    assert response.json()["notes"][0]["sku"] == "SKU-101"


def test_empty_investigation_note_is_rejected(
    tmp_path,
    monkeypatch,
):
    setup_test_audit(tmp_path, monkeypatch)
    client = TestClient(main.app)

    response = client.post(
        "/inventory/SKU-101/investigation-notes",
        json={"note": "   "},
    )

    assert response.status_code == 422


def test_investigation_notes_are_newest_first(
    tmp_path,
    monkeypatch,
):
    setup_test_audit(tmp_path, monkeypatch)
    client = TestClient(main.app)

    client.post(
        "/inventory/SKU-101/investigation-notes",
        json={"note": "First investigation"},
    )

    client.post(
        "/inventory/SKU-101/investigation-notes",
        json={"note": "Second investigation"},
    )

    response = client.get(
        "/inventory/SKU-101/investigation-notes"
    )

    notes = response.json()["notes"]

    assert notes[0]["note"] == "Second investigation"
    assert notes[1]["note"] == "First investigation"
