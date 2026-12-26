-- Addresses people left in "What's to come" to hear about new features. Not tied to an account.
CREATE TABLE notify_emails (
  email TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
