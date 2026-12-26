-- Book clubs: a few people reading one book at a time. Members needn't be friends, so a club shows them each other's
-- names and, for those who share it, where they stand with the club's books. Never the rest of anyone's shelf.
CREATE TABLE clubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  -- Picks the current book and can remove people. Passes to the longest-standing member if they leave.
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The one invite link that works right now, if any: anyone with an account who opens it can join until it expires.
  invite_code TEXT UNIQUE,
  invite_expires_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX clubs_owner ON clubs(owner_id);

-- 'invited' until they accept a friend's invitation; joining by link goes straight to 'joined'. Declining or leaving
-- deletes the row. share: whether the others see this member's status and rating for the club's books.
CREATE TABLE club_members (
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('invited', 'joined')),
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  share INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  joined_at INTEGER,
  PRIMARY KEY (club_id, user_id)
);
CREATE INDEX club_members_user ON club_members(user_id, status);

-- The club's own copy of each book's details (data, as JSON), apart from anyone's library. One is current at a time.
CREATE TABLE club_books (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  -- Title and first author, tidied (duplicateKey in shared/books.ts), so a club has each book once.
  match_key TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'suggested' CHECK (state IN ('suggested', 'current', 'past')),
  suggested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  -- YYYY-MM-DD: when the club meets about it.
  meet_on TEXT,
  created_at INTEGER NOT NULL,
  picked_at INTEGER,
  UNIQUE (club_id, match_key)
);
CREATE UNIQUE INDEX club_books_current ON club_books(club_id) WHERE state = 'current';
