import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { currentUser, requireAuth } from '../auth.js';
import { badgeTitles, evaluateBadgesSafe } from '../badges.js';
import { query, queryOne } from '../db.js';
import { HttpError, rateLimit, wrap } from '../http.js';
import { levelFor, weekStart } from '../progress.js';

export const socialRouter = Router();

// No 0/O or 1/I/L, so codes survive being read aloud or typed from a screenshot.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_FOLLOWING = 100;

function makeCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/** Returns the user's friend code, creating one the first time. */
export async function friendCodeFor(userId: string): Promise<string> {
  const existing = await queryOne<{ friend_code: string | null }>('SELECT friend_code FROM users WHERE id = $1', [userId]);
  if (existing?.friend_code) return existing.friend_code;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeCode();
    try {
      const row = await queryOne<{ friend_code: string }>(
        'UPDATE users SET friend_code = COALESCE(friend_code, $2) WHERE id = $1 RETURNING friend_code',
        [userId, code],
      );
      if (row?.friend_code) return row.friend_code;
    } catch {
      // Unique clash with someone else's code: try another.
    }
  }
  throw new HttpError(500, 'Could not create a friend code. Please try again.');
}

export function normalizeCode(raw: unknown): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

interface FriendRow {
  id: string;
  display_name: string;
  xp: number;
  streak: number;
  league_tier: string;
  last_active_on: string | Date | null;
  weekly_xp: number;
  follows_you: boolean;
  you_follow: boolean;
}

async function people(viewerId: string, ids: string[]): Promise<FriendRow[]> {
  if (ids.length === 0) return [];
  return query<FriendRow>(
    `SELECT u.id, u.display_name, s.xp, s.streak, s.league_tier, s.last_active_on,
            COALESCE((SELECT SUM(e.amount) FROM xp_events e WHERE e.user_id = u.id AND e.created_at >= $3), 0)::int AS weekly_xp,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.followee_id = $1) AS follows_you,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.followee_id = u.id) AS you_follow
       FROM users u JOIN user_stats s ON s.user_id = u.id
      WHERE u.id = ANY($2::uuid[])`,
    [viewerId, ids, `${weekStart()}T00:00:00Z`],
  );
}

function isoDay(value: string | Date | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function publicPerson(row: FriendRow, viewerId: string) {
  const level = levelFor(Number(row.xp));
  return {
    id: row.id,
    name: row.display_name,
    xp: Number(row.xp),
    weeklyXp: Number(row.weekly_xp),
    streak: Number(row.streak),
    level: level.level,
    levelTitle: level.title,
    league: row.league_tier,
    lastActiveOn: isoDay(row.last_active_on),
    followsYou: Boolean(row.follows_you),
    youFollow: Boolean(row.you_follow),
    isYou: row.id === viewerId,
  };
}

socialRouter.get(
  '/friends',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const code = await friendCodeFor(user.id);
    const following = await query<{ followee_id: string }>(
      'SELECT followee_id FROM follows WHERE follower_id = $1 ORDER BY created_at DESC',
      [user.id],
    );
    const followers = await query<{ follower_id: string }>(
      'SELECT follower_id FROM follows WHERE followee_id = $1 ORDER BY created_at DESC LIMIT 50',
      [user.id],
    );
    const followingIds = following.map((row) => row.followee_id);
    const rows = await people(user.id, [...new Set([user.id, ...followingIds, ...followers.map((row) => row.follower_id)])]);
    const byId = new Map(rows.map((row) => [row.id, publicPerson(row, user.id)]));
    const leaderboard = [user.id, ...followingIds]
      .map((id) => byId.get(id))
      .filter((person): person is NonNullable<typeof person> => Boolean(person))
      .sort((a, b) => b.weeklyXp - a.weeklyXp || b.xp - a.xp || a.name.localeCompare(b.name))
      .map((person, index) => ({ ...person, rank: index + 1 }));
    res.json({
      code,
      following: followingIds.map((id) => byId.get(id)).filter(Boolean),
      // People who follow you but you do not follow back yet.
      suggestions: followers
        .map((row) => byId.get(row.follower_id))
        .filter((person) => person && !person.youFollow)
        .slice(0, 10),
      followersCount: followers.length,
      leaderboard,
      weekStart: weekStart(),
    });
  }),
);

socialRouter.post(
  '/friends',
  requireAuth,
  rateLimit({ windowMs: 60_000, max: 20, message: 'Too many friend requests. Try again in a minute.' }),
  wrap(async (req, res) => {
    const user = currentUser(req);
    const code = normalizeCode(req.body?.code);
    if (code.length < 4) throw new HttpError(400, 'Enter your friend’s code.');
    const target = await queryOne<{ id: string; display_name: string }>(
      'SELECT id, display_name FROM users WHERE friend_code = $1',
      [code],
    );
    if (!target) throw new HttpError(404, 'No one has that friend code. Check it and try again.');
    if (target.id === user.id) throw new HttpError(400, 'That is your own code. Share it with a friend instead!');
    const count = await queryOne<{ count: number }>('SELECT COUNT(*)::int AS count FROM follows WHERE follower_id = $1', [user.id]);
    if (Number(count?.count ?? 0) >= MAX_FOLLOWING) throw new HttpError(409, `You can follow up to ${MAX_FOLLOWING} friends.`);
    const inserted = await queryOne<{ followee_id: string }>(
      `INSERT INTO follows (follower_id, followee_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING RETURNING followee_id`,
      [user.id, target.id],
    );
    const newBadges = badgeTitles(await evaluateBadgesSafe(user.id));
    const [row] = await people(user.id, [target.id]);
    res.status(inserted ? 201 : 200).json({
      friend: row ? publicPerson(row, user.id) : { id: target.id, name: target.display_name },
      alreadyFollowing: !inserted,
      newBadges,
    });
  }),
);

/** Follow back someone who already follows you. Without a code, this is the only way to follow by id. */
socialRouter.post(
  '/friends/follow-back/:userId',
  requireAuth,
  rateLimit({ windowMs: 60_000, max: 20, message: 'Too many friend requests. Try again in a minute.' }),
  wrap(async (req, res) => {
    const user = currentUser(req);
    const id = String(req.params.userId);
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'That is not a valid friend.');
    const followsYou = await queryOne<{ follower_id: string }>(
      'SELECT follower_id FROM follows WHERE follower_id = $1 AND followee_id = $2',
      [id, user.id],
    );
    if (!followsYou) throw new HttpError(403, 'You can only follow back people who follow you. Ask for their code.');
    await query('INSERT INTO follows (follower_id, followee_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, id]);
    const newBadges = badgeTitles(await evaluateBadgesSafe(user.id));
    res.status(201).json({ ok: true, newBadges });
  }),
);

socialRouter.delete(
  '/friends/:userId',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const id = String(req.params.userId);
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'That is not a valid friend.');
    await query('DELETE FROM follows WHERE follower_id = $1 AND followee_id = $2', [user.id, id]);
    res.json({ ok: true });
  }),
);
