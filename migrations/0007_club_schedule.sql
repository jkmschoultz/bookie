-- How often a club meets, as JSON (MeetingSchedule in shared/meetings.ts); null when it only has dates picked by hand,
-- which stay with the book (club_books.meet_on) and win over this.
ALTER TABLE clubs ADD COLUMN schedule TEXT;
