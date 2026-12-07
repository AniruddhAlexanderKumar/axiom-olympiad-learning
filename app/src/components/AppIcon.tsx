import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

export type AppIconName = keyof typeof Ionicons.glyphMap;

export function AppIcon({ name, size = 20, color = colors.blueDark }: { name: AppIconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} accessible={false} />;
}

const badgeIcons: Record<string, AppIconName> = {
  '⏩': 'play-skip-forward-outline',
  '⏱️': 'timer-outline',
  '☀️': 'sunny-outline',
  '⚡': 'flash-outline',
  '✅': 'checkmark-circle-outline',
  '🌋': 'flame-outline',
  '🎓': 'school-outline',
  '🎯': 'locate-outline',
  '🏅': 'medal-outline',
  '🐞': 'bug-outline',
  '👑': 'ribbon-outline',
  '💎': 'diamond-outline',
  '📚': 'library-outline',
  '🔥': 'flame-outline',
  '🗓️': 'calendar-outline',
  '🚀': 'rocket-outline',
  '🤝': 'people-outline',
  '🥉': 'medal-outline',
};

export function BadgeIcon({ symbol, size = 24 }: { symbol: string; size?: number }) {
  return <AppIcon name={badgeIcons[symbol] ?? 'ribbon-outline'} size={size} />;
}
