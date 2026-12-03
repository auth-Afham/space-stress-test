"""Owner-only administration: an append-only ledger, leads, community posts, service status and logs.

Protected by one shared key (ADMIN_KEY). Every change is a new ledger entry; nothing is edited.
Entries are chained with SHA-256, so an edit to an old entry is detected. This is tamper-EVIDENCE
against casual changes only: someone who can write the database can rebuild the whole chain, so
keep a copy of the latest hash elsewhere. One shared key cannot show WHO did something, so this
does not provide non-repudiation.
"""

import hashlib
import json
import os
import platform
import re
import secrets
import sqlite3
import time
from collections import deque
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from api import d1

ROOT = Path(__file__).resolve().parent.parent
MIN_KEY_LENGTH = 12
FAILURE_LIMIT, FAILURE_WINDOW_s = 5, 60
MAX_LOG_ROWS = 2000
WRITE_ATTEMPTS = 5
GENESIS = "0" * 64
SERVICES = {"job-queue": "Job queue", "solver-workers": "Solver workers", "result-storage": "Result storage"}
SERVICE_STATES = ("operational", "degraded", "down", "maintenance")
LEAD_STATES = ("new", "contacted", "quoted", "won", "lost")
PERSONAL = re.compile(r"@|\d[\d\s-]{6,}\d")  # an email address or a long number such as a phone
# Public posts may mention dates and figures, so they refuse only addresses and phone-length numbers.
EMAIL_OR_PHONE = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d(?:[\s-]?\d){8,}")
ISO_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")

failures: deque[float] = deque()
router = APIRouter(prefix="/api")


