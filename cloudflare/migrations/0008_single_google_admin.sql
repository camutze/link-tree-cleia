CREATE TABLE admin_google_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  linked_at INTEGER NOT NULL
);
