CREATE TABLE IF NOT EXISTS judge_rate_limits (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  request_count int NOT NULL
);
