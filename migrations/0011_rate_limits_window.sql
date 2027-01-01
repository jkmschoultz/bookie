-- Speeds up rate-limit cleanup in sweep() without a full table scan.
CREATE INDEX IF NOT EXISTS rate_limits_window ON rate_limits(window_start);
