import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Confetti } from '../../src/components/Confetti';
import { Mascot, type MascotMood } from '../../src/components/Mascot';
import { play } from '../../src/feedback';
import { QuestionCard } from '../../src/components/QuestionCard';
import { Button, Card, CodeBlock, ErrorNote, Hearts, Loading, ProgressBar, Screen } from '../../src/components/ui';
import { colors, radius, spacing, type, themed } from '../../src/theme';
import type { AnswerResponse, Challenge, LessonSession, LessonSummary, SessionMode } from '../../src/types';


export default function LessonScreen() {
  const { id, skill } = useLocalSearchParams<{ id: string; skill?: string }>();
  const { refresh } = useAuth();
  const [session, setSession] = useState<LessonSession | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [intro, setIntro] = useState(true);
  const [answer, setAnswer] = useState<unknown>(null);
  const [ready, setReady] = useState(false);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [summary, setSummary] = useState<LessonSummary | null>(null);
  const [hearts, setHearts] = useState(5);
  const [progress, setProgress] = useState({ solved: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outOfHearts, setOutOfHearts] = useState(false);
  const [codeUnavailable, setCodeUnavailable] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);

  const start = useCallback(async () => {
    if (!id) return;
    setError(null);
    setSession(null);
    try {
      let payload: LessonSession;
      if (id === 'review') payload = await api.post<LessonSession>('/review/start');
      else if (id === 'daily') payload = await api.post<LessonSession>('/daily/start');
      else if (id === 'practice') payload = await api.post<LessonSession>('/learn/practice/start', skill ? { skillId: skill } : {});
      else if (id === 'test') {
        if (!skill) throw new ApiError(400, 'Pick a unit to jump to from the Learn path.');
        payload = await api.post<LessonSession>(`/learn/skills/${skill}/test/start`);
      } else payload = await api.post<LessonSession>(`/learn/lessons/${id}/start`);
      setSession(payload);
      setChallenge(payload.challenge);
      setHearts(payload.progress.hearts);
      setProgress({ solved: payload.progress.solved, total: payload.progress.total });
      setMistakes(0);
      setCombo(0);
      setBestCombo(0);
      setSummary(null);
      setFeedback(null);
      setAnswer(null);
      setReady(false);
      setOutOfHearts(false);
      setIntro(id !== 'review');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not start this session.');
    }
  }, [id, skill]);

  useEffect(() => {
    start();
  }, [start]);

  async function resync() {
    if (!session) return;
    try {
      const payload = await api.get<LessonSession & { completed?: boolean }>(`/lesson-sessions/${session.sessionId}`);
      setChallenge(payload.challenge);
      setHearts(payload.progress.hearts);
      setProgress({ solved: payload.progress.solved, total: payload.progress.total });
      setFeedback(null);
      setAnswer(null);
      setReady(false);
      setError(null);
    } catch {
      // keep the current error message
    }
  }

  async function submit(skip = false) {
    if (!session || !challenge) return;
    setBusy(true);
    setError(null);
    setCodeUnavailable(false);
    try {
      const payload = await api.post<AnswerResponse>(`/lesson-sessions/${session.sessionId}/answer`, {
        challengeId: challenge.id,
        ...(skip ? { skip: true } : { answer }),
      });
      setFeedback(payload);
      if (!payload.result.correct && !payload.result.skipped) setMistakes((count) => count + 1);
      if (payload.result.skipped) {
        setCombo(0);
      } else if (payload.result.correct) {
        const next = combo + 1;
        setCombo(next);
        setBestCombo((best) => Math.max(best, next));
        play(next >= 3 && (next === 3 || next % 5 === 0) ? 'combo' : 'correct');
      } else {
        setCombo(0);
        play('wrong');
      }
      setHearts(payload.hearts);
      setProgress({ solved: payload.progress.solved, total: payload.progress.total });
    } catch (caught) {
      const details = caught instanceof ApiError ? (caught.details as { hearts?: number; stale?: boolean } | undefined) : undefined;
      if (caught instanceof ApiError && caught.status === 409 && details?.hearts === 0) setOutOfHearts(true);
      if (caught instanceof ApiError && caught.status === 409 && details?.stale) {
        await resync();
        return;
      }
      // Code execution can be briefly unavailable; let the learner move on.
      if (caught instanceof ApiError && challenge.type === 'frq' && (caught.status >= 500 || caught.status === 0)) {
        setCodeUnavailable(true);
      }
      setError(caught instanceof ApiError ? caught.message : 'Could not check that answer.');
    } finally {
      setBusy(false);
    }
  }

  function advance() {
    if (!feedback) return;
    if (feedback.complete) {
      setSummary(feedback.summary);
      refresh();
      return;
    }
    setChallenge(feedback.next);
    setFeedback(null);
    setAnswer(null);
    setReady(false);
    setError(null);
    setCodeUnavailable(false);
  }

  const exit = () => router.replace('/(tabs)/learn');

  // Desktop shortcut: Enter checks the answer, then continues. Ctrl/Cmd+Enter works inside the code editor.
  const keyActions = useRef({ submit, advance, canSubmit: false, hasFeedback: false, inIntro: false, startIntro: () => {} });
  keyActions.current = {
    submit,
    advance,
    canSubmit: ready && !busy && !feedback,
    hasFeedback: Boolean(feedback) && !busy,
    inIntro: intro && !summary,
    startIntro: () => setIntro(false),
  };
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT');
      if (typing && !(event.ctrlKey || event.metaKey)) return;
      const actions = keyActions.current;
      let action: (() => void) | null = null;
      if (actions.inIntro) action = actions.startIntro;
      else if (actions.hasFeedback) action = actions.advance;
      else if (actions.canSubmit) action = () => actions.submit();
      if (!action) return;
      // Capture phase + stopPropagation so a focused button does not also fire on the same Enter.
      event.preventDefault();
      event.stopPropagation();
      action();
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, []);

  if (error && !session) {
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl }}>
          <Mascot mood="think" size={88} />
          <ErrorNote message={error} onRetry={start} />
          <Button label="Back to my path" variant="secondary" onPress={exit} />
        </View>
      </Screen>
    );
  }
  if (!session) return <Loading label="Loading…" />;

  const mode: SessionMode = session.mode ?? 'lesson';

  if (summary) {
    return <SummaryView summary={summary} mode={summary.mode ?? mode} onRetry={start} bestCombo={bestCombo} />;
  }

  if (outOfHearts) {
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl }}>
          <Mascot mood="sad" size={96} />
          <Text style={type.display}>Out of hearts</Text>
          <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>
            Hearts refill every 25 minutes. Finish a practice or review session to earn one back right away.
          </Text>
          <Card style={{ width: '100%' }}>
            <Text style={type.body}>Wrong answers cost one heart. Practice never costs anything.</Text>
          </Card>
          <Button label="Practise instead (free)" onPress={() => router.replace('/lesson/practice')} />
          <Button label="Review instead" variant="secondary" onPress={() => router.replace('/lesson/review')} />
          <Button label="Back to Home" variant="ghost" onPress={() => router.replace('/(tabs)')} />
        </View>
      </Screen>
    );
  }

  const total = progress.total || 1;
  const percent = Math.min(1, progress.solved / total);

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable onPress={exit} accessibilityLabel="Close">
          <Text style={{ fontSize: 22, color: colors.textFaint }}>✕</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <ProgressBar value={percent} />
        </View>
        {mode === 'test' && session.test ? (
          <Text style={styles.lives} accessibilityLabel={`${session.test.maxMistakes - mistakes} mistakes left`}>
            {'♥'.repeat(Math.max(0, session.test.maxMistakes - mistakes))}
            <Text style={{ color: colors.border }}>{'♥'.repeat(Math.min(session.test.maxMistakes, mistakes))}</Text>
          </Text>
        ) : mode === 'practice' || mode === 'daily' ? (
          <Text style={styles.freeTag}>NO HEARTS</Text>
        ) : (
          <Hearts hearts={hearts} />
        )}
      </View>

      {intro && (mode === 'practice' || mode === 'test' || mode === 'daily') ? (
        <ModeIntro session={session} onStart={() => setIntro(false)} />
      ) : null}

      {intro && (mode === 'practice' || mode === 'test' || mode === 'daily') ? null : intro && session.lesson ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ alignItems: 'center', gap: spacing.sm }}>
            <Mascot mood="happy" size={80} />
            <Text style={[type.display, { textAlign: 'center' }]}>{session.lesson.intro.title}</Text>
            <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{session.lesson.intro.body}</Text>
          </View>
          {session.lesson.intro.sample ? <CodeBlock code={session.lesson.intro.sample} /> : null}
          <Card tone="muted">
            <Text style={type.small}>
              {session.lesson.title} · {progress.total} challenges · answer with taps first, then code.
            </Text>
          </Card>
          <Button label="Let's go" onPress={() => setIntro(false)} />
        </View>
      ) : challenge ? (
        <View style={{ gap: spacing.lg }}>
          <View style={styles.questionMeta}>
            <Text style={type.tiny}>
              {Math.min(feedback ? progress.solved : progress.solved + 1, total)} / {total}
            </Text>
            <Text style={type.tiny}>{challenge.type.replace('-', ' ').toUpperCase()}</Text>
          </View>

          <QuestionCard
            challenge={challenge}
            onChange={(payload, complete) => {
              setAnswer(payload);
              setReady(Boolean(complete));
            }}
            disabled={Boolean(feedback) || busy}
            running={busy && challenge.type === 'frq'}
            language="python"
          />

          {feedback ? (
            <FeedbackBanner
              skipped={Boolean(feedback.result.skipped)}
              correct={feedback.result.correct}
              expected={feedback.result.expected}
              explanation={feedback.result.explanation}
              onContinue={advance}
              last={feedback.complete}
              mode={mode}
              combo={combo}
            />
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Button
                label={challenge.type === 'frq' ? 'Run & check' : 'Check'}
                onPress={() => submit()}
                disabled={!ready}
                loading={busy}
              />
              {challenge.type === 'frq' ? (
                <Button
                  label={codeUnavailable ? 'Skip for now (no heart lost)' : 'Skip this coding question'}
                  variant="ghost"
                  small
                  disabled={busy}
                  onPress={() => submit(true)}
                />
              ) : null}
            </View>
          )}
          {error ? <Text style={[type.small, { color: colors.redDark }]}>{error}</Text> : null}
        </View>
      ) : (
        <Text style={type.body}>This lesson has no questions yet.</Text>
      )}
    </Screen>
  );
}

