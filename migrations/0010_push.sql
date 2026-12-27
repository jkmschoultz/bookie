-- Notifications (web push). One row per signed-in device that turned them on: the address its browser gave it to be
-- reached at, and the keys messages to it are encrypted with. It belongs to the device's session, so signing out (here,
-- or everywhere by changing the password) stops them at once.
CREATE TABLE push_subscriptions (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL, -- the browser's public key, base64url
  auth TEXT NOT NULL, -- the browser's shared secret, base64url
  updated_at INTEGER NOT NULL
);
CREATE INDEX push_subscriptions_user ON push_subscriptions(user_id);

-- The kinds of notification someone has turned off, as a JSON list (NOTIFICATION_KINDS in shared/notifications.ts), for
-- all their devices. Null: none.
ALTER TABLE users ADD COLUMN notify_off TEXT;
