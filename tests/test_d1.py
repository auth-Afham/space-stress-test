"""The ledger on D1, against a stand-in that behaves like D1's query API and is backed by SQLite."""

import json
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api import admin, d1
from api.main import app

client = TestClient(app)
KEY = "correct-admin-key-123"
SCHEMA = (Path(__file__).parents[1] / "migrations" / "0001_ledger.sql").read_text(encoding="utf-8")


class FakeD1:
    def __init__(self):
        self.db = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.requests = []
        self.before_insert = None  # lets a test slip in a competing writer

    def __call__(self, url, body, headers):
        self.requests.append((url, body, headers))
        if body["sql"].startswith("INSERT") and self.before_insert:
            action, self.before_insert = self.before_insert, None
            action()
        assert all(isinstance(p, str) for p in body["params"])  # the API takes strings
        try:
            rows = [dict(r) for r in self.db.execute(body["sql"], body["params"])]
        except sqlite3.IntegrityError as error:
            return 400, json.dumps({"success": False, "errors": [{"code": 7500, "message": f"{error}: SQLITE_CONSTRAINT"}]}).encode()
        return 200, json.dumps({"success": True, "errors": [], "result": [{"success": True, "results": rows}]}).encode()


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch) -> FakeD1:
    server = FakeD1()
    monkeypatch.setenv("ADMIN_KEY", KEY)
    monkeypatch.setenv("CF_ACCOUNT_ID", "acct")
    monkeypatch.setenv("D1_DATABASE_ID", "db-id")
    monkeypatch.setenv("D1_API_TOKEN", "token-value")
    monkeypatch.setattr(d1, "send", server)
    return server


def note(text: str, key: str):
    return client.post("/api/admin/ledger", json={"text": text}, headers={"X-Admin-Key": KEY, "Idempotency-Key": key})


def read():
    return client.get("/api/admin/ledger", headers={"X-Admin-Key": KEY}).json()


def test_entries_are_written_to_d1_and_the_chain_verifies(fake: FakeD1) -> None:
    assert note("first", "request-0001").json()["entry"]["seq"] == 1
    assert note("second", "request-0002").json()["entry"]["seq"] == 2
    ledger = read()
    assert ledger["verification"]["ok"] and ledger["verification"]["entries"] == 2
    assert fake.db.execute("SELECT COUNT(*) FROM ledger").fetchone()[0] == 2
    url, _, headers = fake.requests[0]
    assert url.endswith("/accounts/acct/d1/database/db-id/query") and headers["Authorization"] == "Bearer token-value"


def test_same_key_replays_instead_of_writing_twice(fake: FakeD1) -> None:
    note("once", "request-0001")
    assert note("once", "request-0001").json()["replayed"] is True
    assert note("different", "request-0001").status_code == 409
    assert read()["verification"]["entries"] == 1


def test_a_competing_writer_makes_the_loser_retry(fake: FakeD1) -> None:
    fake.before_insert = lambda: admin.append("note", {"text": "rival"}, "rival-key-01", lambda _e: {"text": "rival"})
    reply = note("mine", "request-0001")
    assert reply.status_code == 200 and reply.json()["entry"]["seq"] == 2
    assert read()["verification"]["ok"]


def test_d1_failure_is_reported_without_leaking_the_token(fake: FakeD1, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(d1, "send", lambda *_: (500, b'{"success": false, "errors": [{"message": "boom"}]}'))
    reply = note("x", "request-0001")
    assert reply.status_code == 503 and "token-value" not in reply.text


def test_partial_configuration_refuses_to_fall_back(fake: FakeD1, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("D1_API_TOKEN")
    assert note("x", "request-0001").status_code == 503
    assert fake.requests == []


def test_system_page_says_where_the_ledger_is(fake: FakeD1) -> None:
    system = client.get("/api/admin/system", headers={"X-Admin-Key": KEY}).json()
    assert system["ledger_storage"] == "Cloudflare D1"
