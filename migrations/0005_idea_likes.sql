-- How many people would like each idea in "What's to come" (ids in shared/ideas.ts). Only a count: nothing says who.
CREATE TABLE idea_likes (
  idea TEXT PRIMARY KEY,
  likes INTEGER NOT NULL DEFAULT 0
);
