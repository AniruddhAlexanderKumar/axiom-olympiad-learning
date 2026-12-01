import { query, queryOne } from './db.js';
import { getContent } from './content.js';
import { getStats, masteredSkills } from './progress.js';

export type BadgeCategory = 'learn' | 'habit' | 'compete' | 'social';

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: BadgeCategory;
  /** How many of the metric are needed. */
  target: number;
  metric: Metric;
}

type Metric =
  | 'lessons'
  | 'perfectLessons'
  | 'masteredUnits'
  | 'allUnits'
  | 'testOuts'
  | 'bugFixes'
  | 'bestStreak'
  | 'dailies'
  | 'xp'
  | 'solved'
  | 'bronze'
  | 'mocks'
  | 'following';

export const BADGES: BadgeDefinition[] = [
  { id: 'first-lesson', title: 'First Steps', description: 'Finish your first lesson.', icon: '🚀', category: 'learn', target: 1, metric: 'lessons' },
  { id: 'lessons-10', title: 'Bookworm', description: 'Finish 10 lessons.', icon: '📚', category: 'learn', target: 10, metric: 'lessons' },
  { id: 'perfect-lesson', title: 'Flawless', description: 'Finish a lesson with no mistakes.', icon: '💎', category: 'learn', target: 1, metric: 'perfectLessons' },
  { id: 'perfect-5', title: 'Precision', description: 'Finish five lessons with no mistakes.', icon: '🎯', category: 'learn', target: 5, metric: 'perfectLessons' },
  { id: 'unit-mastered', title: 'Unit Master', description: 'Finish all three lessons in a unit.', icon: '👑', category: 'learn', target: 1, metric: 'masteredUnits' },
  { id: 'all-units', title: 'Graduate', description: 'Master every unit on the Python path.', icon: '🎓', category: 'learn', target: 1, metric: 'allUnits' },
  { id: 'jump-ahead', title: 'Skipper', description: 'Pass a jump-ahead test.', icon: '⏩', category: 'learn', target: 1, metric: 'testOuts' },
  { id: 'bug-hunter', title: 'Bug Hunter', description: 'Fix five bugs correctly.', icon: '🐞', category: 'learn', target: 5, metric: 'bugFixes' },
  { id: 'streak-7', title: '7-Day Streak', description: 'Practice seven days in a row.', icon: '🔥', category: 'habit', target: 7, metric: 'bestStreak' },
  { id: 'streak-30', title: '30-Day Streak', description: 'Practice thirty days in a row.', icon: '🌋', category: 'habit', target: 30, metric: 'bestStreak' },
  { id: 'daily-1', title: 'Daily Dose', description: 'Complete a daily challenge.', icon: '☀️', category: 'habit', target: 1, metric: 'dailies' },
  { id: 'daily-7', title: 'Regular', description: 'Complete seven daily challenges.', icon: '🗓️', category: 'habit', target: 7, metric: 'dailies' },
  { id: 'xp-250', title: 'Warming Up', description: 'Earn 250 XP.', icon: '⚡', category: 'habit', target: 250, metric: 'xp' },
  { id: 'xp-1000', title: 'Thousand Club', description: 'Earn 1,000 XP.', icon: '🏅', category: 'habit', target: 1000, metric: 'xp' },
  { id: 'first-solve', title: 'Accepted!', description: 'Solve your first contest problem.', icon: '✅', category: 'compete', target: 1, metric: 'solved' },
  { id: 'bronze-cleared', title: 'Bronze Cleared', description: 'Solve every USACO Bronze problem.', icon: '🥉', category: 'compete', target: 1, metric: 'bronze' },
  { id: 'first-mock', title: 'First Mock Contest', description: 'Finish a timed mock contest.', icon: '⏱️', category: 'compete', target: 1, metric: 'mocks' },
  { id: 'first-friend', title: 'Better Together', description: 'Follow a friend.', icon: '🤝', category: 'social', target: 1, metric: 'following' },
];

/** Turn badge ids into the titles players see. */
export function badgeTitles(ids: string[]): string[] {
  return ids.map((id) => BADGES.find((badge) => badge.id === id)?.title ?? id);
}