function FeedbackBanner({
  skipped,
  correct,
  expected,
  explanation,
  onContinue,
  last,
  mode,
  combo,
}: {
  skipped: boolean;
  correct: boolean;
  expected: string;
  explanation: string;
  onContinue: () => void;
  last: boolean;
  mode: SessionMode;
  combo: number;
}) {
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 7, tension: 80, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [enter]);
  const motion = {
    opacity: enter,
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }],
  };
  const finishLabel = mode === 'test' ? 'See result' : mode === 'lesson' ? 'Finish lesson' : 'Finish';
  const [praise] = useState(() => ['Nice!', 'Exactly right!', 'You got it!'][Math.floor(Math.random() * 3)]);
  if (skipped) {
    return (
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[styles.feedback, motion, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Mascot mood="think" size={48} />
          <View style={{ flex: 1 }}>
            <Text style={type.heading}>Skipped</Text>
            <Text style={type.small}>No heart lost. {explanation}</Text>
          </View>
        </View>
        <Button label={last ? finishLabel : 'Continue'} onPress={onContinue} variant="secondary" />
      </Animated.View>
    );
  }
  const mood: MascotMood = correct ? (combo >= 3 ? 'cheer' : 'happy') : 'sad';
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.feedback,
        motion,
        { backgroundColor: correct ? colors.greenSoft : colors.redSoft, borderColor: correct ? colors.green : colors.red },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Mascot mood={mood} size={48} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Text style={[type.heading, { color: correct ? colors.greenDark : colors.redDark }]}>
              {correct ? praise : 'Not quite'}
            </Text>
            {correct && combo >= 2 ? (
              <View style={styles.comboChip}>
                <Text style={styles.comboText}>🔥 {combo} IN A ROW</Text>
              </View>
            ) : null}
          </View>
          <Text style={type.small}>{explanation}</Text>
        </View>
      </View>
      {!correct ? (
        <Card tone="muted" style={styles.expected}>
          <Text style={type.tiny}>THE ANSWER</Text>
          <Text style={styles.expectedText}>{expected}</Text>
        </Card>
      ) : null}
      <Button label={last ? finishLabel : 'Continue'} onPress={onContinue} variant={correct ? 'primary' : 'secondary'} />
    </Animated.View>
  );
}

