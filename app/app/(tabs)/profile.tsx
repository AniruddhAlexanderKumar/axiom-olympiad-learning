import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { StreakHeatmap } from '../../src/components/StreakHeatmap';
import {
  Button,
  Card,
  Chip,
  ErrorNote,
  Loading,
  Pill,
  ProgressBar,
  Screen,
  SectionTitle,
  StatTile,
} from '../../src/components/ui';
import { colors, radius, spacing, type, themed } from '../../src/theme';
import type { Badge, Overview } from '../../src/types';
import { useTheme } from '../../src/themeContext';
import { isSoundOn, setSoundOn } from '../../src/feedback';
import { downloadReminder, formatHour, openGoogleCalendar } from '../../src/reminders';

interface FriendChallenge {
  code: string;
  problemId: string;
  problemTitle?: string;
  winnerName?: string | null;
  creator: { id: string; name: string };
  joiner: { id: string; name: string } | null;
  winnerId: string | null;
}

const REMINDER_HOURS = [8, 12, 17, 19, 21];

const GOALS = [
  { id: 20, label: 'Casual · 20 XP' },
  { id: 50, label: 'Regular · 50 XP' },
  { id: 100, label: 'Serious · 100 XP' },
];

export default function ProfileScreen() {
  const { user, signOut, refresh } = useAuth();
  const theme = useTheme();
  const [sound, setSound] = useState(isSoundOn);
  const [reminderHour, setReminderHour] = useState(19);
  const [reminderNote, setReminderNote] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [races, setRaces] = useState<FriendChallenge[]>([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [raceCode, setRaceCode] = useState('');
  const [raceError, setRaceError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [overview, badgeData, raceData] = await Promise.all([
        api.get<Overview>('/me'),
        api.get<{ badges: Badge[] }>('/me/badges'),
        api.get<{ challenges: FriendChallenge[] }>('/friend-challenges'),
      ]);
      setData(overview);
      setBadges(badgeData.badges);
      setRaces(raceData.challenges);
      setName(overview.user.displayName);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load your profile.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await api.patch('/me', patch);
      await refresh();
      await load();
      setMessage('Saved.');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not save that change.');
    } finally {
      setBusy(false);
    }
  }

  async function joinRace() {
    setRaceError(null);
    try {
      const payload = await api.post<{ problemId: string }>('/friend-challenges/join', { code: raceCode.trim() });
      setRaceCode('');
      router.push(`/problem/${payload.problemId}`);
    } catch (caught) {
      setRaceError(caught instanceof ApiError ? caught.message : 'Could not join that race.');
    }
  }

  async function changePassword() {
    setPasswordMessage(null);
    setPasswordError(null);
    try {
      await api.post('/me/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage('Password updated.');
    } catch (caught) {
      setPasswordError(caught instanceof ApiError ? caught.message : 'Could not change your password.');
    }
  }

  async function deleteAccount() {
    setDeleteError(null);
    try {
      await api.post('/me/delete', { password: deletePassword });
      await signOut();
      router.replace('/welcome');
    } catch (caught) {
      setDeleteError(caught instanceof ApiError ? caught.message : 'Could not delete your account.');
    }
  }

  if (!data) {
    return <Screen>{error ? <ErrorNote message={error} onRetry={load} /> : <Loading label="Loading profile…" />}</Screen>;
  }

  const { stats } = data;

  return (
    <Screen>
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: colors.green }]}>
          <Text style={styles.avatarLabel}>{(user?.displayName ?? 'A').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.title}>{user?.displayName}</Text>
          <Text style={type.small}>{user?.email}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: 4 }}>
            <Pill label={`LEVEL ${stats.level.level}`} color={colors.greenDark} />
            <Pill label={stats.leagueTier.toUpperCase()} color={colors.blue} />
          </View>
        </View>
        <Text style={{ fontSize: 32 }}>🔥</Text>
      </View>

      <Card style={{ gap: spacing.md }}>
        <View style={styles.statsRow}>
          <StatTile label="Total XP" value={String(stats.xp)} accent={colors.yellow} />
          <StatTile label="Streak" value={`${stats.streak}d`} accent={colors.orange} />
          <StatTile label="Best" value={`${stats.longestStreak}d`} accent={colors.purple} />
          <StatTile label="Badges" value={`${data.badgesEarned}`} accent={colors.greenDark} />
        </View>
        <View style={{ gap: 4 }}>
          <View style={styles.rowBetween}>
            <Text style={type.small}>Next level</Text>
            <Text style={type.small}>
              {stats.xp} / {stats.level.nextLevelXp} XP
            </Text>
          </View>
          <ProgressBar value={stats.level.progress} />
        </View>
      </Card>

      <View>
        <SectionTitle title="Streak history" />
        <Card>
          <StreakHeatmap days={data.heatmap} />
        </Card>
      </View>

      <View>
        <SectionTitle
          title={`Achievements · ${data.badgesEarned}/${data.badgesTotal}`}
          action={
            <Pressable accessibilityRole="link" onPress={() => router.push('/achievements')} hitSlop={8}>
              <Text style={[type.small, { color: colors.blue, fontWeight: '800' }]}>See all ›</Text>
            </Pressable>
          }
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Open achievements" onPress={() => router.push('/achievements')}>
          <Card style={{ gap: spacing.md }}>
            <View style={styles.badgeStrip}>
              {[...badges].sort((a, b) => Number(b.earned) - Number(a.earned)).slice(0, 8).map((badge) => (
                <View key={badge.id} style={[styles.badgeDot, badge.earned && styles.badgeDotEarned]}>
                  <Text style={{ fontSize: 18, opacity: badge.earned ? 1 : 0.3 }}>{badge.icon}</Text>
                </View>
              ))}
            </View>
            <ProgressBar value={data.badgesEarned / Math.max(1, data.badgesTotal)} color={colors.yellow} height={8} />
            <Text style={type.small}>
              {data.badgesEarned === 0
                ? 'Finish your first lesson to unlock your first badge.'
                : `${data.badgesEarned} unlocked. Tap to see what is next.`}
            </Text>
          </Card>
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Open friends" onPress={() => router.push('/(tabs)/leagues?tab=friends')}>
        <Card style={styles.linkCard}>
          <Text style={{ fontSize: 28 }}>🤝</Text>
          <View style={{ flex: 1 }}>
            <Text style={type.heading}>Friends</Text>
            <Text style={type.small}>Follow friends by code and race them on a weekly leaderboard.</Text>
          </View>
          <Text style={[type.title, { color: colors.blue }]}>›</Text>
        </Card>
      </Pressable>

      <View>
        <SectionTitle title="Daily reminder" />
        <Card style={{ gap: spacing.md }}>
          <Text style={type.small}>
            Add a repeating event to your calendar so you never break your streak. Pick a time:
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {REMINDER_HOURS.map((hour) => (
              <Chip key={hour} label={formatHour(hour)} active={reminderHour === hour} tone={colors.purple} onPress={() => setReminderHour(hour)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Button
              label="Google Calendar"
              small
              style={{ flexGrow: 1 }}
              onPress={() => {
                openGoogleCalendar(reminderHour);
                setReminderNote('Google Calendar opened in a new tab. Save the event there.');
              }}
            />
            {Platform.OS === 'web' ? (
              <Button
                label="Apple / Outlook (.ics)"
                variant="secondary"
                small
                style={{ flexGrow: 1 }}
                onPress={() => {
                  downloadReminder(reminderHour);
                  setReminderNote('Downloaded zumi-daily-reminder.ics. Open it to add the reminder.');
                }}
              />
            ) : null}
          </View>
          {reminderNote ? <Text style={[type.small, { color: colors.greenDark }]}>{reminderNote}</Text> : null}
        </Card>
      </View>

      <View>
        <SectionTitle title="Friend races" />
        <Card style={{ gap: spacing.sm }}>
          {races.map((race) => (
            <View key={race.code} style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={type.small}>
                  {race.creator.name} vs {race.joiner?.name ?? 'waiting for a friend…'}
                </Text>
                <Text style={type.tiny}>
                  {(race.problemTitle ?? race.problemId).toUpperCase()}
                  {race.winnerName ? ` · 🏁 ${race.winnerName.toUpperCase()} WON` : race.joiner ? ' · IN PROGRESS' : ''}
                </Text>
              </View>
              <Pill label={race.code} color={colors.purple} />
            </View>
          ))}
          {races.length === 0 ? (
            <Text style={type.small}>Create a race from any problem page, or enter a friend's code below.</Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <TextInput
              value={raceCode}
              onChangeText={(value) => setRaceCode(value.toUpperCase())}
              placeholder="RACE CODE"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
              style={[styles.input, { flex: 1, letterSpacing: 2 }]}
              placeholderTextColor={colors.textFaint}
            />
            <Button label="Join" variant="secondary" small disabled={raceCode.trim().length < 4} onPress={joinRace} />
          </View>
          {raceError ? <Text style={[type.small, { color: colors.redDark }]}>{raceError}</Text> : null}
        </Card>
      </View>

      <View>
        <SectionTitle title="Settings" />
        <Card style={{ gap: spacing.md }}>
          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>DISPLAY NAME</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              style={styles.input}
              placeholderTextColor={colors.textFaint}
            />
          </View>
          <Button
            label="Save name"
            variant="secondary"
            small
            loading={busy}
            disabled={!name.trim() || name.trim() === user?.displayName}
            onPress={() => save({ displayName: name.trim() })}
          />

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>DAILY GOAL</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {GOALS.map((goal) => (
                <Chip
                  key={goal.id}
                  label={goal.label}
                  active={stats.dailyGoalXp === goal.id}
                  tone={colors.green}
                  onPress={() => save({ dailyGoalXp: goal.id })}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>CONTEST LANGUAGE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {['python', 'java', 'javascript', 'cpp'].map((language) => (
                <Chip
                  key={language}
                  label={language === 'cpp' ? 'C++' : language}
                  active={stats.contestLanguage === language}
                  tone={colors.blue}
                  onPress={() => save({ contestLanguage: language })}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>GOAL</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {['learn', 'compete', 'both'].map((goal) => (
                <Chip
                  key={goal}
                  label={goal}
                  active={user?.goal === goal}
                  tone={colors.purple}
                  onPress={() => save({ goal })}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>APPEARANCE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {(
                [
                  ['system', '🖥️ System'],
                  ['light', '☀️ Light'],
                  ['dark', '🌙 Dark'],
                ] as const
              ).map(([id, label]) => (
                <Chip
                  key={id}
                  label={label}
                  active={theme.preference === id}
                  tone={colors.blue}
                  onPress={() => theme.setPreference(id)}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>SOUND EFFECTS</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {(
                [
                  [true, '🔊 On'],
                  [false, '🔇 Off'],
                ] as const
              ).map(([on, label]) => (
                <Chip
                  key={label}
                  label={label}
                  active={sound === on}
                  tone={colors.orange}
                  onPress={() => {
                    setSoundOn(on);
                    setSound(on);
                  }}
                />
              ))}
            </View>
          </View>

          {message ? <Text style={[type.small, { color: colors.greenDark }]}>{message}</Text> : null}
          {error ? <Text style={[type.small, { color: colors.redDark }]}>{error}</Text> : null}
        </Card>
      </View>

      <View>
        <SectionTitle title="Account" />
        <Card style={{ gap: spacing.md }}>
          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>CHANGE PASSWORD</Text>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Current password"
              secureTextEntry
              style={styles.input}
              placeholderTextColor={colors.textFaint}
            />
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password (8+ characters)"
              secureTextEntry
              style={styles.input}
              placeholderTextColor={colors.textFaint}
            />
            <Button
              label="Update password"
              variant="secondary"
              small
              disabled={!currentPassword || newPassword.length < 8}
              onPress={changePassword}
            />
            {passwordMessage ? <Text style={[type.small, { color: colors.greenDark }]}>{passwordMessage}</Text> : null}
            {passwordError ? <Text style={[type.small, { color: colors.redDark }]}>{passwordError}</Text> : null}
          </View>

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>DELETE ACCOUNT</Text>
            {deleting ? (
              <>
                <Text style={type.small}>
                  This permanently deletes your account, XP, streaks and submissions. Enter your password to confirm.
                </Text>
                <TextInput
                  value={deletePassword}
                  onChangeText={setDeletePassword}
                  placeholder="Password"
                  secureTextEntry
                  style={styles.input}
                  placeholderTextColor={colors.textFaint}
                />
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button label="Cancel" variant="ghost" small onPress={() => setDeleting(false)} style={{ flex: 1 }} />
                  <Button
                    label="Delete forever"
                    variant="danger"
                    small
                    disabled={!deletePassword}
                    onPress={deleteAccount}
                    style={{ flex: 1 }}
                  />
                </View>
                {deleteError ? <Text style={[type.small, { color: colors.redDark }]}>{deleteError}</Text> : null}
              </>
            ) : (
              <Button label="Delete my account" variant="ghost" small onPress={() => setDeleting(true)} />
            )}
          </View>
        </Card>
      </View>

      <Button
        label="Sign out"
        variant="secondary"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
      <Text style={[type.tiny, { textAlign: 'center' }]}>
        Lesson content is original sample material written for this app, not official contest papers.
      </Text>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avatarLabel: { color: colors.white, fontSize: 24, fontWeight: '800' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badgeStrip: { flexDirection: 'row', gap: 4, justifyContent: 'space-between' },
  badgeDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  badgeDotEarned: { backgroundColor: colors.orangeSoft, borderWidth: 2, borderColor: colors.yellow },
  linkCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badge: {
    width: 102,
    alignItems: 'center',
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  input: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  }),
);
