-- Friends: everyone gets a short shareable code; following is one-way, like most learning apps.
ALTER TABLE users ADD COLUMN IF NOT EXISTS friend_code text;
CREATE UNIQUE INDEX IF NOT EXISTS users_friend_code ON users (friend_code);

CREATE TABLE IF NOT EXISTS follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX IF NOT EXISTS follows_followee ON follows (followee_id);

-- Daily challenge bonus lookups.
CREATE INDEX IF NOT EXISTS xp_events_user_source ON xp_events (user_id, source, created_at DESC);
