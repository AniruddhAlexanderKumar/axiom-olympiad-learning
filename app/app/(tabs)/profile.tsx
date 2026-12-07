import { type AppIconName, BadgeIcon } from '../../src/components/AppIcon';
import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../../src/api';
import { useAuth } from '../../src/auth';
import { StreakHeatmap } from '../../src/components/StreakHeatmap';
import { Card, ErrorNote, Loading, NavRow, Pill, ProgressBar, Screen, SectionTitle, StatTile } from '../../src/components/ui';
import { colors, spacing, type, themed } from '../../src/theme';
import type { Badge, Overview } from '../../src/types';

const TIER_ICON: Record<string, AppIconName> = { bronze: 'medal-outline', silver: 'medal-outline', gold: 'medal-outline', diamond: 'diamond-outline' };

/** You at a glance, plus the three places to go from here: league and friends, achievements, settings. */
export default function ProfileScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [overview, badgeData] = await Promise.all([api.get<Overview>('/me'), api.get<{ badges: Badge[] }>('/me/badges')]);
      setData(overview);
      setBadges(badgeData.badges);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load your profile.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!data) {
    return <Screen>{error ? <ErrorNote message={error} onRetry={load} /> : <Loading label="Loading profile…" />}</Screen>;
  }

  const { stats, league } = data;
  const earnedFirst = [...badges].sort((a, b) => Number(b.earned) - Number(a.earned)).slice(0, 5);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: colors.green }]}>
          <Text style={styles.avatarLabel}>{(user?.displayName ?? 'A').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.title} numberOfLines={1}>
            {user?.displayName}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: 4 }}>
            <Pill label={`LEVEL ${stats.level.level}`} color={colors.greenDark} />
            <Pill label={stats.level.title.toUpperCase()} color={colors.purple} />
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={8}
          onPress={() => router.push('/settings')}
          style={styles.gear}
        >
          <Ionicons name="settings-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      <Card style={{ gap: spacing.md }}>
        <View style={styles.statsRow}>
          <StatTile label="Total XP" value={String(stats.xp)} accent={colors.yellow} />
          <StatTile label="Streak" value={`${stats.streak}d`} accent={colors.orange} />
          <StatTile label="Best" value={`${stats.longestStreak}d`} accent={colors.purple} />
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

      <Card style={{ paddingVertical: 0 }}>
        <NavRow
          icon={TIER_ICON[league.tier] ?? 'trophy-outline'}
          title="League & friends"
          subtitle={`${capitalise(league.tier)} League · ${league.rank ? `rank ${league.rank} of ${league.members}` : 'earn XP to join the board'}`}
          onPress={() => router.push('/leagues')}
        />
        <NavRow
          icon="medal-outline"
          title="Achievements"
          subtitle={`${data.badgesEarned} of ${data.badgesTotal} unlocked`}
          right={
            <View style={styles.badgeStrip}>
              {earnedFirst.slice(0, 3).map((badge) => (
                <View key={badge.id} style={{ opacity: badge.earned ? 1 : 0.4 }}>
                  <BadgeIcon symbol={badge.icon} size={16} />
                </View>
              ))}
            </View>
          }
          onPress={() => router.push('/achievements')}
        />
        <NavRow
          icon="settings-outline"
          title="Settings"
          subtitle="Daily goal, appearance, sound, reminders, account"
          onPress={() => router.push('/settings')}
          last
        />
      </Card>

      <View>
        <SectionTitle title="Streak history" />
        <Card>
          <StreakHeatmap days={data.heatmap} />
        </Card>
      </View>
    </Screen>
  );
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const styles = themed(() =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
    avatarLabel: { color: colors.white, fontSize: 24, fontWeight: '800' },
    gear: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    badgeStrip: { flexDirection: 'row', gap: 2 },
  }),
);
