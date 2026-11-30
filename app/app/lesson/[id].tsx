import React, { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Mascot, type MascotMood } from '../../src/components/Mascot';
import { QuestionCard } from '../../src/components/QuestionCard';
import { Button, Card, CodeBlock, ErrorNote, Hearts, Loading, ProgressBar, Screen } from '../../src/components/ui';
import { colors, radius, spacing, type } from '../../src/theme';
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

  const start = useCallback(async () => {
    if (!id) return;
    setError(null);
    setSession(null);
    try {
      let payload: LessonSession;
      if (id === 'review') payload = await api.post<LessonSession>('/review/start');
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
    return <SummaryView summary={summary} mode={summary.mode ?? mode} onRetry={start} />;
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
        ) : mode === 'practice' ? (
          <Text style={styles.freeTag}>NO HEARTS</Text>
        ) : (
          <Hearts hearts={hearts} />
        )}
      </View>

      {intro && (mode === 'practice' || mode === 'test') ? (
        <ModeIntro session={session} onStart={() => setIntro(false)} />
      ) : null}

      {intro && (mode === 'practice' || mode === 'test') ? null : intro && session.lesson ? (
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
              {Math.min(progress.solved + 1, total)} / {total}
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
}: {
  skipped: boolean;
  correct: boolean;
  expected: string;
  explanation: string;
  onContinue: () => void;
  last: boolean;
  mode: SessionMode;
}) {
  const finishLabel = mode === 'test' ? 'See result' : mode === 'lesson' ? 'Finish lesson' : 'Finish';
  const [praise] = useState(() => ['Nice!', 'Exactly right!', 'You got it!'][Math.floor(Math.random() * 3)]);
  if (skipped) {
    return (
      <View style={[styles.feedback, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Mascot mood="think" size={48} />
          <View style={{ flex: 1 }}>
            <Text style={type.heading}>Skipped</Text>
            <Text style={type.small}>No heart lost. {explanation}</Text>
          </View>
        </View>
        <Button label={last ? finishLabel : 'Continue'} onPress={onContinue} variant="secondary" />
      </View>
    );
  }
  const mood: MascotMood = correct ? 'happy' : 'sad';
  return (
    <View style={[styles.feedback, { backgroundColor: correct ? '#DDF4FF' : '#FFECEC', borderColor: correct ? colors.green : colors.red }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Mascot mood={mood} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={[type.heading, { color: correct ? colors.greenDark : colors.redDark }]}>
            {correct ? praise : 'Not quite'}
          </Text>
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
    </View>
  );
}

function ModeIntro({ session, onStart }: { session: LessonSession; onStart: () => void }) {
  const isTest = session.mode === 'test';
  const total = session.progress.total;
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ alignItems: 'center', gap: spacing.sm }}>
        <Mascot mood={isTest ? 'think' : 'happy'} size={88} />
        <Text style={[type.display, { textAlign: 'center' }]}>
          {isTest ? `Jump to ${session.test?.skillTitle ?? 'this unit'}` : 'Practice'}
        </Text>
        <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>
          {isTest
            ? `Answer ${total} questions. ${session.test?.maxMistakes ?? 3} mistakes ends the test, but it never costs hearts.`
            : session.weakSpots
              ? `${session.weakSpots} of these ${total} questions tripped you up before. Let's make them stick.`
              : `${total} questions from lessons you have finished. A quick way to keep them fresh.`}
        </Text>
      </View>
      <Card tone="muted" style={{ gap: spacing.sm }}>
        {isTest ? (
          <>
            <Text style={type.heading}>Pass to open</Text>
            <Text style={type.body}>{(session.test?.unlocks ?? []).join(' · ')}</Text>
            <Text style={type.small}>You can still take the practice and challenge lessons in those units later.</Text>
          </>
        ) : (
          <>
            <Text style={type.body}>❤️ No hearts lost for mistakes</Text>
            <Text style={type.body}>⭐ Half XP for each correct answer</Text>
            <Text style={type.body}>💗 Finish to win back a heart</Text>
          </>
        )}
      </Card>
      <Button label={isTest ? 'Start test' : 'Start practice'} onPress={onStart} />
      <Button label="Not now" variant="ghost" onPress={() => router.replace('/(tabs)/learn')} />
    </View>
  );
}

function SummaryView({ summary, mode, onRetry }: { summary: LessonSummary; mode: SessionMode; onRetry: () => void }) {
  const accuracy = Math.round(summary.accuracy * 100);
  const failedTest = mode === 'test' && !summary.passed;
  const title = {
    lesson: 'Lesson complete!',
    review: 'Review cleared',
    practice: 'Practice done!',
    test: summary.passed ? 'You jumped ahead!' : 'Not this time',
  }[mode];
  let message: string;
  if (mode === 'test') {
    message = summary.passed
      ? 'Those units are open now. Their practice and challenge lessons are waiting when you want them.'
      : 'Three mistakes ends the test. Work through the path instead, or try again when you are ready.';
  } else if (summary.mistakes === 0 && !summary.skipped) {
    message = 'A perfect run. That is how streaks are built.';
  } else if (summary.mistakes === 0) {
    message = 'Nicely done. Come back to the coding question any time.';
  } else {
    message = 'Mistakes are the ones you remember. They will come back in review.';
  }
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
        <Mascot mood={failedTest ? 'sad' : 'cheer'} size={110} />
        <Text style={type.display}>{title}</Text>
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

      {summary.newBadges.length > 0 ? (
        <Card tone="muted">
          <Text style={type.heading}>New badge{summary.newBadges.length > 1 ? 's' : ''} unlocked</Text>
          <Text style={type.body}>{summary.newBadges.join(', ')}</Text>
        </Card>
      ) : null}

      {failedTest ? (
        <>
          <Button label="Try again" onPress={onRetry} />
          <Button label="Back to my path" variant="secondary" onPress={() => router.replace('/(tabs)/learn')} />
        </>
      ) : (
        <>
          <Button label="Continue my path" onPress={() => router.replace('/(tabs)/learn')} />
          {mode === 'practice' ? (
            <Button label="Practise more" variant="secondary" onPress={onRetry} />
          ) : (
            <Button label="Home" variant="ghost" onPress={() => router.replace('/(tabs)')} />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  questionMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  feedback: { borderWidth: 2, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  expected: { padding: spacing.md },
  expectedText: { fontFamily: 'monospace', fontSize: 13, color: colors.text },
  summaryTile: { flex: 1, alignItems: 'center', paddingVertical: spacing.lg },
  lives: { fontSize: 20, color: colors.red, fontWeight: '800', letterSpacing: 1 },
  freeTag: { fontSize: 11, fontWeight: '800', color: colors.orange, letterSpacing: 0.6 },
});
