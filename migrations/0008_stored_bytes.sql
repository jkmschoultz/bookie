-- About how much each account's books take up (text length, plus 100 a row), kept up to date by sync, so one account
-- can't fill the database (MAX_STORED in server/routes/sync.ts).
ALTER TABLE users ADD COLUMN stored_bytes INTEGER NOT NULL DEFAULT 0;
UPDATE users SET stored_bytes = (SELECT COALESCE(SUM(100 + length(data) + length(private_data)), 0) FROM books WHERE user_id = users.id);
