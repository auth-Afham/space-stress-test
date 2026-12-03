from pathlib import Path

import pytest


@pytest.fixture(autouse=True)
def temporary_admin_database(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests must never write to the real admin database."""
    monkeypatch.setenv("ADMIN_DB", str(tmp_path / "admin.db"))
    monkeypatch.delenv("ADMIN_KEY", raising=False)
    for name in ("CF_ACCOUNT_ID", "D1_DATABASE_ID", "D1_API_TOKEN"):
        monkeypatch.delenv(name, raising=False)
    from api import admin

    admin.failures.clear()
