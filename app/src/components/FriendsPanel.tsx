import React, { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from '../api';
import { play } from '../feedback';
import { colors, radius, spacing, themed, type } from '../theme';
import type { FriendsPayload, Person } from '../types';
import { Button, Card, EmptyState, ErrorNote, Loading, Pill, SectionTitle } from './ui';

function initials(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

const AVATAR_COLORS = ['#1CB0F6', '#58CC02', '#CE82FF', '#FF9600', '#FF4B4B', '#00CD9C', '#6C63FF', '#FF86D0'];
function avatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]!;
}

export function Avatar({ person, size = 40 }: { person: Pick<Person, 'id' | 'name'>; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(person.id), alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: size * 0.42 }}>{initials(person.name)}</Text>
    </View>
  );
}

function activeLabel(person: Person): string {
  if (!person.lastActiveOn) return 'Not started yet';
  const days = Math.round((Date.now() - Date.parse(`${person.lastActiveOn}T12:00:00Z`)) / 86_400_000);
  if (days <= 0) return 'Active today';
  if (days === 1) return 'Active yesterday';
  return `Active ${days} days ago`;
}

interface FriendRace {
  code: string;
  problemId: string;
  problemTitle?: string;
  winnerName?: string | null;
  creator: { id: string; name: string };
  joiner: { id: string; name: string } | null;
}

