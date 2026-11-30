-- A race starts when the second player joins; only solves after that count.
ALTER TABLE friend_challenges ADD COLUMN IF NOT EXISTS joined_at timestamptz;
ALTER TABLE friend_challenges ADD COLUMN IF NOT EXISTS won_at timestamptz;
CREATE INDEX IF NOT EXISTS friend_challenges_problem ON friend_challenges (problem_id) WHERE winner_id IS NULL;
