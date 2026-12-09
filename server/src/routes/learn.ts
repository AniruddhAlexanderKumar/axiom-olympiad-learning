import { Router } from 'express';
import { currentUser, requireAuth } from '../auth.js';
import { getContent, type Challenge, type Lesson } from '../content.js';
import { query, queryOne } from '../db.js';
import { HttpError, wrap } from '../http.js';
import { badgeTitles, evaluateBadgesSafe } from '../badges.js';
import { challengeXp, gradeChallenge } from '../grade.js';
import { runTests } from '../judge0.js';
import { allowJudgeRun } from '../judge-limit.js';
import { publicChallenge } from '../serialize.js';
import {
  HEART_MAX,
  addXp,
  clearReview,
  completedLessonIds,
  getStats,
  grantHeart,
  levelFor,
  recordActivity,
  recordAttempt,
  reviewQueue,
  spendHeart,
  today,
} from '../progress.js';

export const learnRouter = Router();

const TYPE_RAMP: Record<string, number> = {
  mcq: 0,
  'true-false': 0,
  'word-bank': 1,
  match: 1,
  order: 2,
  'fill-blank': 2,
  bug: 3,
  frq: 4,
};

type SessionMode = 'lesson' | 'review' | 'practice' | 'test' | 'daily';

/** Test out: this many wrong answers ends the test. */
export const TEST_MAX_MISTAKES = 3;
const TEST_QUESTIONS = 8;
const PRACTICE_QUESTIONS = 8;
const TEST_OUT_XP = 30;
const DAILY_QUESTIONS = 5;
export const DAILY_BONUS_XP = 25;

interface SessionState {
  mode: SessionMode;
  lessonId: string;
  /** Practice and test-out sessions are tied to a skill. */
  skillId?: string;
  queue: string[];
  index: number;
  total: number;
  mistakes: number;
  xp: number;
  requeued: string[];
  /** Coding questions the learner skipped (e.g. while code execution was down). */
  skipped?: number;
  /** Test out only: whether the learner passed. */
  passed?: boolean;
}

