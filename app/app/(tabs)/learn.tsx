import { AppIcon, type AppIconName } from '../../src/components/AppIcon';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../../src/api';
import { Mascot } from '../../src/components/Mascot';
import { Button, Chip, ErrorNote, Hearts, Loading, Screen } from '../../src/components/ui';
import { colors, radius, spacing, type, themed } from '../../src/theme';
import type { LearnData, LearnLesson, LessonKind, Skill } from '../../src/types';

/** One colour pair (face, shadow) per unit, Duolingo style. Mastered units turn gold. */
const UNIT_COLORS: [string, string][] = [
  ['#1CB0F6', '#1899D6'],
  ['#58CC02', '#46A302'],
  ['#CE82FF', '#A568CC'],
  ['#FF9600', '#CC7900'],
  ['#FF4B4B', '#D33131'],
  ['#00CD9C', '#00A47D'],
  ['#6C63FF', '#5148D6'],
  ['#FF86D0', '#D96BB0'],
  ['#2B70C9', '#1F57A0'],
];
const GOLD: [string, string] = ['#FFC800', '#E5A500'];
const locked = (): [string, string] => [colors.locked, colors.lockedDark];

const KIND_LABEL: Record<LessonKind, string> = { core: 'Lesson', practice: 'Practice', challenge: 'Challenge' };
const KIND_ICON: Record<LessonKind, AppIconName> = { core: 'star', practice: 'create-outline', challenge: 'trophy-outline' };
const KIND_HINT: Record<LessonKind, string> = {
  core: 'Learn the idea. Finishing it opens the next unit.',
  practice: 'More questions on the same idea.',
  challenge: 'The hardest questions, including a coding task.',
};

function unitColors(skill: Skill): [string, string] {
  if (skill.mastered) return GOLD;
  return UNIT_COLORS[(skill.unit - 1) % UNIT_COLORS.length] ?? UNIT_COLORS[0]!;
}

/** Sideways offset for the n-th node so the path winds left and right. */
function pathOffset(index: number): number {
  return Math.round(Math.sin(index * 0.95) * 72);
}