def database_path() -> Path:
    return Path(os.environ.get("ADMIN_DB") or ROOT / "private" / "admin.db")


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=5, isolation_level=None)
    connection.row_factory = sqlite3.Row
    try:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS ledger (
                seq INTEGER PRIMARY KEY, time TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL,
                idempotency_key TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
                prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS requests (
                id INTEGER PRIMARY KEY, time TEXT NOT NULL, method TEXT NOT NULL, path TEXT NOT NULL,
                status INTEGER NOT NULL, ms REAL NOT NULL);
            """
        )
        yield connection
    finally:
        connection.close()


@contextmanager
def ledger_database() -> Iterator[sqlite3.Connection | d1.Connection]:
    """Where the ledger lives: Cloudflare D1 when configured, otherwise the local SQLite file.

    The request log always stays local. It is disposable, and sending every request to D1 would
    slow the whole API down.
    """
    try:
        if d1.configured():
            yield d1.Connection()
        else:
            with database() as connection:
                yield connection
    except d1.Unavailable as error:
        print(f"ledger unavailable: {error}")
        raise HTTPException(503, "the ledger database is unavailable") from error


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def digest(value: object) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def entry_hash(row: dict) -> str:
    return digest([row[name] for name in ("seq", "time", "kind", "data", "idempotency_key", "request_hash", "prev_hash")])


def entry_view(row: sqlite3.Row) -> dict:
    return {**dict(row), "data": json.loads(row["data"])}


def append(kind: str, request: dict, key: str, build: Callable[[list[dict]], dict]) -> dict:
    """Add one entry. The same key with the same request returns the first result again.

    `build` receives the existing entries and returns the data to record; it runs inside the
    write transaction, so numbering and checks can't race.
    """
    request_hash = digest([kind, request])
    for _ in range(WRITE_ATTEMPTS):
        try:
            return write_entry(kind, request_hash, key, build)
        except sqlite3.IntegrityError:  # another writer took this number or key first (D1 only)
            continue
    raise HTTPException(503, "the ledger is busy; try again with the same idempotency key")


def write_entry(kind: str, request_hash: str, key: str, build: Callable[[list[dict]], dict]) -> dict:
    with ledger_database() as db:
        db.execute("BEGIN IMMEDIATE")  # D1 ignores this and relies on the unique columns instead
        try:
            existing = db.execute("SELECT * FROM ledger WHERE idempotency_key = ?", (key,)).fetchone()
            if existing:
                if existing["request_hash"] != request_hash:
                    raise HTTPException(409, "this idempotency key was already used for a different request")
                db.execute("COMMIT")
                return {"entry": entry_view(existing), "replayed": True}
            entries = [entry_view(r) for r in db.execute("SELECT * FROM ledger ORDER BY seq")]
            data = build(entries)
            row = {
                "seq": entries[-1]["seq"] + 1 if entries else 1,
                "time": now(),
                "kind": kind,
                "data": json.dumps(data, sort_keys=True),
                "idempotency_key": key,
                "request_hash": request_hash,
                "prev_hash": entries[-1]["hash"] if entries else GENESIS,
            }
            row["hash"] = entry_hash(row)
            db.execute(
                f"INSERT INTO ledger ({', '.join(row)}) VALUES ({', '.join('?' * len(row))})",
                tuple(row.values()),
            )
            db.execute("COMMIT")
        except BaseException:
            if db.in_transaction:
                db.execute("ROLLBACK")
            raise
    return {"entry": {**row, "data": data}, "replayed": False}


def ledger_entries() -> list[dict]:
    with ledger_database() as db:
        return [entry_view(r) for r in db.execute("SELECT * FROM ledger ORDER BY seq")]


def verify() -> dict:
    """Recompute the whole chain."""
    previous, expected = GENESIS, 1
    with ledger_database() as db:
        rows = [dict(r) for r in db.execute("SELECT * FROM ledger ORDER BY seq")]
    for row in rows:
        problem = None
        if row["seq"] != expected:
            problem = f"entry {expected} is missing"
        elif row["prev_hash"] != previous:
            problem = f"entry {row['seq']} does not link to the one before it"
        elif row["hash"] != entry_hash(row):
            problem = f"entry {row['seq']} was changed after it was written"
        if problem:
            return {"ok": False, "entries": len(rows), "head": previous, "problem": problem}
        previous, expected = row["hash"], expected + 1
    return {"ok": True, "entries": len(rows), "head": previous, "problem": None}


def leads(entries: list[dict]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for entry in entries:
        data = entry["data"]
        if entry["kind"] == "lead.created":
            found[data["tracking"]] = {**data, "status": "new", "created": entry["time"], "updated": entry["time"]}
        elif entry["kind"] == "lead.updated" and data["tracking"] in found:
            found[data["tracking"]].update(status=data["status"], updated=entry["time"])
    return found


def posts(entries: list[dict]) -> dict[str, dict]:
    """The latest version of each community post, rebuilt from the ledger."""
    found: dict[str, dict] = {}
    for entry in entries:
        if entry["kind"] not in ("post.created", "post.updated"):
            continue
        data = entry["data"]
        before = found.get(data["post"], {"created": entry["time"], "published": None})
        published = before["published"]
        if data["status"] == "published":
            published = published or entry["time"]  # editing keeps the first publication date
        found[data["post"]] = {**before, **data, "published": published, "updated": entry["time"]}
    return found


def service_states(entries: list[dict]) -> list[dict]:
    states = {key: {"id": key, "name": name, "status": "operational", "note": "", "updated": None}
              for key, name in SERVICES.items()}
    for entry in entries:
        if entry["kind"] == "service.status":
            data = entry["data"]
            states[data["service"]].update(status=data["status"], note=data["note"], updated=entry["time"])
    return list(states.values())


def log_request(method: str, path: str, status: int, ms: float) -> None:
    """Record a request without addresses, query strings or bodies."""
    try:
        with database() as db:
            db.execute(
                "INSERT INTO requests (time, method, path, status, ms) VALUES (?, ?, ?, ?, ?)",
                (now(), method[:10], path[:200], status, round(ms, 1)),
            )
            db.execute("DELETE FROM requests WHERE id <= (SELECT MAX(id) FROM requests) - ?", (MAX_LOG_ROWS,))
    except (sqlite3.Error, OSError) as error:  # logging must never break the site
        print(f"request log unavailable: {error}")


def require_admin(x_admin_key: Annotated[str, Header()] = "") -> None:
    expected = os.environ.get("ADMIN_KEY", "")
    if len(expected) < MIN_KEY_LENGTH:
        raise HTTPException(503, f"admin is switched off: set ADMIN_KEY to at least {MIN_KEY_LENGTH} characters")
    cutoff = time.monotonic() - FAILURE_WINDOW_s
    while failures and failures[0] < cutoff:
        failures.popleft()
    if len(failures) >= FAILURE_LIMIT:
        raise HTTPException(429, "too many wrong keys; wait a minute")
    if not secrets.compare_digest(x_admin_key.encode(), expected.encode()):
        failures.append(time.monotonic())
        raise HTTPException(401, "wrong admin key")


Admin = [Depends(require_admin)]
IdempotencyKey = Annotated[str, Header(min_length=8, max_length=100)]
ShortText = Annotated[str, Field(min_length=1, max_length=500)]


def no_personal_data(value: str) -> str:
    if PERSONAL.search(value):
        raise ValueError("don't record email addresses or phone numbers here")
    return value.strip()


class Note(BaseModel):
    text: ShortText
    corrects: Annotated[int, Field(ge=1)] | None = None
    _clean = field_validator("text")(no_personal_data)


class NewLead(BaseModel):
    organisation: Annotated[str, Field(min_length=2, max_length=60)]
    source: Literal["website", "event", "referral", "other"] = "website"
    _clean = field_validator("organisation")(no_personal_data)


class LeadUpdate(BaseModel):
    status: Literal["new", "contacted", "quoted", "won", "lost"]
    note: Annotated[str, Field(max_length=200)] = ""
    _clean = field_validator("note")(no_personal_data)


class ServiceUpdate(BaseModel):
    status: Literal["operational", "degraded", "down", "maintenance"]
    note: Annotated[str, Field(max_length=200)] = ""
    _clean = field_validator("note")(no_personal_data)


def no_contact_details(value: str) -> str:
    if EMAIL_OR_PHONE.search(ISO_DATE.sub(" ", value)):
        raise ValueError("don't publish email addresses or phone numbers")
    return value.strip()


class Post(BaseModel):
    title: Annotated[str, Field(min_length=3, max_length=120)]
    body: Annotated[str, Field(min_length=1, max_length=4000)]
    tag: Literal["update", "milestone", "question", "thanks"] = "update"
    status: Literal["draft", "published", "archived"] = "draft"
    _clean = field_validator("title", "body")(no_contact_details)


@router.get("/posts")
def public_posts() -> dict:
    """Public. Only published posts, newest first."""
    shown = [p for p in posts(ledger_entries()).values() if p["status"] == "published"]
    shown.sort(key=lambda p: (p["published"], p["post"]), reverse=True)
    names = ("post", "title", "body", "tag", "published", "updated")
    return {"posts": [{name: p[name] for name in names} for p in shown]}


@router.get("/admin/posts", dependencies=Admin)
def read_posts() -> dict:
    return {"posts": sorted(posts(ledger_entries()).values(), key=lambda p: p["post"], reverse=True)}


@router.post("/admin/posts", dependencies=Admin)
def add_post(body: Post, idempotency_key: IdempotencyKey) -> dict:
    def build(entries: list[dict]) -> dict:
        return {**body.model_dump(), "post": f"POST-{len(posts(entries)) + 1:04d}"}

    return append("post.created", body.model_dump(), idempotency_key, build)


@router.post("/admin/posts/{post}", dependencies=Admin)
def update_post(post: str, body: Post, idempotency_key: IdempotencyKey) -> dict:
    def build(entries: list[dict]) -> dict:
        if post not in posts(entries):
            raise HTTPException(404, "no post with that number")
        return {"post": post, **body.model_dump()}

    return append("post.updated", {"post": post, **body.model_dump()}, idempotency_key, build)


@router.get("/status")
def public_status() -> dict:
    """Public. These services are simulated; their states are set by the owner."""
    return {"simulated": True, "services": service_states(ledger_entries())}


@router.get("/admin/overview", dependencies=Admin)
def overview() -> dict:
    entries = ledger_entries()
    counts = {state: 0 for state in LEAD_STATES}
    for lead in leads(entries).values():
        counts[lead["status"]] += 1
    with database() as db:
        by_day = [dict(r) for r in db.execute(
            "SELECT substr(time, 1, 10) AS day, COUNT(*) AS total, SUM(status >= 400) AS errors "
            "FROM requests GROUP BY day ORDER BY day DESC LIMIT 14")]
        failed = db.execute("SELECT COUNT(*) FROM requests WHERE status = 401 AND path LIKE '/api/admin%'").fetchone()[0]
    return {"ledger": verify(), "leads": counts, "requests_by_day": by_day[::-1], "failed_admin_sign_ins": failed}


@router.get("/admin/ledger", dependencies=Admin)
def read_ledger(limit: Annotated[int, Query(ge=1, le=500)] = 100) -> dict:
    return {"verification": verify(), "entries": ledger_entries()[::-1][:limit]}


@router.post("/admin/ledger", dependencies=Admin)
def add_note(body: Note, idempotency_key: IdempotencyKey) -> dict:
    def build(entries: list[dict]) -> dict:
        if body.corrects and body.corrects not in {e["seq"] for e in entries}:
            raise HTTPException(404, f"there is no entry {body.corrects} to correct")
        return body.model_dump()

    return append("correction" if body.corrects else "note", body.model_dump(), idempotency_key, build)


@router.get("/admin/leads", dependencies=Admin)
def read_leads() -> dict:
    return {"leads": sorted(leads(ledger_entries()).values(), key=lambda lead: lead["tracking"], reverse=True)}


@router.post("/admin/leads", dependencies=Admin)
def add_lead(body: NewLead, idempotency_key: IdempotencyKey) -> dict:
    def build(entries: list[dict]) -> dict:
        number = len(leads(entries)) + 1
        return {**body.model_dump(), "tracking": f"LEAD-{datetime.now(UTC).year}-{number:04d}"}

    return append("lead.created", body.model_dump(), idempotency_key, build)


@router.post("/admin/leads/{tracking}", dependencies=Admin)
def update_lead(tracking: str, body: LeadUpdate, idempotency_key: IdempotencyKey) -> dict:
    def build(entries: list[dict]) -> dict:
        if tracking not in leads(entries):
            raise HTTPException(404, "no lead with that tracking number")
        return {"tracking": tracking, **body.model_dump()}

    return append("lead.updated", {"tracking": tracking, **body.model_dump()}, idempotency_key, build)


@router.post("/admin/services/{service}", dependencies=Admin)
def set_service(service: str, body: ServiceUpdate, idempotency_key: IdempotencyKey) -> dict:
    if service not in SERVICES:
        raise HTTPException(404, "unknown service")
    data = {"service": service, **body.model_dump()}
    return append("service.status", data, idempotency_key, lambda _entries: data)


@router.get("/admin/logs", dependencies=Admin)
def read_logs(limit: Annotated[int, Query(ge=1, le=500)] = 100, errors_only: bool = False) -> dict:
    where = "WHERE status >= 400" if errors_only else ""
    with database() as db:
        rows = db.execute(f"SELECT time, method, path, status, ms FROM requests {where} ORDER BY id DESC LIMIT ?", (limit,))
        return {"requests": [dict(r) for r in rows]}


@router.get("/admin/system", dependencies=Admin)
def system() -> dict:
    path = database_path()
    return {
        "python": platform.python_version(),
        "database_kB": round(path.stat().st_size / 1024, 1) if path.exists() else 0,
        "ledger_storage": "Cloudflare D1" if os.environ.get("D1_DATABASE_ID") else "local SQLite file",
        "report_api_key_set": bool(os.environ.get("API_KEY")),
        "language_model_key_set": bool(os.environ.get("GEMINI_API_KEY")),
    }
