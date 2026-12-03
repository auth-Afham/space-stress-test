"""A small client for Cloudflare D1 over its HTTP API, shaped like the part of sqlite3 the ledger uses.

D1 is used when CF_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN are all set; otherwise the ledger
stays in a local SQLite file. Each statement is its own request, so there are no interactive
transactions. The ledger stays correct because `seq` and `idempotency_key` are unique: when two
writers race, one insert fails with IntegrityError and the caller reads again and retries.
"""

import json
import os
import sqlite3
import urllib.error
import urllib.request
from collections.abc import Callable, Sequence

API = "https://api.cloudflare.com/client/v4"
SETTINGS = ("CF_ACCOUNT_ID", "D1_DATABASE_ID", "D1_API_TOKEN")
TRANSACTION_WORDS = ("BEGIN", "COMMIT", "ROLLBACK")

Transport = Callable[[str, dict, dict], tuple[int, bytes]]


class Unavailable(Exception):
    """D1 could not be reached, refused the request, or is only partly configured."""


def configured() -> bool:
    present = [name for name in SETTINGS if os.environ.get(name)]
    if present and len(present) < len(SETTINGS):
        # Falling back to the temporary local file here would lose entries without anyone noticing.
        raise Unavailable(f"D1 is partly configured: also set {', '.join(n for n in SETTINGS if n not in present)}")
    return bool(present)


def send(url: str, body: dict, headers: dict) -> tuple[int, bytes]:
    request = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()
    except (urllib.error.URLError, TimeoutError) as error:
        raise Unavailable(f"D1 could not be reached: {error}") from error


class Result:
    def __init__(self, rows: list[dict]):
        self.rows = rows

    def fetchone(self) -> dict | None:
        return self.rows[0] if self.rows else None

    def fetchall(self) -> list[dict]:
        return self.rows

    def __iter__(self):
        return iter(self.rows)


class Connection:
    in_transaction = False

    def __init__(self, transport: Transport | None = None):
        account, database, token = (os.environ[name] for name in SETTINGS)
        self.url = f"{API}/accounts/{account}/d1/database/{database}/query"
        self.headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        self.transport = transport or send

    def execute(self, sql: str, params: Sequence[object] = ()) -> Result:
        if sql.split(None, 1)[0].upper() in TRANSACTION_WORDS:
            return Result([])
        body = {"sql": sql, "params": [str(value) for value in params]}
        status, raw = self.transport(self.url, body, self.headers)
        try:
            reply = json.loads(raw)
        except ValueError:
            raise Unavailable(f"D1 gave an unreadable reply (HTTP {status})") from None
        if status != 200 or not reply.get("success"):
            messages = "; ".join(str(e.get("message", "")) for e in reply.get("errors") or [])
            if "constraint" in messages.lower():
                raise sqlite3.IntegrityError(messages)
            raise Unavailable(f"D1 refused the request (HTTP {status}): {messages[:200]}")
        return Result(reply["result"][0]["results"])
