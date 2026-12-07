import React, { useEffect } from 'react';
import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/auth';
import { colors } from '../src/theme';
import { ThemeProvider, useTheme } from '../src/themeContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ThemeProvider>
          <ThemedStatusBar />
          <SignInGuard />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: 'slide_from_right',
            }}
          />
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

/** Sends signed-out visitors who open a protected link (e.g. /learn) to the home page. */
function SignInGuard() {
  const { user, loading } = useAuth();
  const segments = useSegments() as string[];
  const area = segments[0];
  useEffect(() => {
    if (loading || user) return;
    if (area && area !== 'auth' && area !== 'signin' && area !== 'welcome') router.replace('/welcome');
  }, [loading, user, area]);
  return null;
}
