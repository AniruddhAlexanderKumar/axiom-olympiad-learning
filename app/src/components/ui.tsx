import { AppIcon, type AppIconName } from './AppIcon';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Mascot, type MascotMood } from './Mascot';
import { colors, colors as themeColors, lightColors, radius, shadow, spacing, type, themed } from '../theme';

export function Screen({
  children,
  scroll = true,
  style,
  scrollRef,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.screenContent, style]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.screenContent, styles.flex, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  tone = 'default',
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'default' | 'muted' | 'green' | 'blue' | 'purple';
}) {
  const tones = {
    default: colors.card,
    muted: colors.surface,
    green: colors.greenSoft,
    blue: colors.blueSoft,
    purple: colors.purpleSoft,
  };
  return <View style={[styles.card, { backgroundColor: tones[tone] }, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
  small,
  light,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'blue';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  /** Always use the light palette (for surfaces that stay light in dark mode). */
  light?: boolean;
  accessibilityHint?: string;
}) {
  const colors = light ? lightColors : themeColors;
  const palette = {
    primary: { background: colors.green, border: colors.greenDark, text: colors.white },
    blue: { background: colors.blue, border: colors.blueDark, text: colors.white },
    danger: { background: colors.red, border: colors.redDark, text: colors.white },
    secondary: { background: colors.card, border: colors.borderStrong, text: colors.text },
    ghost: { background: 'transparent', border: 'transparent', text: colors.textMuted },
  }[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      onPress={isDisabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
          opacity: isDisabled ? 0.5 : 1,
          transform: [{ translateY: pressed && !isDisabled ? 2 : 0 }],
        },
        variant !== 'ghost' && shadow.button,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.text} />
      ) : (
        <Text style={[styles.buttonLabel, small && styles.buttonLabelSmall, { color: palette.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
  tone = colors.blue,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  tone?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.chip, { borderColor: active ? tone : colors.border, backgroundColor: active ? tone : colors.card }]}
    >
      <Text style={[styles.chipLabel, { color: active ? colors.white : colors.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

export function ProgressBar({
  value,
  color = colors.green,
  height = 14,
  track = colors.surfaceAlt,
}: {
  value: number;
  color?: string;
  height?: number;
  track?: string;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${clamped * 100}%`, height: '100%', backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function Hearts({ hearts, max = 5 }: { hearts: number; max?: number }) {
  return (
    <View style={styles.heartsRow} accessibilityLabel={`${hearts} of ${max} hearts`}>
      {Array.from({ length: max }).map((_, index) => (
        <AppIcon
          key={index}
          name={index < hearts ? 'heart' : 'heart-outline'}
          size={16}
          color={index < hearts ? colors.red : colors.textFaint}
        />
      ))}
    </View>
  );
}

export function Pill({ label, color = colors.blue, background }: { label: string; color?: string; background?: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: background ?? `${color}22` }]}>
      <Text style={[styles.pillLabel, { color }]}>{label}</Text>
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={type.heading}>{title}</Text>
      {action}
    </View>
  );
}

export function EmptyState({
  title,
  body,
  icon,
  mood = 'think',
  action,
}: {
  title: string;
  body: string;
  /** Show an icon instead of Zumi. */
  icon?: AppIconName;
  mood?: MascotMood;
  action?: React.ReactNode;
}) {
  return (
    <Card style={styles.empty}>
      {icon ? <AppIcon name={icon} size={32} /> : <Mascot mood={mood} size={72} />}
      <Text style={[type.heading, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.small, { textAlign: 'center' }]}>{body}</Text>
      {action}
    </Card>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.green} />
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card tone="muted" style={{ gap: spacing.sm }}>
      <Text style={[type.body, { color: colors.redDark }]}>{message}</Text>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} small /> : null}
    </Card>
  );
}

/**
 * Full-screen load failure with Zumi. Locked (403) content points to Learn, missing (404)
 * content offers a way back, anything else offers a retry.
 */
export function ScreenError({ message, status, onRetry }: { message: string; status?: number; onRetry?: () => void }) {
  const locked = status === 403;
  const missing = status === 404;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl }}>
        <Mascot mood={locked ? 'think' : 'sad'} size={104} />
        <Text style={[type.title, { textAlign: 'center' }]} accessibilityRole="header">
          {locked ? 'Locked for now' : missing ? 'Nothing here' : 'Something went wrong'}
        </Text>
        <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{message}</Text>
      </View>
      {locked ? <Button label="Open Learn" onPress={() => router.replace('/(tabs)/learn')} /> : null}
      {!locked && !missing && onRetry ? <Button label="Try again" onPress={onRetry} /> : null}
      <Button label="Go back" variant="secondary" onPress={back} />
    </Screen>
  );
}

export function CodeBlock({ code }: { code: string }) {
  return (
    <View style={styles.codeBlock}>
      <Text style={[type.mono, styles.codeText]} selectable>
        {code}
      </Text>
    </View>
  );
}

export function StatTile({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <View style={styles.statTile}>
      <Text style={[styles.statValue, accent ? { color: accent } : null]}>{value}</Text>
      <Text style={type.tiny}>{label.toUpperCase()}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  backHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: -spacing.xs },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  navRowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  navIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  flex: { flex: 1 },
  screenContent: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonSmall: { minHeight: 40, borderBottomWidth: 2, paddingHorizontal: spacing.md },
  buttonLabel: { fontSize: 15, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  buttonLabelSmall: { fontSize: 12 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 2,
    marginRight: spacing.sm,
  },
  chipLabel: { fontSize: 13, fontWeight: '700' },
  heartsRow: { flexDirection: 'row', gap: 2 },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
  pillLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  codeBlock: {
    backgroundColor: '#0F172A',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  // The block is dark, so the code must be light to be readable.
  codeText: { color: '#E2E8F0' },
  statTile: { alignItems: 'center', gap: 2, minWidth: 72 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  }),
);

/** Title bar for screens opened on top of the tabs: a back button and a heading. */
export function BackHeader({ title, fallback = '/(tabs)' }: { title: string; fallback?: Href }) {
  return (
    <View style={styles.backHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={10}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
        style={styles.backButton}
      >
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <Text style={[type.title, { flex: 1 }]} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

/** One tappable row in a menu list: icon, title, optional subtitle, chevron. */
export function NavRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  last = false,
}: {
  icon: AppIconName;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.navRow, !last && styles.navRowDivider, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.navIcon}>
        <AppIcon name={icon} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.heading}>{title}</Text>
        {subtitle ? <Text style={type.small}>{subtitle}</Text> : null}
      </View>
      {right}
      <Ionicons name="chevron-forward" size={20} color={colors.textFaint} />
    </Pressable>
  );
}