interface EarnedRow {
  badge_id: string;
  earned_at: string;
}

async function count(sql: string, params: unknown[]): Promise<number> {
  const row = await queryOne<{ count: number }>(sql, params);
  return Number(row?.count ?? 0);
}

/** Everything the badges measure, in one pass. */
export async function badgeMetrics(userId: string): Promise<Record<Metric, number>> {
  const content = await getContent();
  const stats = await getStats(userId);

  const correctAttempts = await query<{ challenge_id: string }>(
    'SELECT DISTINCT challenge_id FROM challenge_attempts WHERE user_id = $1 AND correct = true',
    [userId],
  );
  const bugFixes = correctAttempts.filter((row) => content.challenges.get(row.challenge_id)?.challenge.type === 'bug').length;

  const solvedRows = await query<{ problem_id: string }>(
    'SELECT problem_id FROM problem_progress WHERE user_id = $1 AND solved = true',
    [userId],
  );
  const solvedIds = new Set(solvedRows.map((row) => row.problem_id));
  const bronze = content.competeTracks.find((track) => track.id === 'usaco')?.problems.filter((problem) => problem.tier === 'bronze') ?? [];

  const mastered = await masteredSkills(userId);
  const totalSkills = content.learnTracks.reduce((sum, track) => sum + track.skills.length, 0);

  return {
    lessons: await count('SELECT COUNT(*)::int AS count FROM lesson_completions WHERE user_id = $1', [userId]),
    perfectLessons: await count(
      'SELECT COUNT(*)::int AS count FROM lesson_completions WHERE user_id = $1 AND accuracy >= 0.999',
      [userId],
    ),
    masteredUnits: mastered.size,
    allUnits: totalSkills > 0 && mastered.size >= totalSkills ? 1 : 0,
    testOuts: await count("SELECT COUNT(*)::int AS count FROM xp_events WHERE user_id = $1 AND source = 'test-out'", [userId]),
    bugFixes,
    bestStreak: Math.max(stats.streak, stats.longestStreak),
    dailies: await count("SELECT COUNT(*)::int AS count FROM xp_events WHERE user_id = $1 AND source = 'daily-bonus'", [userId]),
    xp: stats.xp,
    solved: solvedIds.size,
    bronze: bronze.length > 0 && bronze.every((problem) => solvedIds.has(problem.id)) ? 1 : 0,
    mocks: await count('SELECT COUNT(*)::int AS count FROM contest_entries WHERE user_id = $1 AND finished_at IS NOT NULL', [
      userId,
    ]),
    following: await count('SELECT COUNT(*)::int AS count FROM follows WHERE follower_id = $1', [userId]),
  };
}

export async function evaluateBadges(userId: string): Promise<string[]> {
  const metrics = await badgeMetrics(userId);
  const awarded: string[] = [];
  for (const badge of BADGES) {
    if (metrics[badge.metric] < badge.target) continue;
    const inserted = await queryOne<{ badge_id: string }>(
      'INSERT INTO user_badges (user_id, badge_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING badge_id',
      [userId, badge.id],
    );
    if (inserted) awarded.push(badge.id);
  }
  return awarded;
}

export async function evaluateBadgesSafe(userId: string): Promise<string[]> {
  try {
    return await evaluateBadges(userId);
  } catch (error) {
    console.error('[badges] evaluation failed', error);
    return [];
  }
}

export async function badgeCatalog(userId: string) {
  await evaluateBadges(userId);
  const metrics = await badgeMetrics(userId);
  const rows = await query<EarnedRow>('SELECT badge_id, earned_at FROM user_badges WHERE user_id = $1', [userId]);
  const earned = new Map(rows.map((row) => [row.badge_id, row.earned_at]));
  return BADGES.map(({ metric, ...badge }) => ({
    ...badge,
    earned: earned.has(badge.id),
    earnedAt: earned.get(badge.id) ?? null,
    progress: Math.min(badge.target, metrics[metric]),
  }));
}