function ModeIntro({ session, onStart }: { session: LessonSession; onStart: () => void }) {
  const isTest = session.mode === 'test';
  const isDaily = session.mode === 'daily';
  const total = session.progress.total;
  const daily = session.daily;
  let heading = 'Practice';
  let body = session.weakSpots
    ? `${session.weakSpots} of these ${total} questions tripped you up before. Let's make them stick.`
    : `${total} questions from lessons you have finished. A quick way to keep them fresh.`;
  if (isTest) {
    heading = `Jump to ${session.test?.skillTitle ?? 'this unit'}`;
    body = `Answer ${total} questions. ${session.test?.maxMistakes ?? 3} mistakes ends the test, but it never costs hearts.`;
  } else if (isDaily) {
    heading = 'Daily challenge';
    body = daily?.done
      ? `You already claimed today's bonus. Play again for practice XP, or come back tomorrow for a new set.`
      : `${total} quick questions${daily?.skills?.length ? ` on ${daily.skills.join(', ')}` : ''}. Finish for +${daily?.bonusXp ?? 25} bonus XP.`;
  }
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ alignItems: 'center', gap: spacing.sm }}>
        <Mascot mood={isTest ? 'think' : isDaily ? 'cheer' : 'happy'} size={88} />
        <Text style={[type.display, { textAlign: 'center' }]} accessibilityRole="header">
          {heading}
        </Text>
        <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{body}</Text>
      </View>
      <Card tone="muted" style={{ gap: spacing.sm }}>
        {isTest ? (
          <>
            <Text style={type.heading}>Pass to open</Text>
            <Text style={type.body}>{(session.test?.unlocks ?? []).join(' · ')}</Text>
            <Text style={type.small}>You can still take the practice and challenge lessons in those units later.</Text>
          </>
        ) : isDaily ? (
          <>
            <Text style={type.body}>❤️ No hearts lost for mistakes</Text>
            <Text style={type.body}>☀️ +{daily?.bonusXp ?? 25} XP bonus, once a day</Text>
            <Text style={type.body}>🗓️ Daily streak: {daily?.streak ?? 0} day{daily?.streak === 1 ? '' : 's'}</Text>
          </>
        ) : (
          <>
            <Text style={type.body}>❤️ No hearts lost for mistakes</Text>
            <Text style={type.body}>⭐ Half XP for each correct answer</Text>
            <Text style={type.body}>💗 Finish to win back a heart</Text>
          </>
        )}
      </Card>
      <Button label={isTest ? 'Start test' : isDaily ? 'Start challenge' : 'Start practice'} onPress={onStart} />
      <Button label="Not now" variant="ghost" onPress={() => router.replace(isDaily ? '/(tabs)' : '/(tabs)/learn')} />
    </View>
  );
}