export type LessonKind = 'core' | 'practice' | 'challenge';
export function lessonKind(index: number): LessonKind {
  return index === 0 ? 'core' : index === 1 ? 'practice' : 'challenge';
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/** Deterministic shuffle, so everyone's daily challenge stays the same all day. */
function seededShuffle<T>(items: T[], seedText: string): T[] {
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) seed = Math.imul(seed ^ seedText.charCodeAt(i), 16777619);
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/** Whether today's daily bonus is claimed, and how many days in a row it has been. */
export async function dailyStatus(userId: string): Promise<{ date: string; done: boolean; streak: number }> {
  const rows = await query<{ day: string }>(
    `SELECT DISTINCT to_char(created_at::date, 'YYYY-MM-DD') AS day FROM xp_events
      WHERE user_id = $1 AND source = 'daily-bonus' AND created_at >= CURRENT_DATE - interval '400 days'
      ORDER BY day DESC`,
    [userId],
  );
  const todayRow = await queryOne<{ day: string }>("SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS day");
  const date = todayRow?.day ?? today();
  const days = new Set(rows.map((row) => row.day));
  const done = days.has(date);
  let streak = 0;
  const cursor = new Date(`${date}T00:00:00Z`);
  if (!done) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { date, done, streak };
}

/** Today's daily questions: tap-style questions from finished lessons (or the first lesson for newcomers). */
async function dailyPool(userId: string): Promise<{ challenges: Challenge[]; skills: string[] }> {
  const content = await getContent();
  const completed = await completedLessonIds(userId);
  const track = content.learnTracks[0];
  let lessonIds = [...completed];
  if (lessonIds.length === 0 && track?.skills[0]?.lessons[0]) lessonIds = [track.skills[0].lessons[0]];
  const challenges = lessonIds
    .flatMap((lessonId) => content.lessons.get(lessonId)?.challenges ?? [])
    .filter((challenge) => challenge.type !== 'frq');
  const skillIds = new Set(lessonIds.map((lessonId) => content.lessons.get(lessonId)?.skillId).filter(Boolean));
  const skills = (track?.skills ?? []).filter((skill) => skillIds.has(skill.id)).map((skill) => skill.title);
  return { challenges, skills };
}

interface SessionRow {
  id: string;
  user_id: string;
  lesson_id: string;
  state: SessionState | string;
  hearts_lost: number;
  completed_at: string | null;
}

function parseState(row: SessionRow): SessionState {
  return typeof row.state === 'string' ? (JSON.parse(row.state) as SessionState) : row.state;
}

/**
 * The next lesson to suggest: the first unfinished lesson at or after the
 * learner's placement skill, falling back to anything earlier they skipped.
 */
export function nextLessonFor(
  completed: Set<string>,
  track: { skills: { id: string; lessons: string[] }[] },
  placementSkillId: string | null,
): { lessonId: string; skillId: string } | null {
  const placementIndex = Math.max(0, track.skills.findIndex((skill) => skill.id === placementSkillId));
  // Continue from the furthest unit reached (placement, a finished core lesson
  // or a test out); earlier unfinished lessons come after the rest.
  let frontier = placementIndex;
  track.skills.forEach((skill, index) => {
    if (skill.lessons[0] && completed.has(skill.lessons[0])) frontier = Math.max(frontier, index);
  });
  const ordered = [...track.skills.slice(frontier), ...track.skills.slice(0, frontier)];
  for (const skill of ordered) {
    for (const lessonId of skill.lessons) {
      if (!completed.has(lessonId)) return { lessonId, skillId: skill.id };
    }
  }
  return null;
}

interface UnlockUser {
  id: string;
  language: string;
  placementSkillId: string | null;
}

/**
 * A skill opens when it is the first skill, sits at or before the placement
 * result, or the previous skill has been learned (its core lesson finished).
 * Inside a skill, lessons open one after another.
 */
function skillOpen(
  track: { language: string; available: boolean; skills: { id: string; lessons: string[] }[] },
  skillIndex: number,
  completed: Set<string>,
  user: UnlockUser,
): boolean {
  if (!track.available) return false;
  const skill = track.skills[skillIndex];
  if (!skill) return false;
  if (skillIndex === 0) return true;
  if (skill.lessons[0] && completed.has(skill.lessons[0])) return true;
  const placementIndex =
    track.language === user.language ? track.skills.findIndex((entry) => entry.id === user.placementSkillId) : -1;
  if (skillIndex <= placementIndex) return true;
  const previousCore = track.skills[skillIndex - 1]?.lessons[0];
  return Boolean(previousCore && completed.has(previousCore));
}

function lessonOpen(skillUnlocked: boolean, lessons: string[], index: number, completed: Set<string>): boolean {
  const lessonId = lessons[index];
  if (lessonId && completed.has(lessonId)) return true;
  if (!skillUnlocked) return false;
  if (index === 0) return true;
  const previous = lessons[index - 1];
  return Boolean(previous && completed.has(previous));
}

/** Mirrors the unlock rules shown on the Learn tab. */
async function lessonUnlocked(user: UnlockUser, lessonId: string): Promise<boolean> {
  const content = await getContent();
  const completed = await completedLessonIds(user.id);
  if (completed.has(lessonId)) return true;
  for (const track of content.learnTracks) {
    const skillIndex = track.skills.findIndex((skill) => skill.lessons.includes(lessonId));
    if (skillIndex < 0) continue;
    const skill = track.skills[skillIndex] as { lessons: string[] };
    return lessonOpen(skillOpen(track, skillIndex, completed, user), skill.lessons, skill.lessons.indexOf(lessonId), completed);
  }
  return false;
}

function findSkill(content: Awaited<ReturnType<typeof getContent>>, skillId: string) {
  for (const track of content.learnTracks) {
    const index = track.skills.findIndex((skill) => skill.id === skillId);
    if (index >= 0) return { track, skill: track.skills[index] as (typeof track.skills)[number], index };
  }
  return null;
}

learnRouter.get(
  '/learn',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const content = await getContent();
    const completed = await completedLessonIds(user.id);
    const stats = await getStats(user.id);

    const tracks = content.learnTracks.map((track) => {
      const skills = track.skills.map((skill, skillIndex) => {
        const done = skill.lessons.filter((lessonId) => completed.has(lessonId)).length;
        const unlocked = skillOpen(track, skillIndex, completed, user);
        const learned = Boolean(skill.lessons[0] && completed.has(skill.lessons[0]));
        const mastered = skill.lessons.length > 0 && done === skill.lessons.length;
        return {
          id: skill.id,
          title: skill.title,
          summary: skill.summary,
          unit: skillIndex + 1,
          unlocked,
          learned,
          completed: mastered,
          mastered,
          hasGuide: Boolean(skill.guide),
          canTestOut: track.available && !unlocked && !learned,
          lessonCount: skill.lessons.length,
          lessonsDone: done,
          lessons: skill.lessons.map((lessonId, index) => {
            const lesson = content.lessons.get(lessonId);
            return {
              id: lessonId,
              title: lesson?.title ?? lessonId,
              kind: lessonKind(index),
              completed: completed.has(lessonId),
              unlocked: lessonOpen(unlocked, skill.lessons, index, completed),
              xp: lesson?.xp ?? 0,
              challengeCount: lesson?.challenges.length ?? 0,
            };
          }),
        };
      });
      return {
        id: track.id,
        title: track.title,
        language: track.language,
        description: track.description,
        available: track.available,
        skills,
        completedLessons: skills.reduce((sum, skill) => sum + skill.lessonsDone, 0),
        totalLessons: skills.reduce((sum, skill) => sum + skill.lessonCount, 0),
        masteredSkills: skills.filter((skill) => skill.mastered).length,
      };
    });

    const track = tracks.find((entry) => entry.language === user.language) ?? tracks[0] ?? null;
    const activeTrack = content.learnTracks.find((entry) => entry.id === track?.id);
    const nextLesson =
      activeTrack && track
        ? nextLessonFor(completed, activeTrack, user.placementSkillId)
        : null;

    res.json({
      tracks,
      activeTrackId: track?.id ?? null,
      nextLesson: nextLesson
        ? {
            lessonId: nextLesson.lessonId,
            skillId: nextLesson.skillId,
            title: content.lessons.get(nextLesson.lessonId)?.title ?? nextLesson.lessonId,
            skillTitle: track?.skills.find((skill) => skill.id === nextLesson.skillId)?.title ?? '',
          }
        : null,
      hearts: stats.hearts,
      reviewDue: (await reviewQueue(user.id, 50)).length,
      practiceAvailable: completed.size > 0,
    });
  }),
);

