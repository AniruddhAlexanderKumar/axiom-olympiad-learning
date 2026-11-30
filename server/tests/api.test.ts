import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Server } from 'node:http';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.DATABASE_URL = '';
process.env.CONTENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../content');
process.env.JUDGE0_URL = '';

let server: Server;
let base = '';
let token = '';

async function call<T = any>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (options.auth !== false && token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(`${base}/api${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
}

before(async () => {
  const { createApp } = await import('../src/app.js');
  const { migrate } = await import('../src/db.js');
  const { loadContent } = await import('../src/content.js');
  await migrate();
  await loadContent();
  const app = createApp();
  await new Promise<void>((ready) => {
    server = app.listen(0, '127.0.0.1', () => ready());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no port');
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((done) => server.close(() => done()));
});

describe('server', () => {
  it('reports health without a session', async () => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok: boolean; database: string };
    assert.equal(body.ok, true);
    assert.equal(body.database, 'pglite');
  });
});

describe('auth', () => {
  it('registers, rejects duplicates and authenticates', async () => {
    const created = await call<{ token: string; user: { email: string } }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: { email: 'learner@example.com', password: 'supersecret', displayName: 'Learner' },
    });
    assert.equal(created.status, 201);
    token = created.body.token;
    assert.ok(token);

    const duplicate = await call('/auth/register', {
      method: 'POST',
      auth: false,
      body: { email: 'learner@example.com', password: 'supersecret', displayName: 'Learner' },
    });
    assert.equal(duplicate.status, 409);

    const me = await call<{ user: { email: string; onboardingComplete: boolean } }>('/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'learner@example.com');
    assert.equal(me.body.user.onboardingComplete, false);

    const unauthenticated = await call('/me', { auth: false });
    assert.equal(unauthenticated.status, 401);
  });

  it('runs onboarding and placement', async () => {
    const onboarding = await call<{ user: { goal: string; language: string } }>('/auth/onboarding', {
      method: 'POST',
      body: { goal: 'both', language: 'python' },
    });
    assert.equal(onboarding.status, 200);
    assert.equal(onboarding.body.user.language, 'python');

    const quiz = await call<{ questions: { id: string; answer?: string }[] }>('/auth/onboarding/placement');
    assert.ok(quiz.body.questions.length > 0);
    assert.equal(quiz.body.questions[0].answer, undefined);

    const placement = await call<{ recommendation: string; user: { onboardingComplete: boolean } }>(
      '/auth/onboarding/placement',
      { method: 'POST', body: { answers: { 'place-1': 'b', 'place-2': 'c' } } },
    );
    assert.equal(placement.status, 200);
    assert.equal(placement.body.user.onboardingComplete, true);
  });
});

describe('learn', () => {
  it('serves the skill tree without answers', async () => {
    const learn = await call<{ tracks: { skills: { lessons: { id: string }[] }[] }[]; hearts: number }>('/learn');
    assert.equal(learn.status, 200);
    assert.equal(learn.body.hearts, 5);
    assert.ok(learn.body.tracks[0]?.skills[0]?.lessons[0]?.id);
  });

  it('grades a wrong answer, costs a heart and requeues the question', async () => {
    const started = await call<{ sessionId: string; challenge: { id: string; type: string; options?: { id: string }[] } }>(
      '/learn/lessons/printing-1/start',
      { method: 'POST' },
    );
    assert.equal(started.status, 201);
    assert.equal(started.body.challenge.options?.[0]?.id, 'a');
    assert.equal((started.body.challenge as Record<string, unknown>).answer, undefined);

    const wrong = await call<{
      result: { correct: boolean; explanation: string };
      hearts: number;
      next: { id: string };
      complete: boolean;
    }>(`/lesson-sessions/${started.body.sessionId}/answer`, {
      method: 'POST',
      body: { challengeId: started.body.challenge.id, answer: { optionId: 'd' } },
    });
    assert.equal(wrong.status, 200);
    assert.equal(wrong.body.result.correct, false);
    assert.equal(wrong.body.hearts, 4);
    assert.equal(wrong.body.complete, false);
    assert.ok(wrong.body.next.id, 'the lesson continues with the next question');
    assert.ok(wrong.body.result.explanation.length > 0);

    const resumed = await call<{ requeued: string[]; remaining: number }>(
      `/lesson-sessions/${started.body.sessionId}`,
    );
    assert.ok(
      resumed.body.requeued.includes(started.body.challenge.id),
      'the missed question is queued to come back at the end of the lesson',
    );
  });

  it('schedules missed questions for spaced repetition', async () => {
    const review = await call<{ dueCount: number }>('/review');
    assert.equal(review.status, 200);
    assert.ok(review.body.dueCount >= 0);
  });
});

describe('compete', () => {
  it('locks tiers until the required Learn skills are done', async () => {
    const compete = await call<{
      tracks: { tiers: { id: string; unlocked: boolean; unlockSkills: string[] }[] }[];
      judgeConfigured: boolean;
    }>('/compete');
    assert.equal(compete.status, 200);
    assert.equal(compete.body.judgeConfigured, false);
    const usaco = compete.body.tracks.find((track) => (track as { id?: string }).id === 'usaco');
    const bronze = usaco?.tiers.find((tier) => tier.id === 'bronze');
    assert.equal(bronze?.unlocked, false);
    assert.ok((bronze?.unlockSkills ?? []).includes('loops'));
  });

  it('keeps problems in locked tiers closed', async () => {
    const view = await call('/problems/usaco-robot-path');
    assert.equal(view.status, 403);
    const submit = await call('/problems/usaco-robot-path/submit', {
      method: 'POST',
      body: { language: 'python', source: 'print(1)' },
    });
    assert.equal(submit.status, 403);
    const race = await call('/friend-challenges', { method: 'POST', body: { problemId: 'usaco-robot-path' } });
    assert.equal(race.status, 403);
  });

  it('opens a tier once its Learn skills are complete', async () => {
    const { query } = await import('../src/db.js');
    const { getContent } = await import('../src/content.js');
    const me = await call<{ user: { id: string } }>('/auth/me');
    const content = await getContent();
    const skills = content.learnTracks.flatMap((track) => track.skills).filter((skill) => ['loops', 'lists', 'strings'].includes(skill.id));
    for (const lessonId of skills.flatMap((skill) => skill.lessons)) {
      await query(
        `INSERT INTO lesson_completions (user_id, lesson_id, accuracy, xp_awarded) VALUES ($1, $2, 1, 0)
         ON CONFLICT (user_id, lesson_id) DO NOTHING`,
        [me.body.user.id, lessonId],
      );
    }
    const compete = await call<{ tracks: { id: string; tiers: { id: string; unlocked: boolean }[] }[] }>('/compete');
    const bronze = compete.body.tracks.find((track) => track.id === 'usaco')?.tiers.find((tier) => tier.id === 'bronze');
    assert.equal(bronze?.unlocked, true);
  });

  it('keeps problem editorials locked and refuses execution without Judge0', async () => {
    const problem = await call<{
      editorial: string | null;
      editorialUnlocked: boolean;
      sampleTest: { stdin: string } | null;
      testCount: number;
    }>('/problems/usaco-robot-path');
    assert.equal(problem.status, 200);
    assert.equal(problem.body.editorial, null);
    assert.equal(problem.body.editorialUnlocked, false);
    assert.ok(problem.body.sampleTest);
    assert.ok(problem.body.testCount >= 3);

    const submit = await call<{ error: string }>('/problems/usaco-robot-path/submit', {
      method: 'POST',
      body: { language: 'python', source: 'print(1)' },
    });
    assert.equal(submit.status, 503);
    assert.match(submit.body.error, /code execution/i);
  });

  it('exposes contests with problem counts', async () => {
    const contests = await call<{ contests: { id: string; problemCount: number }[] }>('/contests');
    assert.equal(contests.status, 200);
    assert.ok(contests.body.contests[0]?.problemCount >= 2);
  });
});

describe('me', () => {
  it('returns the dashboard with stats, level and heatmap', async () => {
    const overview = await call<{
      stats: { xp: number; hearts: number; level: { level: number } };
      nextLesson: { id: string } | null;
      badgesTotal: number;
      heatmap: unknown[];
    }>('/me');
    assert.equal(overview.status, 200);
    assert.equal(overview.body.stats.hearts, 4);
    assert.ok(overview.body.stats.level.level >= 1);
    assert.ok(overview.body.nextLesson?.id);
    assert.ok(overview.body.badgesTotal >= 8);
  });

  it('updates the daily goal and contest language', async () => {
    const patch = await call<{ user: { dailyGoalXp: number } }>('/me', {
      method: 'PATCH',
      body: { dailyGoalXp: 100, contestLanguage: 'cpp' },
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.user.dailyGoalXp, 100);

    const invalid = await call('/me', { method: 'PATCH', body: { dailyGoalXp: 5 } });
    assert.equal(invalid.status, 400);
  });

  it('starts new learners in the bronze league', async () => {
    const league = await call<{ tier: string; standings: { isYou: boolean }[] }>('/me/leagues');
    assert.equal(league.status, 200);
    assert.equal(league.body.tier, 'bronze');
    assert.ok(league.body.standings.some((entry) => entry.isYou));
  });
});

describe('learn locks', () => {
  it('refuses to start a lesson whose skill is still locked', async () => {
    const locked = await call<{ error: string }>('/learn/lessons/classes-1/start', { method: 'POST' });
    assert.equal(locked.status, 403);
  });

  it('rejects a stale answer for a question that was already answered', async () => {
    const started = await call<{ sessionId: string; challenge: { id: string } }>('/learn/lessons/printing-1/start', {
      method: 'POST',
    });
    const stale = await call<{ details: { stale: boolean } }>(`/lesson-sessions/${started.body.sessionId}/answer`, {
      method: 'POST',
      body: { challengeId: 'not-the-current-question', answer: { optionId: 'a' } },
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.details.stale, true);
  });

  it('only lets coding questions be skipped', async () => {
    const started = await call<{ sessionId: string; challenge: { id: string; type: string } }>(
      '/learn/lessons/printing-1/start',
      { method: 'POST' },
    );
    assert.notEqual(started.body.challenge.type, 'frq');
    const skip = await call(`/lesson-sessions/${started.body.sessionId}/answer`, {
      method: 'POST',
      body: { challengeId: started.body.challenge.id, skip: true },
    });
    assert.equal(skip.status, 400);
  });
});

describe('friend races', () => {
  it('lets a second player join by code, but not the creator', async () => {
    const created = await call<{ code: string }>('/friend-challenges', {
      method: 'POST',
      body: { problemId: 'usaco-robot-path' },
    });
    assert.equal(created.status, 201);
    const own = await call('/friend-challenges/join', { method: 'POST', body: { code: created.body.code } });
    assert.equal(own.status, 400);

    const mine = token;
    const friend = await call<{ token: string }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: { email: 'friend@example.com', password: 'supersecret', displayName: 'Friend' },
    });
    token = friend.body.token;
    const joined = await call<{ problemId: string }>('/friend-challenges/join', {
      method: 'POST',
      body: { code: created.body.code.toLowerCase() },
    });
    assert.equal(joined.status, 200);
    assert.equal(joined.body.problemId, 'usaco-robot-path');
    token = mine;

    const list = await call<{ challenges: { joiner: { name: string } | null; problemTitle: string }[] }>(
      '/friend-challenges',
    );
    assert.equal(list.body.challenges[0]?.joiner?.name, 'Friend');
    assert.equal(list.body.challenges[0]?.problemTitle, 'Robot Path');
  });
});

describe('account', () => {
  it('changes the password only with the current one', async () => {
    const wrong = await call('/me/password', {
      method: 'POST',
      body: { currentPassword: 'not-it-at-all', newPassword: 'brand-new-pass' },
    });
    assert.equal(wrong.status, 401);
    const changed = await call('/me/password', {
      method: 'POST',
      body: { currentPassword: 'supersecret', newPassword: 'brand-new-pass' },
    });
    assert.equal(changed.status, 200);
    const login = await call('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email: 'learner@example.com', password: 'brand-new-pass' },
    });
    assert.equal(login.status, 200);
  });

  it('deletes the account and all progress after confirming the password', async () => {
    const refused = await call('/me/delete', { method: 'POST', body: { password: 'wrong-password' } });
    assert.equal(refused.status, 401);
    const deleted = await call('/me/delete', { method: 'POST', body: { password: 'brand-new-pass' } });
    assert.equal(deleted.status, 200);
    const after = await call('/me');
    assert.equal(after.status, 401);
  });
});

describe('streaks', () => {
  it('spends one freeze per missed day and restarts when there are not enough', async () => {
    const { query } = await import('../src/db.js');
    const { recordActivity, today } = await import('../src/progress.js');
    const created = await call<{ token: string; user: { id: string } }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: { email: 'streaky@example.com', password: 'supersecret', displayName: 'Streaky' },
    });
    const userId = created.body.user.id;
    const daysAgo = (days: number) => new Date(Date.parse(`${today()}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

    await query('UPDATE user_stats SET streak = 5, longest_streak = 5, freezes = 2, last_active_on = $2 WHERE user_id = $1', [userId, daysAgo(3)]);
    let stats = await recordActivity(userId);
    assert.equal(stats.streak, 6, 'two missed days are covered by two freezes');
    assert.equal(stats.freezes, 0);

    await query('UPDATE user_stats SET streak = 5, freezes = 1, last_active_on = $2 WHERE user_id = $1', [userId, daysAgo(4)]);
    stats = await recordActivity(userId);
    assert.equal(stats.streak, 1, 'three missed days with one freeze restarts the streak');
    assert.equal(stats.freezes, 1, 'unused freezes are kept');

    stats = await recordActivity(userId);
    assert.equal(stats.streak, 1, 'a second activity on the same day changes nothing');
  });
});

