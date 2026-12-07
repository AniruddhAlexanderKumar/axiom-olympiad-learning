import React from 'react';
import { Image } from 'react-native';

export type MascotMood = 'idle' | 'happy' | 'cheer' | 'sad' | 'think';

const tilt: Record<MascotMood, string> = {
  idle: '0deg',
  happy: '0deg',
  cheer: '-6deg',
  sad: '5deg',
  think: '-4deg',
};

export function Mascot({ mood = 'idle', size = 84, still = false }: { mood?: MascotMood; size?: number; still?: boolean }) {
  return (
    <Image
      source={require('../../assets/zumi-dinosaur.png')}
      accessible={false}
      style={{ width: size, height: size, transform: [{ rotate: still ? '0deg' : tilt[mood] }] }}
    />
  );
}