learnRouter.get(
  '/learn/lessons/:lessonId',
  requireAuth,
  wrap(async (req, res) => {
    const content = await getContent();
    const lesson = content.lessons.get(String(req.params.lessonId));
    if (!lesson) throw new HttpError(404, 'That lesson does not exist.');
    res.json({
      id: lesson.id,
      title: lesson.title,
      language: lesson.language,
      xp: lesson.xp,
      intro: lesson.intro,
      challengeCount: lesson.challenges.length,
    });
  }),
);

learnRouter.post(
  '/learn/lessons/:lessonId/start',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const content = await getContent();
    const lesson = content.lessons.get(String(req.params.lessonId));
    if (!lesson) throw new HttpError(404, 'That lesson does not exist.');
    if (!(await lessonUnlocked(user, lesson.id))) {
      throw new HttpError(403, 'Finish the earlier skills to unlock this lesson.');
    }
    const stats = await getStats(user.id);
    if (stats.hearts <= 0) {
      throw new HttpError(409, 'Out of hearts. They refill over time, or finish a review session to earn one.', {
        hearts: 0,
      });
    }

    const ordered = [...lesson.challenges].sort((a, b) => (TYPE_RAMP[a.type] ?? 0) - (TYPE_RAMP[b.type] ?? 0));
    const state: SessionState = {
      mode: 'lesson',
      lessonId: lesson.id,
      queue: ordered.map((challenge) => challenge.id),
      index: 0,
      total: ordered.length,
      mistakes: 0,
      xp: 0,
      requeued: [],
    };
    const row = await queryOne<SessionRow>(
      `INSERT INTO lesson_sessions (user_id, lesson_id, state) VALUES ($1, $2, $3::jsonb) RETURNING *`,
      [user.id, lesson.id, JSON.stringify(state)],
    );
    if (!row) throw new HttpError(500, 'Could not start the lesson.');

    res.status(201).json({
      sessionId: row.id,
      lesson: { id: lesson.id, title: lesson.title, xp: lesson.xp, intro: lesson.intro },
      challenge: publicChallenge(ordered[0] as Challenge),
      progress: { solved: 0, total: ordered.length, hearts: stats.hearts },
    });
  }),
);

