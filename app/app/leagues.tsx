import { AppIcon, type AppIconName } from '../src/components/AppIcon';
import React, { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../src/api';
import { FriendsPanel } from '../src/components/FriendsPanel';
import { BackHeader, Card, ErrorNote, Loading, Pill, Screen } from '../src/components/ui';
import { colors, radius, spacing, type, themed } from '../src/theme';
import type { LeagueData } from '../src/types';

const TIER_ICON: Record<string, AppIconName> = { bronze: 'medal-outline', silver: 'medal-outline', gold: 'medal-outline', diamond: 'diamond-outline' };
type Tab = 'league' | 'friends';

export default function LeaguesScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'friends' ? 'friends' : 'league');
  const [data, setData] = useState<LeagueData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [friendsKey, setFriendsKey] = useState(0);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await api.get<LeagueData>('/me/leagues'));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load the league.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      setFriendsKey((key) => key + 1);
      if (params.tab === 'friends') setTab('friends');
    }, [load, params.tab]),
  );

  return (
    <Screen>
      <BackHeader title="League & friends" />
      <View style={styles.segment} accessibilityRole="tablist">
        {(
          [
            ['league', 'League'],
            ['friends', 'Friends'],
          ] as const
        ).map(([id, label]) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === id }}
            onPress={() => setTab(id)}
            style={[styles.segmentItem, tab === id && styles.segmentActive]}
          >
            <Text style={[styles.segmentLabel, tab === id && { color: colors.blue }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'friends' ? (
        <FriendsPanel key={friendsKey} />
      ) : error && !data ? (
        <ErrorNote message={error} onRetry={load} />
      ) : !data ? (
        <Loading label="Loading standings…" />
      ) : (
        <>
          <View style={{ gap: 2 }}>
            <Text style={type.display} accessibilityRole="header">
              <AppIcon name={TIER_ICON[data.tier] ?? 'trophy-outline'} /> {capitalise(data.tier)} League
            </Text>
            <Text style={type.small}>Week of {data.weekStart} · ranked by XP earned this week</Text>
          </View>

          <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={type.tiny}>YOUR WEEK</Text>
              <Text style={type.title}>{data.weeklyXp} XP</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={type.tiny}>GROUP SIZE</Text>
              <Text style={type.title}>{data.standings.length}</Text>
            </View>
          </Card>

          <View style={{ gap: spacing.sm }}>
            {data.standings.map((entry) => (
              <View
                key={entry.userId}
                accessibilityLabel={`Rank ${entry.rank}, ${entry.displayName}${entry.isYou ? ', you' : ''}, ${entry.xp} XP`}
                style={[
                  styles.row,
                  entry.isYou && styles.rowYou,
                  entry.zone === 'promotion' && styles.rowPromote,
                  entry.zone === 'demotion' && styles.rowDemote,
                ]}
              >
                <Text style={[type.heading, { width: 34 }]}>{entry.rank}</Text>
                <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
                  {entry.displayName}
                  {entry.isYou ? ' (you)' : ''}
                </Text>
                {entry.zone === 'promotion' ? <Pill label="PROMOTE" color={colors.greenDark} /> : null}
                {entry.zone === 'demotion' ? <Pill label="DEMOTE" color={colors.redDark} /> : null}
                <Text style={type.small}>{entry.xp} XP</Text>
              </View>
            ))}
          </View>

          <Card tone="muted">
            <Text style={type.small}>
              The top three move up a tier when the week resets. The bottom four move down. XP from lessons, reviews,
              daily challenges, problems and mock contests all counts.
            </Text>
          </Card>
        </>
      )}
    </Screen>
  );
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const styles = themed(() =>
  StyleSheet.create({
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 4,
      gap: 4,
    },
    segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.sm },
    segmentActive: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
    segmentLabel: { fontWeight: '800', fontSize: 14, color: colors.textMuted },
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
    rowPromote: { borderLeftWidth: 4, borderLeftColor: colors.green },
    rowDemote: { borderLeftWidth: 4, borderLeftColor: colors.red },
  }),
);
