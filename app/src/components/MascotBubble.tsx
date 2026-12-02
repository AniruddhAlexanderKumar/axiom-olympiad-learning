import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Text, View } from 'react-native';
import { colors, radius, spacing, type } from '../theme';
import { Mascot, type MascotMood } from './Mascot';

/** Zumi the dinosaur with a speech bubble. The bubble pops in whenever the message changes. */
export function MascotBubble({
  message,
  mood = 'idle',
  size = 72,
  tone = 'default',
}: {
  message: string;
  mood?: MascotMood;
  size?: number;
  tone?: 'default' | 'warning' | 'success';
}) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [message, pop]);
  const border = tone === 'warning' ? colors.orange : tone === 'success' ? colors.success : colors.border;
  const background = tone === 'warning' ? colors.orangeSoft : tone === 'success' ? colors.successSoft : colors.card;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Mascot mood={mood} size={size} />
      <Animated.View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={{
          flex: 1,
          opacity: pop,
          transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: -7,
            top: '50%',
            marginTop: -7,
            width: 14,
            height: 14,
            backgroundColor: background,
            borderLeftWidth: 2,
            borderBottomWidth: 2,
            borderColor: border,
            transform: [{ rotate: '45deg' }],
          }}
        />
        <View
          style={{
            backgroundColor: background,
            borderColor: border,
            borderWidth: 2,
            borderRadius: radius.md,
            paddingVertical: spacing.sm + 2,
            paddingHorizontal: spacing.md,
          }}
        >
          <Text style={[type.body, { fontWeight: '700' }]}>{message}</Text>
        </View>
      </Animated.View>
    </View>
  );
}
