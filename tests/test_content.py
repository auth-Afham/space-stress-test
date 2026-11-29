"""The website's data and translations stay consistent with each other."""

import json
import re
from pathlib import Path

import pytest

from solvers.challenge import challenges

WEB = Path(__file__).parents[1] / "web"


def dictionary(code: str) -> dict[str, str]:
    text = (WEB / "assets" / "lang" / f"{code}.js").read_text(encoding="utf-8")
    entries = re.findall(r'^\s+"?([\w.]+)"?: "((?:[^"\\]|\\.)*)",$', text, re.MULTILINE)
    assert len(entries) == len({key for key, _ in entries}), f"duplicate keys in {code}"
    return dict(entries)


@pytest.mark.parametrize("code", ["ms", "ja"])
def test_every_marked_text_is_translated(code: str) -> None:
    used = set()
    for page in WEB.glob("*.html"):
        used |= set(re.findall(r'data-i18n="([^"]+)"', page.read_text(encoding="utf-8")))
    words = dictionary(code)
    assert used and not used - set(words), sorted(used - set(words))
    assert all(value.strip() for value in words.values())


def test_languages_cover_the_same_keys() -> None:
    assert set(dictionary("ms")) == set(dictionary("ja"))


def test_every_menu_entry_is_translated() -> None:
    layout = (WEB / "assets" / "layout.js").read_text(encoding="utf-8")
    labels = re.findall(r'page\("([^"]+)"', layout) + re.findall(r'label: "([^"]+)"', layout)
    keys = {f"nav.{label.lower().replace(' ', '')}" for label in labels if label != "Profile"}
    for code in ("ms", "ja"):
        assert keys <= set(dictionary(code)), keys - set(dictionary(code))


def test_matrix_refers_to_real_challenges_and_covers_each_one() -> None:
    matrix = json.loads((WEB / "data" / "matrix.json").read_text(encoding="utf-8"))
    items = [item for group in matrix for item in group["items"]]
    ids = [item["id"] for item in items]
    assert len(ids) == len(set(ids))
    linked = {challenge for item in items for challenge in item["challenges"]}
    assert linked == set(challenges())
    assert all(item["simple"] and item["formula"] and item["name"] for item in items)


def test_every_challenge_has_a_picture() -> None:
    for challenge_id in challenges():
        assert (WEB / "assets" / "img" / f"{challenge_id}.svg").is_file(), challenge_id


@pytest.mark.parametrize("name", ["index.html", "assets/lang/ms.js", "assets/lang/ja.js", "roadmap.html"])
def test_stated_challenge_count_is_right(name: str) -> None:
    text = (WEB / name).read_text(encoding="utf-8")
    count = len(challenges())
    words = {10: "Ten", 12: "Twelve"}
    stated = re.findall(r"(\d+) (?:challenges|cabaran)|チャレンジ(\d+)種", text)
    assert all(int(a or b) == count for a, b in stated)
    assert stated or f"{words.get(count, count)} challenges" in text


def test_checkout_never_asks_for_payment_secrets() -> None:
    sources = [(WEB / "checkout.html"), (WEB / "assets" / "checkout.js")]
    text = " ".join(path.read_text(encoding="utf-8") for path in sources)
    assert not re.search(r'type: ?"password"|type="password"|cc-number|cardnumber|\bcvv\b', text, re.IGNORECASE)


def test_easter_egg_guide_matches_the_developer_notes() -> None:
    code = (WEB / "assets" / "eggs.js").read_text(encoding="utf-8")
    notes = (WEB.parent / "docs" / "EASTER_EGGS.md").read_text(encoding="utf-8")
    guide = re.findall(r'\{ name: "([^"]+)", how: "([^"]+)", where: "([^"]+)", difficulty: "([^"]+)" \}', code)
    assert len(guide) >= 5
    for row in guide:
        assert "| " + " | ".join(row) + " |" in notes, row


def test_news_is_newest_first_and_complete() -> None:
    news = json.loads((WEB / "data" / "news.json").read_text(encoding="utf-8"))
    dates = [entry["date"] for entry in news]
    assert dates == sorted(dates, reverse=True)
    assert all(entry["title"] and entry["items"] for entry in news)
