import { Appearance, Platform } from 'react-native';

export type Scheme = 'light' | 'dark';
export type ThemePreference = 'system' | Scheme;

const light = {
  green: '#1CB0F6',
  greenDark: '#1899D6',
  greenSoft: '#DDF4FF',
  blue: '#1CB0F6',
  blueDark: '#1899D6',
  blueSoft: '#DDF4FF',
  purple: '#CE82FF',
  purpleSoft: '#F3E5FF',
  orange: '#FF9600',
  orangeSoft: '#FFF1D9',
  orangeBorder: '#FFD8A8',
  red: '#FF4B4B',
  redDark: '#E03D3D',
  redSoft: '#FFDFE0',
  yellow: '#FFC800',
  success: '#58CC02',
  successSoft: '#E5F8D4',
  text: '#1F2933',
  textMuted: '#6B7280',
  textFaint: '#9AA3AF',
  border: '#E5E7EB',
  borderStrong: '#D1D5DB',
  background: '#FFFFFF',
  /** Card and sheet surfaces. White in light mode, raised slate in dark mode. */
  card: '#FFFFFF',
  surface: '#F7F9FA',
  surfaceAlt: '#EFF3F6',
  locked: '#E5E7EB',
  lockedDark: '#CBD2D9',
  heat1: '#BFDBFE',
  heat2: '#60A5FA',
  overlay: 'rgba(15, 23, 42, 0.45)',
  black: '#111827',
  white: '#FFFFFF',
};

export type Palette = typeof light;

const dark: Palette = {
  green: '#1CB0F6',
  greenDark: '#1590CB',
  greenSoft: '#123A4F',
  blue: '#1CB0F6',
  blueDark: '#1590CB',
  blueSoft: '#123A4F',
  purple: '#D29BFF',
  purpleSoft: '#34264A',
  orange: '#FFA126',
  orangeSoft: '#3A2A12',
  orangeBorder: '#6B4A1C',
  red: '#FF5A5A',
  redDark: '#FF7B7B',
  redSoft: '#4A2226',
  yellow: '#FFD13D',
  success: '#7DDB2F',
  successSoft: '#22381A',
  text: '#E8EEF2',
  textMuted: '#A7B6C2',
  textFaint: '#7D90A0',
  border: '#2A3E4A',
  borderStrong: '#3A5363',
  background: '#0F1A20',
  card: '#172730',
  surface: '#1B2D37',
  surfaceAlt: '#253A46',
  locked: '#2C414D',
  lockedDark: '#22343E',
  heat1: '#1E4E73',
  heat2: '#2F7FC0',
  overlay: 'rgba(0, 0, 0, 0.6)',
  black: '#E8EEF2',
  white: '#FFFFFF',
};

/** The light palette, always. For surfaces that stay light in both modes (the marketing page). */
export const lightColors: Palette = { ...light };

/** The active palette. Mutated in place by applyScheme, so read it at render time. */
export const colors: Palette = { ...light };

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
  pill: 999,
};

function makeShadow(scheme: Scheme) {
  const strong = scheme === 'dark';
  return {
    card: {
      shadowColor: strong ? '#000000' : '#0F172A',
      shadowOpacity: strong ? 0.35 : 0.08,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    button: {
      shadowColor: strong ? '#000000' : '#0F172A',
      shadowOpacity: strong ? 0.4 : 0.12,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
  };
}

export const uiFont = Platform.select({ web: 'Manrope, system-ui, sans-serif' });

function makeType(palette: Palette) {
  return {
    display: { fontFamily: uiFont, fontSize: 30, fontWeight: '800' as const, color: palette.text, letterSpacing: -0.5 },
    title: { fontFamily: uiFont, fontSize: 22, fontWeight: '800' as const, color: palette.text },
    heading: { fontFamily: uiFont, fontSize: 18, fontWeight: '700' as const, color: palette.text },
    body: { fontFamily: uiFont, fontSize: 15, fontWeight: '500' as const, color: palette.text, lineHeight: 22 },
    small: { fontFamily: uiFont, fontSize: 13, fontWeight: '600' as const, color: palette.textMuted },
    tiny: { fontFamily: uiFont, fontSize: 11, fontWeight: '700' as const, color: palette.textFaint, letterSpacing: 0.6 },
    mono: {
      fontFamily: 'monospace' as const,
      fontSize: 14,
      color: '#0F172A',
      lineHeight: 21,
    },
  };
}

export const shadow = makeShadow('light');
export const type = makeType(colors);
/** Light typography, always. Pairs with lightColors. */
export const lightType = makeType(lightColors);

export const modeColors: Record<string, string> = {
  learn: colors.green,
  compete: colors.blue,
  review: colors.purple,
  contest: colors.orange,
};

let activeScheme: Scheme = 'light';
let version = 0;

export function currentScheme(): Scheme {
  return activeScheme;
}

/** Swap every shared token to the given scheme. Styles built with `themed` pick it up on the next render. */
export function applyScheme(scheme: Scheme): void {
  if (scheme === activeScheme && version > 0) return;
  activeScheme = scheme;
  version += 1;
  Object.assign(colors, scheme === 'dark' ? dark : light);
  Object.assign(type, makeType(colors));
  Object.assign(shadow, makeShadow(scheme));
  Object.assign(modeColors, { learn: colors.green, compete: colors.blue, review: colors.purple, contest: colors.orange });
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.style.colorScheme = scheme;
    document.body.style.backgroundColor = colors.background;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scheme === 'dark' ? dark.background : light.blue);
  }
}

/**
 * Wrap a style factory so it is rebuilt after the scheme changes. Use it for module-level
 * StyleSheet.create calls that read `colors` or `type`.
 */
export function themed<T extends object>(factory: () => T): T {
  let builtFor = -1;
  let cache: T | null = null;
  const current = (): T => {
    if (builtFor !== version || !cache) {
      cache = factory();
      builtFor = version;
    }
    return cache;
  };
  return new Proxy({} as T, {
    get: (_target, key) => (current() as Record<string | symbol, unknown>)[key],
    has: (_target, key) => key in current(),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_target, key) => {
      const descriptor = Object.getOwnPropertyDescriptor(current(), key);
      return descriptor ? { ...descriptor, configurable: true } : undefined;
    },
  });
}

export const THEME_KEY = 'zumi.theme';

export function resolveScheme(preference: ThemePreference, system: Scheme | null | undefined): Scheme {
  if (preference === 'system') return system === 'dark' ? 'dark' : 'light';
  return preference;
}

/** Best guess at the saved preference before anything renders (synchronous on web). */
export function initialPreference(): ThemePreference {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  }
  return 'system';
}

function systemScheme(): Scheme {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

// Apply as early as possible so the first paint already uses the right colours.
applyScheme(resolveScheme(initialPreference(), systemScheme()));
