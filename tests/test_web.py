import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.main import BROWSER_FILES, app

WEB = Path(__file__).parents[1] / "web"
client = TestClient(app)


PAGES = ["/", *sorted(f"/{page.name}" for page in WEB.glob("*.html"))]


@pytest.mark.parametrize("path", PAGES)
def test_pages_load_with_shared_header_and_footer(path: str) -> None:
    response = client.get(path)
    assert response.status_code == 200
    assert "<site-header>" in response.text and "<site-footer>" in response.text


def test_local_links_and_assets_exist() -> None:
    for file in [*WEB.glob("*.html"), WEB / "assets" / "layout.js"]:
        for target in re.findall(r'(?:href|src)="(/[^"$]*)"', file.read_text(encoding="utf-8")):
            assert client.get(target).status_code == 200, f"{file.name} links to {target}"


def test_fonts_named_in_the_stylesheet_are_served_with_licences() -> None:
    css = (WEB / "assets" / "styles.css").read_text(encoding="utf-8")
    fonts = re.findall(r'url\("(/assets/fonts/[^"]+)"\)', css)
    assert fonts
    for font in fonts:
        response = client.get(font)
        assert response.status_code == 200 and response.content[:4] == b"wOF2", font
        family = font.rsplit("/", 1)[1].split("-latin-")[0]
        assert (WEB / "assets" / "fonts" / f"LICENSE-{family}.txt").is_file(), family


def test_footer_has_ownership_and_no_account_link() -> None:
    layout = (WEB / "assets" / "layout.js").read_text(encoding="utf-8")
    footer = layout[layout.index("function footer()") : layout.index("// If the header")]
    assert "All rights reserved" in footer and "Not affiliated" in footer
    assert "data-account" not in footer and "SIGN_IN" not in footer


def test_every_page_is_in_the_navigation() -> None:
    """The shared header and footer menu must reach every page (single challenges sit under the list)."""
    layout = (WEB / "assets" / "layout.js").read_text(encoding="utf-8")
    linked = set(re.findall(r'page\("[^"]+", "\w+", "([^"]+)"\)', layout))
    pages = {"/" if p.name == "index.html" else f"/{p.name}" for p in WEB.glob("*.html")}
    # Single challenges are reached from the list, checkout from pricing, and admin by its owner.
    assert linked == pages - {"/challenge.html", "/checkout.html", "/admin.html"}


def test_every_icon_used_is_defined() -> None:
    icons = (WEB / "assets" / "icons.js").read_text(encoding="utf-8")
    defined = set(re.findall(r"^  (\w+): '", icons, re.MULTILINE))
    used = set()
    for file in [*WEB.glob("*.html"), *(WEB / "assets").glob("*.js")]:
        source = file.read_text(encoding="utf-8")
        used |= set(re.findall(r'data-icon="(\w+)"', source))
        used |= set(re.findall(r'\bicon\("(\w+)"\)', source))
        used |= set(re.findall(r'\bicon: "(\w+)"', source))
        used |= set(re.findall(r'page\("[^"]+", "(\w+)"', source))
    assert used and used <= defined, used - defined


def test_library_versions_match_across_files() -> None:
    """The status page and the pages that load libraries must name the same versions."""
    status = (WEB / "status.html").read_text(encoding="utf-8")
    worker = (WEB / "assets" / "runner.worker.js").read_text(encoding="utf-8")
    challenge = (WEB / "challenge.html").read_text(encoding="utf-8")
    pyodide_in_worker = {"pyodide/v" + v for v in re.findall(r'PYODIDE_VERSION = "([\d.]+)"', worker)}
    assert pyodide_in_worker and set(re.findall(r"pyodide/v[\d.]+", status)) == pyodide_in_worker
    assert set(re.findall(r"three@[\d.]+", status)) == set(re.findall(r"three@[\d.]+", challenge))


def test_runner_loads_every_browser_file() -> None:
    worker = (WEB / "assets" / "runner.worker.js").read_text(encoding="utf-8")
    assert set(re.findall(r'^  "([^"]+)",$', worker, re.MULTILINE)) == BROWSER_FILES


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


def test_slow_browser_note_is_wired_up() -> None:
    page = (WEB / "challenge.html").read_text(encoding="utf-8")
    script = (WEB / "assets" / "challenge.js").read_text(encoding="utf-8")
    worker = (WEB / "assets" / "runner.worker.js").read_text(encoding="utf-8")
    assert 'id="slow-note"' in page and "hidden" in page.split('id="slow-note"')[1].split(">")[0]
    assert 'data.type === "speed"' in script and 'type: "speed"' in worker


def test_skip_link_and_remote_navigation_are_present() -> None:
    layout = (WEB / "assets" / "layout.js").read_text(encoding="utf-8")
    tv = (WEB / "assets" / "tv.js").read_text(encoding="utf-8")
    assert 'class="skip" href="#content"' in layout and "a.skip" in layout
    assert "ArrowDown" in tv and "event.defaultPrevented" in tv


@pytest.mark.parametrize("page", sorted(WEB.glob("*.html")), ids=lambda path: path.name)
def test_every_page_has_an_icon_and_a_link_preview(page: Path) -> None:
    source = page.read_text(encoding="utf-8")
    assert 'href="/assets/logo.svg"' in source and 'name="twitter:card"' in source
    for name in ("og:title", "og:description", "og:url", "og:image"):
        found = re.search(rf'<meta property="{name}" content="([^"]+)">', source)
        assert found, name
    image = re.search(r'<meta property="og:image" content="https://[^/]+(/[^"]+)">', source)[1]
    assert client.get(image).status_code == 200


def test_preview_image_is_small_enough_for_messaging_apps() -> None:
    assert (WEB / "assets" / "og-image.jpg").stat().st_size < 300_000
    for path in ("/favicon.ico", "/site.webmanifest", "/assets/icon-192.png", "/assets/icon-512.png"):
        assert client.get(path).status_code == 200, path
