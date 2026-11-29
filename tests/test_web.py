import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.main import BROWSER_FILES, app

WEB = Path(__file__).parents[1] / "web"
client = TestClient(app)


@pytest.mark.parametrize("path", ["/", "/challenge.html", "/roadmap.html", "/faq.html", "/about.html"])
def test_pages_load_with_shared_header_and_footer(path: str) -> None:
    response = client.get(path)
    assert response.status_code == 200
    assert "<site-header>" in response.text and "<site-footer>" in response.text


def test_local_links_and_assets_exist() -> None:
    for file in [*WEB.glob("*.html"), WEB / "assets" / "layout.js"]:
        for target in re.findall(r'(?:href|src)="(/[^"$]*)"', file.read_text(encoding="utf-8")):
            assert client.get(target).status_code == 200, f"{file.name} links to {target}"


def test_scripts_are_served_as_javascript() -> None:
    assert "javascript" in client.get("/assets/challenge.js").headers["content-type"]


@pytest.mark.parametrize("path", sorted(BROWSER_FILES))
def test_runner_files_are_served(path: str) -> None:
    assert client.get(f"/py/{path}").status_code == 200


@pytest.mark.parametrize(
    "path",
    [
        "/py/api/main.py",
        "/py/%2e%2e/pyproject.toml",
        "/py/solvers/%2e%2e/%2e%2e/.gitignore",
        "/private/trackers.xlsx",
        "/%2e%2e/private/trackers.xlsx",
        "/assets/%2e%2e/%2e%2e/private/trackers.xlsx",
        "/.env",
    ],
)
def test_other_project_files_are_not_served(path: str) -> None:
    assert client.get(path).status_code == 404
