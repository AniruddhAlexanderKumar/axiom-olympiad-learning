import type { Response } from 'express';
import { queryOne } from './db.js';

const WINDOW_SECONDS = 60;
const MAX_RUNS = 12;

/** A single per-user limit across all code execution routes and server instances. */
export async function allowJudgeRun(userId: string, res: Response): Promise<boolean> {
  const allowed = await queryOne(
    `INSERT INTO judge_rate_limits (user_id, window_started_at, request_count) VALUES ($1, now(), 1)
     ON CONFLICT (user_id) DO UPDATE
       SET request_count = CASE
         WHEN judge_rate_limits.window_started_at <= now() - ($2 * interval '1 second') THEN 1
         ELSE judge_rate_limits.request_count + 1
       END,
       window_started_at = CASE
         WHEN judge_rate_limits.window_started_at <= now() - ($2 * interval '1 second') THEN now()
         ELSE judge_rate_limits.window_started_at
       END
     WHERE judge_rate_limits.request_count < $3
        OR judge_rate_limits.window_started_at <= now() - ($2 * interval '1 second')
     RETURNING request_count`,
    [userId, WINDOW_SECONDS, MAX_RUNS],
  );
  if (allowed) return true;
  res.setHeader('Retry-After', String(WINDOW_SECONDS));
  res.status(429).json({ error: 'Too many code runs. Wait a minute and try again.' });
  return false;
}
