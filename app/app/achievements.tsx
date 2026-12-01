import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../src/api';
import { Mascot } from '../src/components/Mascot';
import { Card, Loading, ProgressBar, Screen, ScreenError, SectionTitle } from '../src/components/ui';
import { colors, radius, spacing, themed, type } from '../src/theme';
import type { Badge } from '../src/types';

const SECTIONS: { id: NonNullable<Badge['category']>; title: string; blurb: string }[] = [
  { id: 'learn', title: '📘 Learning', blurb: 'Lessons, perfect runs and units on the Python path.' },
  { id: 'habit', title: '🔥 Habits', blurb: 'Streaks, daily challenges and XP milestones.' },
  { id: 'compete', title: '🏆 Competing', blurb: 'Contest problems and timed mock contests.' },
  { id: 'social', title: '🤝 Friends', blurb: 'Learning together.' },
];

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AchievementsScreen() {
  const [badges, setBadges] = useState<Badge[] | null>(null);
  const [error, setError] = useState<{ message: string; status: number } | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setBadges((await api.get<{ badges: Badge[] }>('/me/badges')).badges);
    } catch (caught) {
      setError({
        message: caught instanceof ApiError ? caught.message : 'Could not load your achievements.',
        status: caught instanceof ApiError ? caught.status : 0,
      });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (error && !badges) return <ScreenError message={error.message} status={error.status} onRetry={load} />;
  if (!badges) return <Loading label="Loading achievements…" />;

  const earned = badges.filter((badge) => badge.earned).length;
  // The closest unearned badge, to give a clear next target.
  const next = badges
    .filter((badge) => !badge.earned && badge.target)
    .sort((a, b) => (b.progress ?? 0) / (b.target ?? 1) - (a.progress ?? 0) / (a.target ?? 1))[0];

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
      >
        <Text style={[type.small, { color: colors.blue }]}>‹ Back</Text>
      </Pressable>

      <View style={styles.hero}>
        <Mascot mood={earned > 0 ? 'cheer' : 'happy'} size={76} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={type.display} accessibilityRole="header">
            Achievements
          </Text>
          <Text style={type.small}>
            {earned} of {badges.length} unlocked
          </Text>
          <ProgressBar value={earned / Math.max(1, badges.length)} color={colors.yellow} height={10} />
        </View>
      </View>

      {next ? (
        <Card style={[styles.next]}>
          <Text style={{ fontSize: 30 }}>{next.icon}</Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={type.tiny}>CLOSEST NEXT</Text>
            <Text style={type.heading}>{next.title}</Text>
            <Text style={type.small}>{next.description}</Text>
            <ProgressBar value={(next.progress ?? 0) / (next.target ?? 1)} height={8} color={colors.orange} />
          </View>
        </Card>
      ) : null}

      {SECTIONS.map((section) => {
        const items = badges.filter((badge) => (badge.category ?? 'learn') === section.id);
        if (items.length === 0) return null;
        return (
          <View key={section.id} style={{ gap: spacing.sm }}>
            <SectionTitle
              title={section.title}
              action={<Text style={type.tiny}>{items.filter((badge) => badge.earned).length}/{items.length}</Text>}
            />
            <Text style={[type.small, { marginTop: -4 }]}>{section.blurb}</Text>
            <View style={styles.grid}>
              {items.map((badge) => {
                const target = badge.target ?? 1;
                const progress = badge.progress ?? (badge.earned ? target : 0);
                return (
                  <View
                    key={badge.id}
                    style={[styles.badge, badge.earned ? styles.badgeEarned : null]}
                    accessibilityLabel={`${badge.title}. ${badge.description} ${
                      badge.earned ? 'Unlocked.' : `${progress} of ${target}.`
                    }`}
                  >
                    <View style={[styles.medal, badge.earned ? styles.medalEarned : null]}>
                      <Text style={{ fontSize: 30, opacity: badge.earned ? 1 : 0.35 }}>{badge.icon}</Text>
                    </View>
                    <Text style={[type.small, styles.badgeTitle, badge.earned && { color: colors.text }]} numberOfLines={2}>
                      {badge.title}
                    </Text>
                    <Text style={styles.badgeDesc} numberOfLines={3}>
                      {badge.description}
                    </Text>
                    {badge.earned ? (
                      <Text style={[type.tiny, { color: colors.greenDark }]}>✓ {formatDate(badge.earnedAt).toUpperCase()}</Text>
                    ) : (
                      <View style={{ alignSelf: 'stretch', gap: 3 }}>
                        <ProgressBar value={progress / target} height={6} color={colors.blue} />
                        <Text style={[type.tiny, { textAlign: 'center' }]}>
                          {progress}/{target}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    next: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 2, borderColor: colors.orange },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    badge: {
      width: '31.5%',
      minWidth: 100,
      flexGrow: 1,
      alignItems: 'center',
      gap: 6,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    badgeEarned: { backgroundColor: colors.card, borderColor: colors.yellow, borderWidth: 2 },
    medal: {
      width: 58,
      height: 58,
      borderRadius: 29,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    medalEarned: { backgroundColor: colors.orangeSoft },
    badgeTitle: { textAlign: 'center', fontWeight: '800', color: colors.textMuted },
    badgeDesc: { fontSize: 11, color: colors.textFaint, textAlign: 'center', fontWeight: '600' },
  }),
);