async function createSession(userId: string, state: SessionState) {
  const row = await queryOne<SessionRow>(
    'INSERT INTO lesson_sessions (user_id, lesson_id, state) VALUES ($1, $2, $3::jsonb) RETURNING *',
    [userId, state.lessonId, JSON.stringify(state)],
  );
  if (!row) throw new HttpError(500, 'Could not start the session.');
  return row;
}

learnRouter.get(
  '/learn/skills/:skillId/guide',
  requireAuth,
  wrap(async (req, res) => {
    const content = await getContent();
    const found = findSkill(content, String(req.params.skillId));
    if (!found) throw new HttpError(404, 'That skill does not exist.');
    const { skill, index } = found;
    res.json({
      skill: { id: skill.id, title: skill.title, summary: skill.summary, unit: index + 1 },
      tips: skill.guide?.tips ?? [],
      mistakes: skill.guide?.mistakes ?? [],
      keyIdeas: skill.lessons
        .map((lessonId) => content.lessons.get(lessonId))
        .filter((lesson): lesson is Lesson => Boolean(lesson))
        .map((lesson, lessonIndex) => ({
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          kind: lessonKind(lessonIndex),
          title: lesson.intro.title,
          body: lesson.intro.body,
          sample: lesson.intro.sample ?? null,
        })),
    });
  }),
);

learnRouter.get(
  '/daily',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const status = await dailyStatus(user.id);
    const pool = await dailyPool(user.id);
    res.json({
      ...status,
      bonusXp: DAILY_BONUS_XP,
      questions: Math.min(DAILY_QUESTIONS, pool.challenges.length),
      skills: pool.skills.slice(-3),
    });
  }),
);

/**
 * Daily challenge: five quick questions, the same all day. No hearts at risk; the first finish of
 * the day pays a bonus and extends the daily streak. Replays are allowed but pay no bonus.
 */
learnRouter.post(
  '/daily/start',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const status = await dailyStatus(user.id);
    const pool = await dailyPool(user.id);
    if (pool.challenges.length === 0) throw new HttpError(409, 'There are no daily questions yet.');
    const picked = seededShuffle(pool.challenges, `${user.id}:${status.date}`).slice(0, DAILY_QUESTIONS);
    const ordered = picked.sort((a, b) => (TYPE_RAMP[a.type] ?? 0) - (TYPE_RAMP[b.type] ?? 0));
    const state: SessionState = {
      mode: 'daily',
      lessonId: `daily:${status.date}`,
      queue: ordered.map((challenge) => challenge.id),
      index: 0,
      total: ordered.length,
      mistakes: 0,
      xp: 0,
      requeued: [],
    };
    const row = await createSession(user.id, state);
    const stats = await getStats(user.id);
    res.status(201).json({
      sessionId: row.id,
      mode: 'daily',
      lesson: null,
      challenge: publicChallenge(ordered[0] as Challenge),
      progress: { solved: 0, total: ordered.length, hearts: stats.hearts },
      daily: { ...status, bonusXp: DAILY_BONUS_XP, skills: pool.skills.slice(-3) },
    });
  }),
);

/**
 * Practice: questions from finished lessons, weakest first. No hearts are lost,
 * correct answers earn half XP and finishing refills a heart.
 */
