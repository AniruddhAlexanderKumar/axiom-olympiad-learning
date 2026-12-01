import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../src/auth';
import { Mascot } from '../src/components/Mascot';
import { Wordmark } from '../src/components/Landing';
import { Button, Card, Screen } from '../src/components/ui';
import { colors, radius, spacing, type, themed } from '../src/theme';
import { ApiError } from '../src/api';

export default function AuthScreen() {
  const { signIn, register } = useAuth();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<'login' | 'register'>(params.mode === 'register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const user = await (mode === 'login' ? signIn(email.trim(), password) : register(email.trim(), password, displayName.trim()));
      router.replace(user.onboardingComplete ? '/(tabs)' : '/onboarding/goal');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not sign you in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen style={styles.page}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Back to the home page"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
          hitSlop={10}
        >
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Wordmark size={22} />
        <View style={{ width: 52 }} />
      </View>
      <View style={styles.hero}>
        <Mascot mood={mode === 'register' ? 'cheer' : 'happy'} size={120} />
        <Text style={[type.display, { textAlign: 'center' }]}>
          {mode === 'register' ? 'Create your profile' : 'Welcome back!'}
        </Text>
        <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>
          {mode === 'register'
            ? 'Save your progress and keep your streak going on any device.'
            : 'Sign in to pick up right where you left off.'}
        </Text>
      </View>

      <Card style={{ gap: spacing.md }}>
        <View style={styles.tabs}>
          {(['login', 'register'] as const).map((entry) => (
            <Pressable
              key={entry}
              onPress={() => {
                setMode(entry);
                setError(null);
              }}
              style={[styles.tab, mode === entry && styles.tabActive]}
            >
              <Text style={[styles.tabLabel, mode === entry && { color: colors.text }]}>
                {entry === 'login' ? 'Sign in' : 'Create account'}
              </Text>
            </Pressable>
          ))}
        </View>

        {mode === 'register' ? (
          <Field label="Display name" value={displayName} onChangeText={setDisplayName} placeholder="Ada" />
        ) : null}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          onSubmitEditing={() => {
            if (!busy && email.trim() && password.length >= 8) submit();
          }}
        />

        {error ? <Text style={[type.small, { color: colors.redDark }]}>{error}</Text> : null}
        <Button
          label={mode === 'login' ? 'Sign in' : 'Create account'}
          onPress={submit}
          loading={busy}
          disabled={!email.trim() || password.length < 8}
        />
      </Card>
    </Screen>
  );
}

function Field({
  label,
  ...props
}: React.ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={type.tiny}>{label.toUpperCase()}</Text>
      <TextInput
        {...props}
        style={styles.input}
        placeholderTextColor={colors.textFaint}
        autoCorrect={false}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  page: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '800', color: colors.textMuted },
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4 },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.pill, alignItems: 'center' },
  tabActive: { backgroundColor: colors.card },
  tabLabel: { fontSize: 13, fontWeight: '800', color: colors.textMuted },
  input: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    backgroundColor: colors.card,
  },
  }),
);
