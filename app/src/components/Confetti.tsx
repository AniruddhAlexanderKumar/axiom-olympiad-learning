import React, { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

const PALETTE = ['#1CB0F6', '#FFC800', '#FF4B4B', '#58CC02', '#CE82FF', '#FF9600'];
const useNativeDriver = Platform.OS !== 'web';

interface Piece {
  x: number;
  delay: number;
  duration: number;
  drift: number;
  spin: number;
  color: string;
  w: number;
  h: number;
  round: boolean;
}

/** A one-shot burst of falling confetti. Purely decorative and ignores touches. */
export function Confetti({ count = 70, run = true }: { count?: number; run?: boolean }) {
  const { width, height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;
  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: count }, (_, index) => ({
        x: Math.random(),
        delay: Math.random() * 0.25,
        duration: 0.55 + Math.random() * 0.45,
        drift: (Math.random() - 0.5) * 160,
        spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
        color: PALETTE[index % PALETTE.length]!,
        w: 6 + Math.random() * 6,
        h: 10 + Math.random() * 8,
        round: Math.random() < 0.25,
      })),
    [count],
  );

  useEffect(() => {
    if (!run) return;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled || reduced) return;
        progress.setValue(0);
        Animated.timing(progress, {
          toValue: 1,
          duration: 2600,
          easing: Easing.linear,
          useNativeDriver,
        }).start();
      });
    return () => {
      cancelled = true;
    };
  }, [run, progress]);

  const fall = Math.max(height, 600) + 60;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((piece, index) => {
        const start = piece.delay;
        const end = Math.min(1, piece.delay + piece.duration);
        const local = progress.interpolate({ inputRange: [0, start, end, 1], outputRange: [0, 0, 1, 1] });
        return (
          <Animated.View
            key={index}
            style={{
              position: 'absolute',
              left: piece.x * width,
              top: -30,
              width: piece.w,
              height: piece.round ? piece.w : piece.h,
              borderRadius: piece.round ? piece.w / 2 : 2,
              backgroundColor: piece.color,
              opacity: local.interpolate({ inputRange: [0, 0.01, 0.85, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: local.interpolate({ inputRange: [0, 1], outputRange: [0, fall] }) },
                { translateX: local.interpolate({ inputRange: [0, 1], outputRange: [0, piece.drift] }) },
                { rotate: local.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
