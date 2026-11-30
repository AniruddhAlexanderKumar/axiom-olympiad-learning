import React, { useEffect } from 'react';
import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/auth';
import { colors } from '../src/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <SignInGuard />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'slide_from_right',
          }}
        />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** Sends signed-out visitors who open a protected link (e.g. /learn) to the home page. */
function SignInGuard() {
  const { user, loading } = useAuth();
  const segments = useSegments() as string[];
  const area = segments[0];
  useEffect(() => {
    if (loading || user) return;
    if (area && area !== 'auth' && area !== 'welcome') router.replace('/welcome');
  }, [loading, user, area]);
  return null;
}