export default function LearnScreen() {
  const [data, setData] = useState<LearnData | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const unitY = useRef<Record<string, number>>({});
  const nodeY = useRef<Record<string, number>>({});
  const scrolledFor = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const payload = await api.get<LearnData>('/learn');
      setData(payload);
      setTrackId((current) => current ?? payload.activeTrackId);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load your path.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const currentId = data?.nextLesson?.lessonId ?? null;

  const scrollToCurrent = useCallback(() => {
    if (!currentId || !data?.nextLesson || scrolledFor.current === currentId) return;
    const unit = unitY.current[data.nextLesson.skillId];
    const node = nodeY.current[currentId];
    if (unit === undefined || node === undefined) return;
    scrolledFor.current = currentId;
    scrollRef.current?.scrollTo({ y: Math.max(0, unit + node - 220), animated: true });
  }, [currentId, data]);

  useEffect(() => {
    const timer = setTimeout(scrollToCurrent, 350);
    return () => clearTimeout(timer);
  }, [scrollToCurrent]);

  if (error && !data) return <Screen><ErrorNote message={error} onRetry={load} /></Screen>;
  if (!data) return <Loading label="Loading your path…" />;

  const track = data.tracks.find((entry) => entry.id === trackId) ?? data.tracks[0];
  if (!track) return <Screen><Text style={type.body}>No language tracks are available.</Text></Screen>;

  let globalIndex = 0;

  return (
    <Screen scrollRef={scrollRef}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.display}>Learn</Text>
          <Text style={type.small}>
            {track.completedLessons}/{track.totalLessons} lessons · {track.masteredSkills}/{track.skills.length} units mastered
          </Text>
        </View>
        <Hearts hearts={data.hearts} />
      </View>

      {data.tracks.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {data.tracks.map((entry) => (
            <Chip
              key={entry.id}
              label={entry.available ? entry.title : `${entry.title} · soon`}
              active={entry.id === track.id}
              tone={colors.blue}
              onPress={() => entry.available && setTrackId(entry.id)}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <ActionTile
          icon="barbell-outline"
          title="Practice"
          subtitle={data.practiceAvailable ? 'Weak spots first' : 'Finish a lesson first'}
          color={colors.orange}
          disabled={!data.practiceAvailable}
          onPress={() => router.push('/lesson/practice')}
        />
        <ActionTile
          icon="refresh-outline"
          title="Review"
          subtitle={data.reviewDue > 0 ? `${data.reviewDue} due now` : 'Nothing due'}
          color={colors.purple}
          disabled={data.reviewDue === 0}
          onPress={() => router.push('/lesson/review')}
        />
      </View>

      {track.skills.map((skill) => {
        const [face, edge] = skill.unlocked || skill.learned ? unitColors(skill) : locked();
        return (
          <View
            key={skill.id}
            style={{ gap: spacing.lg }}
            onLayout={(event) => {
              unitY.current[skill.id] = event.nativeEvent.layout.y;
              scrollToCurrent();
            }}
          >
            <UnitBanner skill={skill} face={face} edge={edge} />
            <View style={styles.path}>
              {skill.lessons.map((lesson) => {
                const offset = pathOffset(globalIndex);
                globalIndex += 1;
                const isCurrent = lesson.id === currentId;
                return (
                  <View
                    key={lesson.id}
                    style={styles.nodeRow}
                    onLayout={(event) => {
                      nodeY.current[lesson.id] = event.nativeEvent.layout.y;
                      scrollToCurrent();
                    }}
                  >
                    <View style={{ transform: [{ translateX: offset }], alignItems: 'center' }}>
                      {isCurrent ? <StartBubble color={face} /> : null}
                      <LessonNode
                        lesson={lesson}
                        face={lesson.unlocked ? face : locked()[0]}
                        edge={lesson.unlocked ? edge : locked()[1]}
                        current={isCurrent}
                        onPress={() => setSelected(selected === lesson.id ? null : lesson.id)}
                      />
                      <Text style={[styles.nodeLabel, !lesson.unlocked && { color: colors.textFaint }]} numberOfLines={1}>
                        {KIND_LABEL[lesson.kind]}
                      </Text>
                    </View>
                    {isCurrent ? (
                      <View style={[styles.mascot, offset > 0 ? { left: spacing.sm } : { right: spacing.sm }]} pointerEvents="none">
                        <Mascot mood="happy" size={58} />
                      </View>
                    ) : null}
                    {selected === lesson.id ? (
                      <LessonPopover lesson={lesson} skill={skill} color={face} onClose={() => setSelected(null)} />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}

      <View style={styles.finish}>
        <AppIcon name="trophy-outline" size={44} />
        <Text style={type.heading}>
          {track.masteredSkills === track.skills.length ? `You mastered ${track.title}!` : `Master every unit to finish ${track.title}`}
        </Text>
        <Text style={[type.small, { textAlign: 'center' }]}>
          Mastered units turn gold. Then put your skills to work in Compete.
        </Text>
      </View>

      {error ? <ErrorNote message={error} onRetry={load} /> : null}
    </Screen>
  );
}

function ActionTile({
  icon,
  title,
  subtitle,
  color,
  disabled,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  subtitle: string;
  color: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${subtitle}`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { borderColor: disabled ? colors.border : color, opacity: disabled ? 0.55 : 1 },
        pressed && { transform: [{ translateY: 2 }] },
      ]}
    >
      <AppIcon name={icon} size={26} />
      <View style={{ flex: 1 }}>
        <Text style={[type.heading, { fontSize: 16 }]}>{title}</Text>
        <Text style={type.small} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

function UnitBanner({ skill, face, edge }: { skill: Skill; face: string; edge: string }) {
  const locked = !skill.unlocked && !skill.learned;
  const textColor = locked ? colors.textMuted : colors.white;
  return (
    <View style={[styles.banner, { backgroundColor: face, borderBottomColor: edge }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.bannerUnit, { color: locked ? colors.textFaint : 'rgba(255,255,255,0.85)' }]}>
          UNIT {skill.unit} · {skill.lessonsDone}/{skill.lessonCount}
          {skill.mastered ? ' · MASTERED' : ''}
        </Text>
        <Text style={[styles.bannerTitle, { color: textColor }]}>{skill.title}</Text>
        <Text style={[type.small, { color: locked ? colors.textMuted : 'rgba(255,255,255,0.92)' }]}>{skill.summary}</Text>
        {skill.canTestOut ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/lesson/test', params: { skill: skill.id } })}
            style={styles.jump}
          >
            <Text style={styles.jumpLabel}><AppIcon name="play-skip-forward-outline" size={14} /> Jump here</Text>
          </Pressable>
        ) : null}
      </View>
      {skill.hasGuide ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tips for ${skill.title}`}
          onPress={() => router.push({ pathname: '/guide/[skill]', params: { skill: skill.id } })}
          style={[styles.guide, { borderColor: locked ? colors.borderStrong : 'rgba(255,255,255,0.6)' }]}
        >
          <AppIcon name="book-outline" size={18} />
          <Text style={[styles.guideLabel, { color: textColor }]}>TIPS</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function StartBubble({ color }: { color: string }) {
  return (
    <View style={[styles.bubble, { borderColor: colors.border }]}>
      <Text style={[styles.bubbleText, { color }]}>START</Text>
      <View style={styles.bubbleTail} />
    </View>
  );
}

function LessonNode({
  lesson,
  face,
  edge,
  current,
  onPress,
}: {
  lesson: LearnLesson;
  face: string;
  edge: string;
  current: boolean;
  onPress: () => void;
}) {
  const icon = !lesson.unlocked ? 'lock-closed-outline' : lesson.completed ? 'checkmark' : KIND_ICON[lesson.kind];
  return (
    <View style={[styles.ring, current && { borderColor: face }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${lesson.title}, ${KIND_LABEL[lesson.kind]}${lesson.completed ? ', done' : lesson.unlocked ? '' : ', locked'}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.node,
          { backgroundColor: face, borderBottomColor: edge },
          pressed && { borderBottomWidth: 2, marginTop: 4 },
        ]}
      >
        <AppIcon name={icon} size={24} />
      </Pressable>
    </View>
  );
}

function LessonPopover({
  lesson,
  skill,
  color,
  onClose,
}: {
  lesson: LearnLesson;
  skill: Skill;
  color: string;
  onClose: () => void;
}) {
  const position = skill.lessons.findIndex((entry) => entry.id === lesson.id) + 1;
  let lockedReason = '';
  if (!lesson.unlocked) {
    lockedReason = skill.unlocked
      ? 'Finish the lesson before this one to open it.'
      : 'Finish the first lesson of the previous unit, or jump here with a quick test.';
  }
  return (
    <View style={[styles.popover, { borderColor: lesson.unlocked ? color : colors.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.tiny}>
            {KIND_LABEL[lesson.kind].toUpperCase()} {position} OF {skill.lessons.length} · {lesson.challengeCount} QUESTIONS
          </Text>
          <Text style={type.heading}>{lesson.title}</Text>
          <Text style={type.small}>{lockedReason || KIND_HINT[lesson.kind]}</Text>
        </View>
        <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={10}>
          <AppIcon name="close-outline" size={18} />
        </Pressable>
      </View>
      {lesson.unlocked ? (
        <Button
          label={lesson.completed ? 'Practise again' : `Start  +${lesson.xp} XP`}
          variant={lesson.completed ? 'secondary' : 'primary'}
          onPress={() => {
            onClose();
            router.push(`/lesson/${lesson.id}`);
          }}
        />
      ) : skill.canTestOut ? (
        <Button
          label="Jump here"
          variant="secondary"
          onPress={() => {
            onClose();
            router.push({ pathname: '/lesson/test', params: { skill: skill.id } });
          }}
        />
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.md },
  tile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderBottomWidth: 4,
    backgroundColor: colors.card,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderBottomWidth: 5,
    marginTop: spacing.md,
  },
  bannerUnit: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  bannerTitle: { fontSize: 21, fontWeight: '800' },
  jump: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  jumpLabel: { fontSize: 13, fontWeight: '800', color: colors.text },
  guide: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  guideLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  path: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  nodeRow: { width: '100%', alignItems: 'center' },
  ring: { padding: 5, borderRadius: 50, borderWidth: 4, borderColor: 'transparent' },
  node: {
    width: 72,
    height: 66,
    borderRadius: 36,
    borderBottomWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeIcon: { fontSize: 28, fontWeight: '900', color: colors.white },
  nodeLabel: { marginTop: 4, fontSize: 12, fontWeight: '800', color: colors.textMuted },
  mascot: { position: 'absolute', top: 18 },
  bubble: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginBottom: 6,
    alignItems: 'center',
  },
  bubbleText: { fontWeight: '900', fontSize: 14, letterSpacing: 1 },
  bubbleTail: {
    position: 'absolute',
    bottom: -7,
    width: 12,
    height: 12,
    backgroundColor: colors.card,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.border,
    transform: [{ rotate: '45deg' }],
  },
  popover: {
    width: '100%',
    marginTop: spacing.sm,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  finish: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  }),
);
