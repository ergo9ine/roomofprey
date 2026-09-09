-- Account IDs are supplied by Sites dispatch, never by the save payload.
CREATE TABLE save_accounts (
  user_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE save_entries (
  user_id TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, storage_key),
  FOREIGN KEY (user_id) REFERENCES save_accounts(user_id) ON DELETE CASCADE
);
