CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  idea_rating TEXT NOT NULL CHECK (idea_rating IN ('great', 'ok', 'unclear')),
  try_intent TEXT NOT NULL CHECK (try_intent IN ('yes', 'later', 'no')),
  concern TEXT CHECK (concern IS NULL OR length(concern) <= 1000),
  email TEXT CHECK (email IS NULL OR length(email) <= 254),
  created_at TEXT NOT NULL
);