export function FriendsPanel() {
  const [races, setRaces] = useState<FriendRace[]>([]);
  const [raceCode, setRaceCode] = useState('');
  const [raceError, setRaceError] = useState<string | null>(null);
  const [data, setData] = useState<FriendsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [friends, raceData] = await Promise.all([
        api.get<FriendsPayload>('/friends'),
        api.get<{ challenges: FriendRace[] }>('/friend-challenges').catch(() => ({ challenges: [] as FriendRace[] })),
      ]);
      setData(friends);
      setRaces(raceData.challenges);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load your friends.');
    }
  }, []);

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

  useEffect(() => {
    load();
  }, [load]);

  async function follow(friendCode: string) {
    setBusy(true);
    setNotice(null);
    try {
      const payload = await api.post<{ friend: { name: string }; alreadyFollowing: boolean; newBadges: string[] }>('/friends', {
        code: friendCode,
      });
      setCode('');
      play(payload.alreadyFollowing ? 'tap' : 'correct');
      const badge = payload.newBadges.length ? ` Badge unlocked: ${payload.newBadges.join(', ')}!` : '';
      setNotice({
        text: payload.alreadyFollowing ? `You already follow ${payload.friend.name}.` : `You are now following ${payload.friend.name}.${badge}`,
        ok: true,
      });
      await load();
    } catch (caught) {
      play('wrong');
      setNotice({ text: caught instanceof ApiError ? caught.message : 'Could not add that friend.', ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function followBack(person: Person) {
    setBusy(true);
    try {
      // Following back needs their code, which only they share; use the id route instead.
      await api.post(`/friends/follow-back/${person.id}`);
      play('correct');
      setNotice({ text: `You are now following ${person.name}.`, ok: true });
      await load();
    } catch (caught) {
      setNotice({ text: caught instanceof ApiError ? caught.message : 'Could not follow back.', ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function unfollow(person: Person) {
    setBusy(true);
    try {
      await api.delete(`/friends/${person.id}`);
      setNotice({ text: `Unfollowed ${person.name}.`, ok: true });
      await load();
    } catch (caught) {
      setNotice({ text: caught instanceof ApiError ? caught.message : 'Could not unfollow.', ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function shareCode() {
    if (!data) return;
    const message = `Learn to code with me on Zumi! Add my friend code ${data.code} in Profile → League & friends.`;
    try {
      if (Platform.OS === 'web') {
        const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (data: ShareData) => Promise<void> }) : null;
        if (nav?.share) {
          await nav.share({ title: 'Zumi', text: message, url: typeof location !== 'undefined' ? location.origin : undefined });
          return;
        }
        await nav?.clipboard?.writeText(data.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      await Share.share({ message });
    } catch {
      // The user closed the share sheet.
    }
  }

  async function copyCode() {
    if (!data) return;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(data.code);
        setCopied(true);
        play('tap');
        setTimeout(() => setCopied(false), 2000);
      } else {
        await Share.share({ message: data.code });
      }
    } catch {
      setNotice({ text: `Your code is ${data.code}.`, ok: true });
    }
  }

  if (error && !data) return <ErrorNote message={error} onRetry={load} />;
  if (!data) return <Loading label="Loading friends…" />;

  const hasFriends = data.following.length > 0;

  return (
    <View style={{ gap: spacing.lg }}>
      <Card style={{ gap: spacing.md }}>
        <Text style={type.tiny}>YOUR FRIEND CODE</Text>
        <View style={styles.codeRow}>
          <Text style={styles.code} selectable accessibilityLabel={`Your friend code is ${data.code.split('').join(' ')}`}>
            {data.code}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label={copied ? 'Copied!' : 'Copy'} variant="secondary" small onPress={copyCode} />
            <Button label="Share" small onPress={shareCode} />
          </View>
        </View>
        <Text style={type.small}>
          {data.followersCount > 0
            ? `${data.followersCount} ${data.followersCount === 1 ? 'person follows' : 'people follow'} you.`
            : 'Share it so friends can follow your progress.'}
        </Text>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={type.tiny}>ADD A FRIEND</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <TextInput
            value={code}
            onChangeText={(value) => setCode(value.toUpperCase())}
            placeholder="FRIEND CODE"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={12}
            accessibilityLabel="Friend code"
            onSubmitEditing={() => code.trim().length >= 4 && follow(code)}
            style={styles.input}
            placeholderTextColor={colors.textFaint}
          />
          <Button label="Follow" small loading={busy} disabled={code.trim().length < 4} onPress={() => follow(code)} />
        </View>
        {notice ? (
          <Text style={[type.small, { color: notice.ok ? colors.greenDark : colors.redDark }]} accessibilityLiveRegion="polite">
            {notice.text}
          </Text>
        ) : null}
      </Card>

      {data.suggestions.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle title="Follow back" />
          {data.suggestions.map((person) => (
            <View key={person.id} style={styles.row}>
              <Avatar person={person} />
              <View style={{ flex: 1 }}>
                <Text style={type.body} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={type.tiny}>FOLLOWS YOU · LEVEL {person.level}</Text>
              </View>
              <Button label="Follow" small disabled={busy} onPress={() => followBack(person)} />
            </View>
          ))}
        </View>
      ) : null}

      {hasFriends ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle title="This week" action={<Text style={type.tiny}>WEEK OF {data.weekStart}</Text>} />
          {data.leaderboard.map((person) => (
            <View key={person.id} style={[styles.row, person.isYou && styles.rowYou]}>
              <Text style={[type.heading, styles.rank, person.rank <= 3 && { color: colors.orange }]}>
                {person.rank === 1 ? '🥇' : person.rank === 2 ? '🥈' : person.rank === 3 ? '🥉' : person.rank}
              </Text>
              <Avatar person={person} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={type.body} numberOfLines={1}>
                  {person.name}
                  {person.isYou ? ' (you)' : ''}
                </Text>
                <Text style={type.tiny}>
                  🔥 {person.streak} · LV {person.level} · {person.league.toUpperCase()}
                </Text>
              </View>
              <Text style={[type.heading, { color: colors.blue }]}>{person.weeklyXp}</Text>
              <Text style={type.tiny}>XP</Text>
            </View>
          ))}
        </View>
      ) : (
        <EmptyState
          mood="happy"
          title="Learning is better with friends"
          body="Follow a friend with their code to race them on a weekly leaderboard and see their streaks."
          action={<Button label="Share my code" small onPress={shareCode} />}
        />
      )}

      {hasFriends ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle title={`Following · ${data.following.length}`} />
          {data.following.map((person) => (
            <View key={person.id} style={styles.row}>
              <Avatar person={person} />
              <View style={{ flex: 1 }}>
                <Text style={type.body} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={type.tiny}>
                  {activeLabel(person).toUpperCase()} · {person.xp} XP
                </Text>
              </View>
              {person.followsYou ? <Pill label="MUTUAL" color={colors.purple} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Unfollow ${person.name}`}
                disabled={busy}
                onPress={() => unfollow(person)}
                hitSlop={8}
                style={styles.unfollow}
              >
                <Text style={[type.tiny, { color: colors.textMuted }]}>UNFOLLOW</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <SectionTitle title="Problem races" />
        <Card style={{ gap: spacing.sm }}>
          <Text style={type.small}>Race a friend on the same contest problem. Start one from any problem page, or join with a code.</Text>
          {races.map((race) => (
            <View key={race.code} style={styles.raceRow}>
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
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <TextInput
              value={raceCode}
              onChangeText={(value) => setRaceCode(value.toUpperCase())}
              placeholder="RACE CODE"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
              accessibilityLabel="Race code"
              style={styles.input}
              placeholderTextColor={colors.textFaint}
            />
            <Button label="Join" variant="secondary" small disabled={raceCode.trim().length < 4} onPress={joinRace} />
          </View>
          {raceError ? <Text style={[type.small, { color: colors.redDark }]}>{raceError}</Text> : null}
        </Card>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
    code: { fontSize: 32, fontWeight: '900', letterSpacing: 6, color: colors.blue, fontFamily: 'monospace' },
    input: {
      flex: 1,
      borderWidth: 2,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 3,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
    },
    rowYou: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
    rank: { width: 30, textAlign: 'center' },
    raceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    unfollow: { paddingHorizontal: spacing.xs, paddingVertical: spacing.xs },
  }),
);
