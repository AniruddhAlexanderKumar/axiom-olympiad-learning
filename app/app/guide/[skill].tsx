import { AppIcon } from '../../src/components/AppIcon';
import React, { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../../src/api';
import { Mascot } from '../../src/components/Mascot';
import { Button, Card, CodeBlock, ErrorNote, Loading, Screen } from '../../src/components/ui';
import { colors, radius, spacing, type, themed } from '../../src/theme';
import type { LessonKind, SkillGuideData } from '../../src/types';

const KIND_LABEL: Record<LessonKind, string> = { core: 'LESSON', practice: 'PRACTICE', challenge: 'CHALLENGE' };

export default function GuideScreen() {
  const { skill } = useLocalSearchParams<{ skill: string }>();
  const [guide, setGuide] = useState<SkillGuideData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!skill) return;
    try {
      setError(null);
      setGuide(await api.get<SkillGuideData>(`/learn/skills/${skill}/guide`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load the tips.');
    }
  }, [skill]);

  useEffect(() => {
    load();
  }, [load]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/learn'));

  if (error && !guide) return <Screen><ErrorNote message={error} onRetry={load} /></Screen>;
  if (!guide) return <Loading label="Loading tips…" />;

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable onPress={back} accessibilityLabel="Back to path" hitSlop={10}>
          <AppIcon name="close-outline" size={22} />
        </Pressable>
        <Text style={type.tiny}>UNIT {guide.skill.unit} TIPS</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.hero}>
        <Mascot mood="think" size={72} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={type.title}>{guide.skill.title}</Text>
          <Text style={type.small}>{guide.skill.summary}</Text>
        </View>
      </View>

      <Text style={styles.section}>Key ideas</Text>
      {guide.keyIdeas.map((idea) => (
        <Card key={idea.lessonId} style={{ gap: spacing.sm }}>
          <Text style={type.tiny}>
            {KIND_LABEL[idea.kind]} · {idea.lessonTitle.toUpperCase()}
          </Text>
          <Text style={type.heading}>{idea.title}</Text>
          <Text style={type.body}>{idea.body}</Text>
          {idea.sample ? <CodeBlock code={idea.sample} /> : null}
        </Card>
      ))}

      {guide.tips.length > 0 ? <Text style={styles.section}>Tips</Text> : null}
      {guide.tips.map((tip, index) => (
        <Card key={tip.title} tone="blue" style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={styles.tipNumber}>
              <Text style={styles.tipNumberText}>{index + 1}</Text>
            </View>
            <Text style={[type.heading, { flex: 1 }]}>{tip.title}</Text>
          </View>
          <Text style={type.body}>{tip.body}</Text>
          {tip.code ? <CodeBlock code={tip.code} /> : null}
        </Card>
      ))}

      {guide.mistakes.length > 0 ? <Text style={styles.section}>Common mistakes</Text> : null}
      {guide.mistakes.length > 0 ? (
        <Card style={[{ gap: spacing.md }, styles.mistakes]}>
          {guide.mistakes.map((mistake) => (
            <View key={mistake} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <AppIcon name="warning-outline" size={16} />
              <Text style={[type.body, { flex: 1 }]}>{mistake}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Button label="Back to my path" onPress={back} />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  section: { fontSize: 13, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.8, textTransform: 'uppercase', marginTop: spacing.sm },
  tipNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipNumberText: { color: colors.white, fontWeight: '800' },
  mistakes: { backgroundColor: colors.orangeSoft, borderColor: colors.orangeBorder, borderRadius: radius.lg },
  }),
);
