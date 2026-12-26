-- Each device that leaves an address gets a random token, and only that token takes its own entry out again, so nobody
-- can remove someone else's address. token_hash is SHA-256 of it; '' for addresses from before there were tokens.
CREATE TABLE notify_requests (
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (email, token_hash)
);
INSERT INTO notify_requests (email, token_hash, created_at) SELECT email, '', created_at FROM notify_emails;
DROP TABLE notify_emails;
