-- The append-only ledger. Matches the table api/admin.py creates in local SQLite.
CREATE TABLE IF NOT EXISTS ledger (
    seq INTEGER PRIMARY KEY, time TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
    prev_hash TEXT NOT NULL, hash TEXT NOT NULL
);