learnRouter.post(
  '/learn/practice/start',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const content = await getContent();
    const completed = await completedLessonIds(user.id);
    const skillId = req.body?.skillId ? String(req.body.skillId) : null;
    let lessonIds = [...completed];
    if (skillId) {
      const found = findSkill(content, skillId);
      if (!found) throw new HttpError(404, 'That skill does not exist.');
      lessonIds = found.skill.lessons.filter((lessonId) => completed.has(lessonId));
    }
    const pool = lessonIds.flatMap((lessonId) => content.lessons.get(lessonId)?.challenges ?? []);
    if (pool.length === 0) {
      throw new HttpError(409, skillId ? 'Finish a lesson in this skill to practise it.' : 'Finish a lesson first, then come back to practise.');
    }
    const misses = await query<{ challenge_id: string; misses: number }>(
      `SELECT challenge_id, SUM(CASE WHEN correct THEN 0 ELSE 1 END)::int AS misses
         FROM challenge_attempts WHERE user_id = $1 GROUP BY challenge_id`,
      [user.id],
    );
    const missCount = new Map(misses.map((row) => [row.challenge_id, Number(row.misses)]));
    const ranked = shuffle(pool).sort((a, b) => (missCount.get(b.id) ?? 0) - (missCount.get(a.id) ?? 0));
    const picked: Challenge[] = [];
    let coding = 0;
    for (const challenge of ranked) {
      if (picked.length >= PRACTICE_QUESTIONS) break;
      if (challenge.type === 'frq') {
        if (coding >= 1) continue;
        coding += 1;
      }
      picked.push(challenge);
    }
    const ordered = picked.sort((a, b) => (TYPE_RAMP[a.type] ?? 0) - (TYPE_RAMP[b.type] ?? 0));
    const state: SessionState = {
      mode: 'practice',
      lessonId: 'practice',
      skillId: skillId ?? undefined,
      queue: ordered.map((challenge) => challenge.id),
      index: 0,
      total: ordered.length,
      mistakes: 0,
      xp: 0,
      requeued: [],
    };
    const row = await createSession(user.id, state);
    const stats = await getStats(user.id);
    res.status(201).json({
      sessionId: row.id,
      mode: 'practice',
      lesson: null,
      challenge: publicChallenge(ordered[0] as Challenge),
      progress: { solved: 0, total: ordered.length, hearts: stats.hearts },
      weakSpots: ordered.filter((challenge) => (missCount.get(challenge.id) ?? 0) > 0).length,
    });
  }),
);

/**
 * Test out: jump ahead to a locked skill. Eight questions from that skill and
 * the skills it skips; three mistakes ends the test. Passing marks the core
 * lesson of every skill up to it as learned.
 */
learnRouter.post(
  '/learn/skills/:skillId/test/start',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const content = await getContent();
    const found = findSkill(content, String(req.params.skillId));
    if (!found) throw new HttpError(404, 'That skill does not exist.');
    const { track, skill, index } = found;
    const completed = await completedLessonIds(user.id);
    if (skillOpen(track, index, completed, user)) {
      throw new HttpError(409, 'This skill is already open. Start its first lesson instead.');
    }
    const firstGap = track.skills.findIndex((entry, i) => i <= index && !(entry.lessons[0] && completed.has(entry.lessons[0])));
    const skipped = track.skills.slice(Math.max(0, firstGap), index);
    const notCode = (challenge: Challenge) => challenge.type !== 'frq';
    const fromTarget = shuffle(skill.lessons.flatMap((lessonId) => content.lessons.get(lessonId)?.challenges ?? []).filter(notCode));
    const fromSkipped = shuffle(
      skipped.flatMap((entry) => entry.lessons.flatMap((lessonId) => content.lessons.get(lessonId)?.challenges ?? [])).filter(notCode),
    );
    const targetCount = skipped.length === 0 ? TEST_QUESTIONS : Math.ceil(TEST_QUESTIONS / 2);
    const picked = [...fromTarget.slice(0, targetCount)];
    picked.push(...fromSkipped.slice(0, TEST_QUESTIONS - picked.length));
    if (picked.length < TEST_QUESTIONS) picked.push(...fromTarget.slice(targetCount, targetCount + TEST_QUESTIONS - picked.length));
    if (picked.length === 0) throw new HttpError(409, 'There are no questions for this test yet.');
    const ordered = shuffle(picked).sort((a, b) => (TYPE_RAMP[a.type] ?? 0) - (TYPE_RAMP[b.type] ?? 0));
    const state: SessionState = {
      mode: 'test',
      lessonId: `test:${skill.id}`,
      skillId: skill.id,
      queue: ordered.map((challenge) => challenge.id),
      index: 0,
      total: ordered.length,
      mistakes: 0,
      xp: 0,
      requeued: [],
    };
    const row = await createSession(user.id, state);
    const stats = await getStats(user.id);
    res.status(201).json({
      sessionId: row.id,
      mode: 'test',
      lesson: null,
      challenge: publicChallenge(ordered[0] as Challenge),
      progress: { solved: 0, total: ordered.length, hearts: stats.hearts },
      test: { skillId: skill.id, skillTitle: skill.title, maxMistakes: TEST_MAX_MISTAKES, unlocks: [...skipped, skill].map((entry) => entry.title) },
    });
  }),
);

