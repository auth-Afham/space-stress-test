import sqlite3

import pytest
from fastapi.testclient import TestClient

from api import admin
from api.main import app

client = TestClient(app)
KEY = "correct-admin-key-123"


@pytest.fixture
def signed_in(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ADMIN_KEY", KEY)


def get(path: str, key: str = KEY):
    return client.get(f"/api/admin{path}", headers={"X-Admin-Key": key})


def post(path: str, body: dict, idempotency: str = "request-0001", key: str = KEY):
    return client.post(f"/api/admin{path}", json=body, headers={"X-Admin-Key": key, "Idempotency-Key": idempotency})


PATHS = ["/overview", "/ledger", "/leads", "/logs", "/system"]


@pytest.mark.parametrize("path", PATHS)
def test_switched_off_without_a_long_enough_key(path: str, monkeypatch: pytest.MonkeyPatch) -> None:
    assert get(path, "").status_code == 503
    monkeypatch.setenv("ADMIN_KEY", "short")
    assert get(path, "short").status_code == 503


@pytest.mark.parametrize("path", PATHS)
def test_wrong_key_is_refused(path: str, signed_in: None) -> None:
    assert get(path, "wrong-admin-key-123").status_code == 401
    assert get(path).status_code == 200


def test_writes_need_the_key(signed_in: None) -> None:
    for path, body in [("/ledger", {"text": "x"}), ("/leads", {"organisation": "Org"}),
                       ("/services/job-queue", {"status": "down"})]:
        assert post(path, body, key="nope").status_code == 401
    assert admin.ledger_entries() == []


def test_repeated_wrong_keys_are_slowed_down(signed_in: None) -> None:
    for _ in range(admin.FAILURE_LIMIT):
        assert get("/ledger", "bad").status_code == 401
    assert get("/ledger", "bad").status_code == 429
    assert get("/ledger").status_code == 429  # even the right key waits


def test_same_key_and_request_is_applied_once(signed_in: None) -> None:
    first = post("/leads", {"organisation": "Sekolah Demo"}).json()
    again = post("/leads", {"organisation": "Sekolah Demo"}).json()
    assert (first["replayed"], again["replayed"]) == (False, True)
    assert first["entry"]["hash"] == again["entry"]["hash"]
    assert len(admin.ledger_entries()) == 1


def test_same_key_for_a_different_request_conflicts(signed_in: None) -> None:
    assert post("/leads", {"organisation": "First"}).status_code == 200
    assert post("/leads", {"organisation": "Second"}).status_code == 409
    assert post("/ledger", {"text": "note"}).status_code == 409
    assert len(admin.ledger_entries()) == 1


def test_idempotency_key_is_required(signed_in: None) -> None:
    response = client.post("/api/admin/ledger", json={"text": "x"}, headers={"X-Admin-Key": KEY})
    assert response.status_code == 422


def test_leads_get_tracking_numbers_and_status_history(signed_in: None) -> None:
    one = post("/leads", {"organisation": "Alpha"}, "lead-key-1").json()["entry"]["data"]["tracking"]
    two = post("/leads", {"organisation": "Beta", "source": "event"}, "lead-key-2").json()["entry"]["data"]["tracking"]
    assert one.endswith("-0001") and two.endswith("-0002")
    assert post(f"/leads/{one}", {"status": "quoted"}, "upd-key-1").status_code == 200
    assert post(f"/leads/{one}", {"status": "won", "note": "signed"}, "upd-key-2").status_code == 200
    found = {lead["tracking"]: lead for lead in get("/leads").json()["leads"]}
    assert (found[one]["status"], found[two]["status"]) == ("won", "new")
    assert len(admin.ledger_entries()) == 4  # history is kept
    assert post("/leads/LEAD-0000-9999", {"status": "won"}, "upd-key-3").status_code == 404


@pytest.mark.parametrize("text", ["write to a.person@example.com", "call 012-345 6789"])
def test_contact_details_are_refused(text: str, signed_in: None) -> None:
    assert post("/ledger", {"text": text}).status_code == 422
    assert post("/leads", {"organisation": text[:60]}).status_code == 422


def test_corrections_point_at_real_entries(signed_in: None) -> None:
    post("/ledger", {"text": "first"}, "note-key-1")
    assert post("/ledger", {"text": "fix", "corrects": 1}, "note-key-2").json()["entry"]["kind"] == "correction"
    assert post("/ledger", {"text": "fix", "corrects": 9}, "note-key-3").status_code == 404


@pytest.mark.parametrize(
    ("statement", "problem"),
    [
        ("UPDATE ledger SET data = '{\"text\": \"changed\"}' WHERE seq = 2", "entry 2 was changed"),
        ("DELETE FROM ledger WHERE seq = 2", "entry 2 is missing"),
        ("UPDATE ledger SET prev_hash = hash WHERE seq = 3", "entry 3 does not link"),
    ],
)
def test_tampering_is_detected(statement: str, problem: str, signed_in: None) -> None:
    for number in range(1, 4):
        post("/ledger", {"text": f"note {number}"}, f"note-key-{number}")
    assert admin.verify()["ok"]
    with sqlite3.connect(admin.database_path()) as db:
        db.execute(statement)
    result = get("/ledger").json()["verification"]
    assert not result["ok"] and problem in result["problem"]


def test_service_status_reaches_the_public_page(signed_in: None) -> None:
    public = client.get("/api/status").json()
    assert public["simulated"] and all(s["status"] == "operational" for s in public["services"])
    assert post("/services/job-queue", {"status": "degraded", "note": "drill"}).status_code == 200
    states = {s["id"]: s for s in client.get("/api/status").json()["services"]}
    assert states["job-queue"]["status"] == "degraded"
    assert post("/services/unknown", {"status": "down"}, "svc-key-2").status_code == 404
    assert post("/services/job-queue", {"status": "exploded"}, "svc-key-3").status_code == 422


def test_hostile_text_is_stored_literally(signed_in: None) -> None:
    text = "'); DROP TABLE ledger; -- <script>alert(1)</script>"
    assert post("/ledger", {"text": text}).status_code == 200
    assert admin.ledger_entries()[0]["data"]["text"] == text


def test_logs_leave_out_query_strings_and_keys(signed_in: None) -> None:
    client.get("/health?token=secret-value")
    get("/logs", "wrong-admin-key-123")
    rows = get("/logs").json()["requests"]
    assert {"/health", "/api/admin/logs"} <= {r["path"] for r in rows}
    assert "secret-value" not in str(rows) and "wrong-admin-key" not in str(rows)
    assert all(r["status"] >= 400 for r in get("/logs?errors_only=true").json()["requests"])
    overview = get("/overview").json()
    assert overview["failed_admin_sign_ins"] == 1 and overview["ledger"]["ok"]


def test_page_files_are_not_logged_but_missing_ones_are(signed_in: None) -> None:
    client.get("/about.html")
    client.get("/nothing-here")
    paths = {r["path"] for r in get("/logs").json()["requests"]}
    assert "/nothing-here" in paths and "/about.html" not in paths