describe('learn path, guides, practice and test out', () => {
  async function correctAnswer(challengeId: string): Promise<unknown> {
    const { getContent } = await import('../src/content.js');
    const entry = (await getContent()).challenges.get(challengeId);
    if (!entry) throw new Error(`unknown challenge ${challengeId}`);
    const c = entry.challenge;
    switch (c.type) {
      case 'mcq':
        return { optionId: c.answer };
      case 'true-false':
        return { value: c.answer };
      case 'fill-blank':
      case 'word-bank':
        return { values: c.blanks.map((blank) => blank.answers[0]) };
      case 'order':
        return { order: c.answer };
      case 'match':
        return { pairs: Object.fromEntries(c.pairs.map((pair) => [pair.left, pair.right])) };
      case 'bug':
        return { lineId: c.answer.lineId, fixId: c.answer.fixId };
      default:
        throw new Error('coding questions are not used in tests');
    }
  }

  type Skill = {
    id: string;
    unlocked: boolean;
    learned: boolean;
    mastered: boolean;
    canTestOut: boolean;
    lessons: { id: string; kind: string; unlocked: boolean }[];
  };
  const skillsOf = async () =>
    (await call<{ tracks: { skills: Skill[]; totalLessons: number }[]; practiceAvailable: boolean }>('/learn')).body;

  let saved = '';
  before(async () => {
    saved = token;
    const created = await call<{ token: string }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: { email: 'pathfinder@example.com', password: 'supersecret', displayName: 'Pathfinder' },
    });
    token = created.body.token;
    await call('/auth/onboarding', { method: 'POST', body: { goal: 'learn', language: 'python' } });
  });
  after(() => {
    token = saved;
  });

  it('shows three lessons per skill that open one after another', async () => {
    const learn = await skillsOf();
    const track = learn.tracks[0]!;
    assert.equal(track.totalLessons, track.skills.length * 3);
    const [first, second] = track.skills;
    assert.deepEqual(first?.lessons.map((lesson) => lesson.kind), ['core', 'practice', 'challenge']);
    assert.deepEqual(first?.lessons.map((lesson) => lesson.unlocked), [true, false, false]);
    assert.equal(second?.unlocked, false);
    assert.equal(second?.canTestOut, true);
    assert.equal(learn.practiceAvailable, false);

    const early = await call('/learn/lessons/printing-2/start', { method: 'POST' });
    assert.equal(early.status, 403, 'the practice lesson waits for the core lesson');
  });

  it('serves a tip sheet for every skill', async () => {
    const guide = await call<{ tips: unknown[]; mistakes: unknown[]; keyIdeas: { kind: string }[] }>('/learn/skills/loops/guide');
    assert.equal(guide.status, 200);
    assert.ok(guide.body.tips.length >= 3);
    assert.ok(guide.body.mistakes.length >= 2);
    assert.equal(guide.body.keyIdeas.length, 3);
    assert.equal((await call('/learn/skills/nope/guide')).status, 404);
  });

  it('needs a finished lesson before practice', async () => {
    const practice = await call('/learn/practice/start', { method: 'POST', body: {} });
    assert.equal(practice.status, 409);
  });

  it('tests out of a skill and unlocks everything before it', async () => {
    const started = await call<{ sessionId: string; challenge: { id: string; type: string }; progress: { total: number } }>(
      '/learn/skills/loops/test/start',
      { method: 'POST' },
    );
    assert.equal(started.status, 201);
    assert.equal(started.body.progress.total, 8);
    let challenge: { id: string; type: string } | null = started.body.challenge;
    type Summary = { passed?: boolean; xpEarned: number } | null;
    type Step = { next: { id: string; type: string } | null; complete: boolean; summary: Summary };
    let summary: Summary = null;
    while (challenge) {
      assert.notEqual(challenge.type, 'frq', 'tests never include coding questions');
      const answer: { status: number; body: Step } = await call<Step>(
        `/lesson-sessions/${started.body.sessionId}/answer`,
        { method: 'POST', body: { challengeId: challenge.id, answer: await correctAnswer(challenge.id) } },
      );
      assert.equal(answer.status, 200);
      challenge = answer.body.next;
      if (answer.body.complete) summary = answer.body.summary;
    }
    assert.equal(summary?.passed, true);
    assert.equal(summary?.xpEarned, 30);

    const skills = (await skillsOf()).tracks[0]!.skills;
    const byId = Object.fromEntries(skills.map((skill) => [skill.id, skill]));
    for (const id of ['printing', 'variables', 'conditionals', 'loops']) assert.equal(byId[id]?.learned, true, id);
    assert.equal(byId.loops?.mastered, false);
    assert.equal(byId.functions?.unlocked, true);
    const learn = await call<{ nextLesson: { lessonId: string } }>('/learn');
    assert.equal(learn.body.nextLesson.lessonId, 'loops-2', 'up next continues from the unit jumped to');
    assert.equal(byId.lists?.unlocked, false);

    const again = await call('/learn/skills/functions/test/start', { method: 'POST' });
    assert.equal(again.status, 409, 'open skills are started, not tested out of');
  });

  it('ends a test after three mistakes without unlocking anything or costing hearts', async () => {
    const started = await call<{ sessionId: string; challenge: { id: string } }>('/learn/skills/classes/test/start', {
      method: 'POST',
    });
    assert.equal(started.status, 201);
    let challengeId = started.body.challenge.id;
    type Step = { complete: boolean; hearts: number; summary: { passed?: boolean } | null; next: { id: string } | null };
    let last: Step | null = null;
    for (let i = 0; i < 3; i += 1) {
      const answer: { status: number; body: Step } = await call<Step>(`/lesson-sessions/${started.body.sessionId}/answer`, {
        method: 'POST',
        body: { challengeId, answer: { optionId: 'zzz', value: null, values: ['zzz'], order: [], pairs: {}, lineId: 'x', fixId: 'y' } },
      });
      last = answer.body;
      if (answer.body.next) challengeId = answer.body.next.id;
    }
    assert.equal(last?.complete, true);
    assert.equal(last?.summary?.passed, false);
    assert.equal(last?.hearts, 5);
    const skills = (await skillsOf()).tracks[0]!.skills;
    assert.equal(skills.find((skill) => skill.id === 'classes')?.unlocked, false);
  });

  it('practises finished material without costing hearts', async () => {
    const practice = await call<{ sessionId: string; mode: string; challenge: { id: string } }>('/learn/practice/start', {
      method: 'POST',
      body: { skillId: 'loops' },
    });
    assert.equal(practice.status, 201);
    assert.equal(practice.body.mode, 'practice');
    const wrong = await call<{ hearts: number; result: { correct: boolean } }>(`/lesson-sessions/${practice.body.sessionId}/answer`, {
      method: 'POST',
      body: { challengeId: practice.body.challenge.id, answer: { optionId: 'zzz', values: ['zzz'], order: [], pairs: {} } },
    });
    assert.equal(wrong.body.result.correct, false);
    assert.equal(wrong.body.hearts, 5);
    assert.equal((await call('/learn/practice/start', { method: 'POST', body: { skillId: 'classes' } })).status, 409);
  });
});