learnRouter.get(
  '/lesson-sessions/:sessionId',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const row = await queryOne<SessionRow>(
      'SELECT * FROM lesson_sessions WHERE id = $1 AND user_id = $2',
      [String(req.params.sessionId), user.id],
    );
    if (!row) throw new HttpError(404, 'That lesson session does not exist.');
    const state = parseState(row);
    const content = await getContent();
    const challengeId = state.queue[state.index];
    const entry = challengeId ? content.challenges.get(challengeId) : null;
    const stats = await getStats(user.id);
    res.json({
      sessionId: row.id,
      mode: state.mode,
      lesson: content.lessons.get(state.lessonId)
        ? {
            id: state.lessonId,
            title: content.lessons.get(state.lessonId)?.title,
            intro: content.lessons.get(state.lessonId)?.intro,
          }
        : null,
      challenge: entry ? publicChallenge(entry.challenge) : null,
      progress: { solved: state.index, total: state.total, hearts: stats.hearts, mistakes: state.mistakes },
      test: state.mode === 'test' ? { skillId: state.skillId, maxMistakes: TEST_MAX_MISTAKES } : undefined,
      remaining: Math.max(0, state.queue.length - state.index),
      requeued: state.requeued,
      completed: Boolean(row.completed_at),
    });
  }),
);

