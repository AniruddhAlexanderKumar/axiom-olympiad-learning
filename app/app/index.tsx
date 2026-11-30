import React, { useEffect } from 'react';
import { router, usePathname } from 'expo-router';
import { View } from 'react-native';
import { useAuth } from '../src/auth';
import { Mascot } from '../src/components/Mascot';
import { Landing } from '../src/components/Landing';
import { Loading } from '../src/components/ui';
import { colors } from '../src/theme';

export default function Entry() {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    // This screen stays mounted under the stack after sign-up; only redirect
    // while it is the visible route, or it would yank the user back mid-onboarding.
    if (loading || !user || pathname !== '/') return;
    if (!user.onboardingComplete) {
      router.replace('/onboarding/goal');
    } else {
      router.replace('/(tabs)');
    }
  }, [user, loading, pathname]);

  // Signed-out visitors see the marketing page.
  if (!loading && !user) return <Landing />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
      <Mascot mood="idle" size={96} />
      <Loading label="Getting your journey ready…" />
    </View>
  );
}
