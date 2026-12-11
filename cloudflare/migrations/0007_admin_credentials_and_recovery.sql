CREATE TABLE admin_credentials (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  recovery_email TEXT NOT NULL,
  recovery_email_verified INTEGER NOT NULL DEFAULT 0 CHECK (recovery_email_verified IN (0, 1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE admin_recovery_tokens (
  token_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'password_reset')),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX admin_recovery_tokens_expiry ON admin_recovery_tokens(expires_at);