function SummaryView({
  summary,
  mode,
  onRetry,
  bestCombo,
}: {
  summary: LessonSummary;
  mode: SessionMode;
  onRetry: () => void;
  bestCombo: number;
}) {
  const accuracy = Math.round(summary.accuracy * 100);
  const failedTest = mode === 'test' && !summary.passed;
  const leveledUp = Boolean(summary.level && summary.level.after > summary.level.before);
  const goalReached = Boolean(summary.dailyGoal?.justReached);
  const perfect = summary.mistakes === 0 && !summary.skipped && !failedTest;
  const title = {
    lesson: perfect ? 'Perfect lesson!' : 'Lesson complete!',
    review: 'Review cleared',
    practice: 'Practice done!',
    daily: 'Daily challenge done!',
    test: summary.passed ? 'You jumped ahead!' : 'Not this time',
  }[mode];
  let message: string;
  if (mode === 'test') {
    message = summary.passed
      ? 'Those units are open now. Their practice and challenge lessons are waiting when you want them.'
      : 'Three mistakes ends the test. Work through the path instead, or try again when you are ready.';
  } else if (perfect) {
    message = 'A perfect run. That is how streaks are built.';
  } else if (summary.mistakes === 0) {
    message = 'Nicely done. Come back to the coding question any time.';
  } else {
    message = 'Mistakes are the ones you remember. They will come back in review.';
  }

  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (failedTest) play('wrong');
    else if (leveledUp) play('levelUp');
    else play('complete');
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [failedTest, leveledUp, pop]);
  const popStyle = {
    opacity: pop,
    transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
          <Animated.View style={popStyle}>
            <Mascot mood={failedTest ? 'sad' : 'cheer'} size={120} />
          </Animated.View>
          <Text style={[type.display, { textAlign: 'center' }]} accessibilityRole="header">
            {title}
          </Text>
          <Text style={[type.body, { color: colors.textMuted, textAlign: 'center' }]}>{message}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Card style={styles.summaryTile}>
            <Text style={[type.display, { color: colors.yellow }]}>+{summary.xpEarned}</Text>
            <Text style={type.tiny}>XP EARNED</Text>
          </Card>
          <Card style={styles.summaryTile}>
            <Text style={[type.display, { color: accuracy >= 80 ? colors.green : colors.orange }]}>{accuracy}%</Text>
            <Text style={type.tiny}>ACCURACY</Text>
          </Card>
          <Card style={styles.summaryTile}>
            <Text style={[type.display, { color: colors.orange }]}>🔥{summary.streak}</Text>
            <Text style={type.tiny}>DAY STREAK</Text>
          </Card>
        </View>

        {summary.daily ? (
          <Card style={[styles.celebrate, { borderColor: colors.orange, backgroundColor: colors.orangeSoft }]}>
            <Text style={{ fontSize: 34 }}>☀️</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.heading, { color: colors.orange }]}>
                {summary.daily.bonus > 0 ? `+${summary.daily.bonus} XP daily bonus` : 'Bonus already claimed today'}
              </Text>
              <Text style={type.small}>
                Daily streak: {summary.daily.streak} day{summary.daily.streak === 1 ? '' : 's'}. A new set unlocks tomorrow.
              </Text>
            </View>
          </Card>
        ) : null}

        {leveledUp && summary.level ? (
          <Card style={[styles.celebrate, { borderColor: colors.purple, backgroundColor: colors.purpleSoft }]}>
            <Text style={{ fontSize: 34 }}>🆙</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.heading, { color: colors.purple }]}>Level {summary.level.after} reached!</Text>
              <Text style={type.small}>You are now a {summary.level.title}. Keep going for level {summary.level.after + 1}.</Text>
            </View>
          </Card>
        ) : null}

        {goalReached && summary.dailyGoal ? (
          <Card style={[styles.celebrate, { borderColor: colors.success, backgroundColor: colors.successSoft }]}>
            <Text style={{ fontSize: 34 }}>🎯</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.heading, { color: colors.success }]}>Daily goal complete</Text>
              <Text style={type.small}>
                {summary.dailyGoal.todayXp} / {summary.dailyGoal.goal} XP today. Your streak is safe.
              </Text>
            </View>
          </Card>
        ) : null}

        {bestCombo >= 3 ? (
          <Card style={[styles.celebrate, { borderColor: colors.orange, backgroundColor: colors.orangeSoft }]}>
            <Text style={{ fontSize: 34 }}>🔥</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.heading, { color: colors.orange }]}>{bestCombo} in a row</Text>
              <Text style={type.small}>Your best combo this session.</Text>
            </View>
          </Card>
        ) : null}

        {summary.newBadges.length > 0 ? (
          <Card style={[styles.celebrate, { borderColor: colors.yellow, backgroundColor: colors.orangeSoft }]}>
            <Text style={{ fontSize: 34 }}>🏅</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.heading}>New badge{summary.newBadges.length > 1 ? 's' : ''} unlocked</Text>
              <Text style={type.body}>{summary.newBadges.join(', ')}</Text>
            </View>
          </Card>
        ) : null}

        {failedTest ? (
          <>
            <Button label="Try again" onPress={onRetry} />
            <Button label="Back to my path" variant="secondary" onPress={() => router.replace('/(tabs)/learn')} />
          </>
        ) : (
          <>
            {mode === 'daily' ? (
              <Button label="Back home" onPress={() => router.replace('/(tabs)')} />
            ) : (
              <Button label="Continue my path" onPress={() => router.replace('/(tabs)/learn')} />
            )}
            {mode === 'daily' ? (
              <Button label="Go to my path" variant="ghost" onPress={() => router.replace('/(tabs)/learn')} />
            ) : mode === 'practice' ? (
              <Button label="Practise more" variant="secondary" onPress={onRetry} />
            ) : (
              <Button label="Home" variant="ghost" onPress={() => router.replace('/(tabs)')} />
            )}
          </>
        )}
      </Screen>
      {failedTest ? null : <Confetti count={leveledUp || perfect ? 90 : 60} />}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  questionMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  feedback: { borderWidth: 2, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  expected: { padding: spacing.md },
  expectedText: { fontFamily: 'monospace', fontSize: 13, color: colors.text },
  summaryTile: { flex: 1, alignItems: 'center', paddingVertical: spacing.lg },
  comboChip: { backgroundColor: colors.orange, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  comboText: { color: colors.white, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  celebrate: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 2 },
  lives: { fontSize: 20, color: colors.red, fontWeight: '800', letterSpacing: 1 },
  freeTag: { fontSize: 11, fontWeight: '800', color: colors.orange, letterSpacing: 0.6 },
  }),
);
