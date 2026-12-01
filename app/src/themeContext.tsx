import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  applyScheme,
  initialPreference,
  resolveScheme,
  THEME_KEY,
  type Scheme,
  type ThemePreference,
} from './theme';

interface ThemeState {
  preference: ThemePreference;
  scheme: Scheme;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeState>({
  preference: 'system',
  scheme: 'light',
  setPreference: () => undefined,
});

/**
 * Owns light/dark mode. Shared tokens are swapped before children render, and the subtree is
 * keyed by scheme so every screen re-renders with the new colours.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);
  const [ready, setReady] = useState(Platform.OS === 'web');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    AsyncStorage.getItem(THEME_KEY)
      .then((stored) => {
        if (stored === 'light' || stored === 'dark' || stored === 'system') setPreferenceState(stored);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const scheme = resolveScheme(preference, system);
  // Swap tokens during render (not in an effect) so this very render already uses them.
  applyScheme(scheme);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, next);
    AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ preference, scheme, setPreference }), [preference, scheme, setPreference]);
  if (!ready) return null;
  return (
    <ThemeContext.Provider value={value}>
      <React.Fragment key={scheme}>{children}</React.Fragment>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeState {
  return useContext(ThemeContext);
}
