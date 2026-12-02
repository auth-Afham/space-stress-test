import importlib

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def production_app(monkeypatch):
    monkeypatch.setenv("PRODUCTION", "1")
    import api.main as main

    module = importlib.reload(main)
    yield module.app
    monkeypatch.delenv("PRODUCTION")
    importlib.reload(main)


def test_production_serves_no_website_and_no_docs(production_app):
    client = TestClient(production_app)
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/").json()["website"].startswith("https://")
    for path in ("/index.html", "/challenges.html", "/assets/styles.css", "/docs", "/openapi.json"):
        assert client.get(path).status_code == 404, path


def test_production_still_serves_the_api(production_app):
    client = TestClient(production_app)
    assert client.get("/api/status").status_code == 200
    assert client.get("/api/admin/ledger").status_code in (401, 503)


def test_development_serves_the_website():
    import api.main as main

    client = TestClient(importlib.reload(main).app)
    assert client.get("/index.html").status_code == 200
    assert client.get("/docs").status_code == 200