learnRouter.post(
  '/lesson-sessions/:sessionId/answer',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const row = await queryOne<SessionRow>(
      'SELECT * FROM lesson_sessions WHERE id = $1 AND user_id = $2',
      [String(req.params.sessionId), user.id],
    );
    if (!row) throw new HttpError(404, 'That lesson session does not exist.');
    if (row.completed_at) throw new HttpError(409, 'This session is already finished.');

    const state = parseState(row);
    const content = await getContent();
    const challengeId = state.queue[state.index];
    if (!challengeId) throw new HttpError(409, 'This session has no question left.');
    const sentId = req.body?.challengeId;
    if (sentId !== undefined && String(sentId) !== challengeId) {
      throw new HttpError(409, 'That question was already answered. Reload the lesson to continue.', { stale: true });
    }
    const entry = content.challenges.get(challengeId);
    if (!entry) throw new HttpError(500, 'That question is missing from the content files.');
    const challenge = entry.challenge;

    const stats = await getStats(user.id);
    if (state.mode === 'lesson' && stats.hearts <= 0) {
      throw new HttpError(409, 'Out of hearts. Try again when one refills.', { hearts: 0 });
    }

    const skipped = req.body?.skip === true;
    if (skipped && challenge.type !== 'frq') throw new HttpError(400, 'Only coding questions can be skipped.');

    let graded = skipped ? { correct: false, expected: 'Skipped', given: 'Skipped' } : gradeChallenge(challenge, req.body?.answer);
    if (challenge.type === 'frq' && !skipped) {
      const source = String((req.body?.answer as { source?: string })?.source ?? '');
      const language = String((req.body?.answer as { language?: string })?.language ?? 'python');
      if (!(await allowJudgeRun(user.id, res))) return;
      const run = await runTests({
        language,
        source,
        tests: challenge.tests,
        timeLimitMs: 2000,
        memoryLimitKb: 128_000,
      });
      graded = {
        correct: run.passed === run.total && run.total > 0,
        expected: `${run.total} hidden tests`,
        given: `${run.passed}/${run.total} tests passed`,
      };
    }
    if (!graded) throw new HttpError(400, 'This question needs code to grade.');

    if (!skipped) await recordAttempt(user.id, challenge.id, entry.lessonId, graded.correct);

    if (skipped) {
      state.skipped = (state.skipped ?? 0) + 1;
    } else if (graded.correct) {
      const earned =
        state.mode === 'test'
          ? 0
          : state.mode === 'practice' || state.mode === 'daily'
            ? Math.ceil(challengeXp(challenge) / 2)
            : challengeXp(challenge);
      if (earned > 0) {
        state.xp += earned;
        await addXp(user.id, earned, state.mode, state.mode === 'lesson' ? state.lessonId : undefined);
      }
      await clearReview(user.id, challenge.id);
    } else {
      state.mistakes += 1;
      if (state.mode === 'lesson') await spendHeart(user.id);
      // Tests do not repeat questions; everything else brings misses back.
      if (state.mode !== 'test' && !state.requeued.includes(challenge.id)) {
        state.requeued.push(challenge.id);
        state.queue.push(challenge.id);
      }
    }

    state.index += 1;
    let summary: Record<string, unknown> | null = null;
    const testFailed = state.mode === 'test' && state.mistakes >= TEST_MAX_MISTAKES;
    const done = testFailed || state.index >= state.queue.length;

    if (done) {
      let bonusXp = 0;
      let dailyResult: { bonus: number; date: string; done: boolean; streak: number } | null = null;
      const misses = state.mistakes + (state.skipped ?? 0);
      const answered = state.mode === 'test' ? Math.max(1, state.index) : state.total;
      const accuracy = answered === 0 ? 1 : Math.max(0, (answered - misses) / answered);
      if (state.mode === 'test') {
        state.passed = !testFailed;
        if (state.passed && state.skillId) {
          const found = findSkill(content, state.skillId);
          if (found) {
            const cores = found.track.skills.slice(0, found.index + 1).map((entry) => entry.lessons[0]).filter(Boolean) as string[];
            for (const lessonId of cores) {
              await query(
                `INSERT INTO lesson_completions (user_id, lesson_id, accuracy, xp_awarded) VALUES ($1, $2, $3, 0)
                 ON CONFLICT (user_id, lesson_id) DO NOTHING`,
                [user.id, lessonId, accuracy],
              );
            }
            bonusXp = TEST_OUT_XP;
            await addXp(user.id, TEST_OUT_XP, 'test-out');
          }
        }
      } else if (state.mode === 'lesson') {
        const lesson = content.lessons.get(state.lessonId);
        const previous = await queryOne<{ attempts: number }>(
          'SELECT attempts FROM lesson_completions WHERE user_id = $1 AND lesson_id = $2',
          [user.id, state.lessonId],
        );
        // Completion and perfect bonuses are paid once; replays still earn per-question XP.
        const firstCompletion = !previous;
        const perfectBonus = firstCompletion && state.mistakes === 0 && !state.skipped ? 20 : 0;
        const completionBonus = firstCompletion ? (lesson?.xp ?? 0) : 0;
        bonusXp = perfectBonus + completionBonus;
        const earned = state.xp + bonusXp;
        if (bonusXp > 0) {
          await addXp(user.id, bonusXp, 'lesson-complete', state.lessonId);
        }
        await query(
          `INSERT INTO lesson_completions (user_id, lesson_id, accuracy, xp_awarded)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, lesson_id) DO UPDATE
             SET attempts = lesson_completions.attempts + 1,
                 accuracy = GREATEST(lesson_completions.accuracy, $3),
                 xp_awarded = lesson_completions.xp_awarded + $4,
                 completed_at = now()`,
          [user.id, state.lessonId, accuracy, earned],
        );
      } else if (state.mode === 'review' || state.mode === 'practice') {
        await grantHeart(user.id, 1);
      } else if (state.mode === 'daily') {
        await grantHeart(user.id, 1);
        const before = await dailyStatus(user.id);
        if (!before.done) {
          bonusXp = DAILY_BONUS_XP;
          await addXp(user.id, DAILY_BONUS_XP, 'daily-bonus');
        }
        dailyResult = { bonus: bonusXp, ...(await dailyStatus(user.id)) };
      }
      const afterStreak = await recordActivity(user.id);
      const badges = await evaluateBadgesSafe(user.id);
      await query('UPDATE lesson_sessions SET state = $2::jsonb, completed_at = now() WHERE id = $1', [
        row.id,
        JSON.stringify(state),
      ]);
      const finalStats = await getStats(user.id);
      const finalLevel = levelFor(finalStats.xp);
      const earnedThisSession = state.xp + bonusXp;
      const todayXpRow = await queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0)::int AS total FROM xp_events WHERE user_id = $1 AND created_at::date = CURRENT_DATE`,
        [user.id],
      );
      const todayXp = Number(todayXpRow?.total ?? 0);
      summary = {
        xpEarned: earnedThisSession,
        accuracy,
        mistakes: state.mistakes,
        skipped: state.skipped ?? 0,
        mode: state.mode,
        passed: state.mode === 'test' ? Boolean(state.passed) : undefined,
        skillId: state.skillId,
        streak: afterStreak.streak,
        newBadges: badgeTitles(badges),
        hearts: finalStats.hearts,
        level: {
          before: levelFor(Math.max(0, finalStats.xp - earnedThisSession)).level,
          after: finalLevel.level,
          title: finalLevel.title,
          progress: finalLevel.progress,
        },
        daily: dailyResult ?? undefined,
        dailyGoal: {
          goal: user.dailyGoalXp,
          todayXp,
          justReached: todayXp >= user.dailyGoalXp && todayXp - earnedThisSession < user.dailyGoalXp,
        },
      };
    } else {
      await query('UPDATE lesson_sessions SET state = $2::jsonb WHERE id = $1', [row.id, JSON.stringify(state)]);
    }

    const nextId = state.queue[state.index];
    const nextEntry = nextId ? content.challenges.get(nextId) : null;
    res.json({
      result: {
        skipped,
        correct: graded.correct,
        expected: graded.expected,
        given: graded.given,
        explanation: challenge.explanation,
      },
      hearts: (await getStats(user.id)).hearts,
      progress: { solved: Math.min(state.index, state.total), total: state.total, mistakes: state.mistakes },
      next: nextEntry ? publicChallenge(nextEntry.challenge) : null,
      complete: done,
      summary,
    });
  }),
);

learnRouter.get(
  '/review',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const content = await getContent();
    const due = await reviewQueue(user.id, 50);
    res.json({
      dueCount: due.length,
      items: due.slice(0, 10).map((item) => {
        const entry = content.challenges.get(item.challengeId);
        return {
          challengeId: item.challengeId,
          lessonId: item.lessonId,
          type: entry?.challenge.type ?? 'mcq',
          prompt: entry?.challenge.prompt ?? '',
        };
      }),
    });
  }),
);

learnRouter.post(
  '/review/start',
  requireAuth,
  wrap(async (req, res) => {
    const user = currentUser(req);
    const content = await getContent();
    const due = await reviewQueue(user.id, 12);
    if (due.length === 0) throw new HttpError(409, 'Nothing is due for review. Nice work!');
    const state: SessionState = {
      mode: 'review',
      lessonId: 'review',
      queue: due.map((item) => item.challengeId),
      index: 0,
      total: due.length,
      mistakes: 0,
      xp: 0,
      requeued: [],
    };
    const row = await queryOne<SessionRow>(
      'INSERT INTO lesson_sessions (user_id, lesson_id, state) VALUES ($1, $2, $3::jsonb) RETURNING *',
      [user.id, 'review', JSON.stringify(state)],
    );
    const first = content.challenges.get(state.queue[0] as string);
    const stats = await getStats(user.id);
    res.status(201).json({
      sessionId: row?.id,
      mode: 'review',
      challenge: first ? publicChallenge(first.challenge) : null,
      progress: { solved: 0, total: state.total, hearts: stats.hearts },
    });
  }),
);

export function lessonXp(lesson: Lesson): number {
  return lesson.challenges.reduce((sum, challenge) => sum + challengeXp(challenge), lesson.xp);
}
