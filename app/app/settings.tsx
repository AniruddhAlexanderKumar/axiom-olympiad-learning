import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from '../src/api';
import { useAuth } from '../src/auth';
import { BackHeader, Button, Card, Chip, ErrorNote, Loading, Screen, SectionTitle } from '../src/components/ui';
import { isSoundOn, setSoundOn } from '../src/feedback';
import { downloadReminder, formatHour, openGoogleCalendar } from '../src/reminders';
import { colors, radius, spacing, themed, type } from '../src/theme';
import { useTheme } from '../src/themeContext';
import type { Overview } from '../src/types';

const GOALS = [
  { id: 20, label: 'Casual · 20 XP' },
  { id: 50, label: 'Regular · 50 XP' },
  { id: 100, label: 'Serious · 100 XP' },
];
const REMINDER_HOURS = [8, 12, 17, 19, 21];

/** Every preference and account action in one place, grouped by what it affects. */
export default function SettingsScreen() {
  const { user, signOut, refresh } = useAuth();
  const theme = useTheme();
  const [data, setData] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [sound, setSound] = useState(isSoundOn);
  const [reminderHour, setReminderHour] = useState(19);
  const [reminderNote, setReminderNote] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordNote, setPasswordNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      const overview = await api.get<Overview>('/me');
      setData(overview);
      setName(overview.user.displayName);
    } catch (caught) {
      setLoadError(caught instanceof ApiError ? caught.message : 'Could not load your settings.');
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
    try {
      await api.patch('/me', patch);
      await refresh();
      await load();
      setMessage({ text: 'Saved.', ok: true });
    } catch (caught) {
      setMessage({ text: caught instanceof ApiError ? caught.message : 'Could not save that change.', ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function changePassword() {
    setPasswordNote(null);
    try {
      await api.post('/me/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordNote({ text: 'Password updated.', ok: true });
    } catch (caught) {
      setPasswordNote({ text: caught instanceof ApiError ? caught.message : 'Could not change your password.', ok: false });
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
    return (
      <Screen>
        <BackHeader title="Settings" fallback="/(tabs)/profile" />
        {loadError ? <ErrorNote message={loadError} onRetry={load} /> : <Loading label="Loading settings…" />}
      </Screen>
    );
  }

  const { stats } = data;

  return (
    <Screen>
      <BackHeader title="Settings" fallback="/(tabs)/profile" />
      {message ? (
        <Text style={[type.small, { color: message.ok ? colors.greenDark : colors.redDark }]} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}

      <View>
        <SectionTitle title="Learning" />
        <Card style={{ gap: spacing.md }}>
          <Field label="DAILY GOAL">
            {GOALS.map((goal) => (
              <Chip
                key={goal.id}
                label={goal.label}
                active={stats.dailyGoalXp === goal.id}
                tone={colors.green}
                onPress={() => save({ dailyGoalXp: goal.id })}
              />
            ))}
          </Field>
          <Field label="I'M HERE TO">
            {(
              [
                ['learn', 'Learn to code'],
                ['compete', 'Compete'],
                ['both', 'Both'],
              ] as const
            ).map(([goal, label]) => (
              <Chip key={goal} label={label} active={user?.goal === goal} tone={colors.purple} onPress={() => save({ goal })} />
            ))}
          </Field>
          <Field label="CONTEST LANGUAGE">
            {['python', 'java', 'javascript', 'cpp'].map((language) => (
              <Chip
                key={language}
                label={language === 'cpp' ? 'C++' : language === 'javascript' ? 'JavaScript' : language[0]!.toUpperCase() + language.slice(1)}
                active={stats.contestLanguage === language}
                tone={colors.blue}
                onPress={() => save({ contestLanguage: language })}
              />
            ))}
          </Field>
        </Card>
      </View>

      <View>
        <SectionTitle title="App" />
        <Card style={{ gap: spacing.md }}>
          <Field label="APPEARANCE">
            {(
              [
                ['system', '🖥️ System'],
                ['light', '☀️ Light'],
                ['dark', '🌙 Dark'],
              ] as const
            ).map(([id, label]) => (
              <Chip key={id} label={label} active={theme.preference === id} tone={colors.blue} onPress={() => theme.setPreference(id)} />
            ))}
          </Field>
          <Field label="SOUND EFFECTS">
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
          </Field>
          <Field label="DAILY REMINDER">
            {REMINDER_HOURS.map((hour) => (
              <Chip key={hour} label={formatHour(hour)} active={reminderHour === hour} tone={colors.purple} onPress={() => setReminderHour(hour)} />
            ))}
          </Field>
          <Text style={[type.small, { marginTop: -spacing.xs }]}>Adds a repeating event to your calendar so you never break your streak.</Text>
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
        <SectionTitle title="Account" />
        <Card style={{ gap: spacing.lg }}>
          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>DISPLAY NAME</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
              <TextInput
                value={name}
                onChangeText={setName}
                accessibilityLabel="Display name"
                maxLength={40}
                style={[styles.input, { flex: 1 }]}
                placeholderTextColor={colors.textFaint}
              />
              <Button
                label="Save"
                variant="secondary"
                small
                loading={busy}
                disabled={!name.trim() || name.trim() === user?.displayName}
                onPress={() => save({ displayName: name.trim() })}
              />
            </View>
            <Text style={type.small}>{user?.email}</Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={type.tiny}>CHANGE PASSWORD</Text>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Current password"
              accessibilityLabel="Current password"
              secureTextEntry
              style={styles.input}
              placeholderTextColor={colors.textFaint}
            />
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password (8+ characters)"
              accessibilityLabel="New password"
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
            {passwordNote ? (
              <Text style={[type.small, { color: passwordNote.ok ? colors.greenDark : colors.redDark }]}>{passwordNote.text}</Text>
            ) : null}
          </View>

          <Button
            label="Sign out"
            variant="secondary"
            onPress={async () => {
              await signOut();
              router.replace('/welcome');
            }}
          />

          <View style={{ gap: 6 }}>
            {deleting ? (
              <>
                <Text style={type.tiny}>DELETE ACCOUNT</Text>
                <Text style={type.small}>
                  This permanently deletes your account, XP, streaks and submissions. Enter your password to confirm.
                </Text>
                <TextInput
                  value={deletePassword}
                  onChangeText={setDeletePassword}
                  placeholder="Password"
                  accessibilityLabel="Password to confirm deletion"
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

      <Text style={[type.tiny, { textAlign: 'center' }]}>
        Lesson content is original sample material written for this app, not official contest papers.
      </Text>
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={type.tiny}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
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
