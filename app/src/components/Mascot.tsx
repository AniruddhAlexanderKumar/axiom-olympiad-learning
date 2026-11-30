import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

// The native animated module does not exist on web; use the JS driver there.
const useNativeDriver = Platform.OS !== 'web';

export type MascotMood = 'idle' | 'happy' | 'cheer' | 'sad' | 'think';

/** Zumi the owl's palette. */
export const OWL = {
  body: '#1CB0F6',
  bodyDeep: '#0E8FD6',
  wing: '#0B7FC2',
  wingTip: '#086AA3',
  disc: '#7FD3FB',
  belly: '#E6F7FF',
  feather: '#9EDCF9',
  eye: '#FFFFFF',
  pupil: '#0B2540',
  beak: '#FFB020',
  beakDark: '#F08A00',
  mouth: '#B4400C',
  tongue: '#FF7A8A',
  feet: '#FF9F1A',
  blush: '#FF8CC6',
  brow: '#075C8F',
};

const PUPIL_OFFSET: Record<MascotMood, [number, number]> = {
  idle: [0, 0],
  happy: [0, 1],
  cheer: [0, 0],
  sad: [0, 5],
  think: [6, -6],
};

/** Wing rest angles in degrees: [left, right]. Positive lifts the left wing, negative lifts the right. */
const WING_REST: Record<MascotMood, [number, number]> = {
  idle: [0, 0],
  happy: [0, -20],
  cheer: [70, -70],
  sad: [-6, 6],
  think: [0, 74],
};

function Eye({ cx, mood, blink, side }: { cx: number; mood: MascotMood; blink: boolean; side: 'left' | 'right' }) {
  const cy = 86;
  if (mood === 'cheer') {
    // Joyful closed eyes: ^ ^
    return (
      <Path
        d={`M ${cx - 15} ${cy + 5} Q ${cx} ${cy - 13} ${cx + 15} ${cy + 5}`}
        stroke={OWL.pupil}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  if (blink) {
    return (
      <G>
        <Circle cx={cx} cy={cy} r={24} fill={OWL.eye} opacity={0.35} />
        <Path d={`M ${cx - 16} ${cy} Q ${cx} ${cy + 8} ${cx + 16} ${cy}`} stroke={OWL.pupil} strokeWidth={5} strokeLinecap="round" fill="none" />
      </G>
    );
  }
  const [dx, dy] = PUPIL_OFFSET[mood];
  const pupilR = mood === 'happy' ? 13.5 : 12.5;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={24} fill={OWL.eye} />
      <Circle cx={cx + dx} cy={cy + dy} r={pupilR} fill={OWL.pupil} />
      <Circle cx={cx + dx + 4.5} cy={cy + dy - 5} r={4.6} fill="#FFFFFF" />
      <Circle cx={cx + dx - 4} cy={cy + dy + 4.5} r={2} fill="#FFFFFF" opacity={0.85} />
      {mood === 'sad' ? (
        // Heavy upper lids make the eyes droop.
        <Path
          d={side === 'left' ? `M ${cx - 25} ${cy - 6} Q ${cx - 4} ${cy - 30} ${cx + 25} ${cy - 16} L ${cx + 25} ${cy - 30} L ${cx - 25} ${cy - 30} Z` : `M ${cx + 25} ${cy - 6} Q ${cx + 4} ${cy - 30} ${cx - 25} ${cy - 16} L ${cx - 25} ${cy - 30} L ${cx + 25} ${cy - 30} Z`}
          fill={OWL.disc}
        />
      ) : null}
    </G>
  );
}

function Brows({ mood }: { mood: MascotMood }) {
  const common = { stroke: OWL.brow, strokeWidth: 5.5, strokeLinecap: 'round' as const, fill: 'none' };
  if (mood === 'sad') {
    return (
      <G>
        <Path d="M 50 62 Q 66 56 84 50" {...common} />
        <Path d="M 150 62 Q 134 56 116 50" {...common} />
      </G>
    );
  }
  if (mood === 'think') {
    return (
      <G>
        <Path d="M 54 56 L 88 58" {...common} />
        <Path d="M 112 50 Q 129 38 148 48" {...common} />
      </G>
    );
  }
  return null;
}

function Beak({ mood }: { mood: MascotMood }) {
  if (mood === 'cheer' || mood === 'happy') {
    return (
      <G>
        <Path d="M 100 133 Q 89 131 90 119 L 110 119 Q 111 131 100 133 Z" fill={OWL.mouth} />
        <Path d="M 94 127 Q 100 123 106 127 Q 104 132 100 132.5 Q 96 132 94 127 Z" fill={OWL.tongue} />
        <Path d="M 88 108 Q 100 100 112 108 L 100 122 Z" fill={OWL.beak} />
        <Path d="M 100 122 L 112 108 Q 108 116 100 122 Z" fill={OWL.beakDark} />
      </G>
    );
  }
  if (mood === 'think') {
    return (
      <G>
        <Path d="M 92 108 Q 100 102 108 108 L 100 122 Z" fill={OWL.beak} />
        <Path d="M 100 122 L 108 108 Q 105 116 100 122 Z" fill={OWL.beakDark} />
      </G>
    );
  }
  return (
    <G>
      <Path d="M 90 107 Q 100 99 110 107 L 100 124 Z" fill={OWL.beak} />
      <Path d="M 100 124 L 110 107 Q 106 117 100 124 Z" fill={OWL.beakDark} />
    </G>
  );
}

function Body({ mood, blink }: { mood: MascotMood; blink: boolean }) {
  return (
    <G>
      <Ellipse cx={100} cy={193} rx={50} ry={6} fill="#0B2540" opacity={0.08} />
      {/* feet */}
      <G fill={OWL.feet}>
        <Ellipse cx={80} cy={185} rx={12} ry={6} />
        <Ellipse cx={120} cy={185} rx={12} ry={6} />
      </G>
      {/* ear tufts */}
      <Path d="M 50 64 Q 34 34 38 18 Q 62 28 84 44 Z" fill={OWL.bodyDeep} />
      <Path d="M 150 64 Q 166 34 162 18 Q 138 28 116 44 Z" fill={OWL.bodyDeep} />
      {/* body */}
      <Path
        d="M 100 30 C 148 30 172 68 172 114 C 172 160 142 186 100 186 C 58 186 28 160 28 114 C 28 68 52 30 100 30 Z"
        fill="url(#owlBody)"
      />
      {/* belly with feather scallops */}
      <Ellipse cx={100} cy={150} rx={46} ry={33} fill={OWL.belly} />
      <G stroke={OWL.feather} strokeWidth={3.2} strokeLinecap="round" fill="none">
        <Path d="M 80 140 q 6 6 12 0" />
        <Path d="M 108 140 q 6 6 12 0" />
        <Path d="M 94 154 q 6 6 12 0" />
        <Path d="M 72 158 q 5 5 10 0" />
        <Path d="M 118 158 q 5 5 10 0" />
        <Path d="M 86 170 q 6 5 12 0" />
        <Path d="M 104 170 q 6 5 12 0" />
      </G>
      {/* facial disc */}
      <Path
        d="M 100 60 C 112 50 138 48 152 64 C 166 82 160 108 140 116 C 126 121 110 116 100 110 C 90 116 74 121 60 116 C 40 108 34 82 48 64 C 62 48 88 50 100 60 Z"
        fill={OWL.disc}
      />
      {mood === 'happy' || mood === 'cheer' ? (
        <G fill={OWL.blush} opacity={0.55}>
          <Ellipse cx={52} cy={114} rx={10} ry={6} />
          <Ellipse cx={148} cy={114} rx={10} ry={6} />
        </G>
      ) : null}
      <Eye cx={72} mood={mood} blink={blink} side="left" />
      <Eye cx={128} mood={mood} blink={blink} side="right" />
      <Brows mood={mood} />
      <Beak mood={mood} />
      {mood === 'sad' ? <Path d="M 56 114 Q 50 124 56 128 Q 62 124 56 114 Z" fill="#9BE0FF" /> : null}
      {/* top sheen */}
      <Path d="M 70 40 Q 100 30 128 40" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={5} strokeLinecap="round" fill="none" />
    </G>
  );
}

function Defsets() {
  return (
    <Defs>
      <LinearGradient id="owlBody" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#3CC1FA" />
        <Stop offset="0.55" stopColor={OWL.body} />
        <Stop offset="1" stopColor={OWL.bodyDeep} />
      </LinearGradient>
      <RadialGradient id="owlWing" cx="0.3" cy="0.2" r="0.9">
        <Stop offset="0" stopColor="#1599DA" />
        <Stop offset="1" stopColor={OWL.wingTip} />
      </RadialGradient>
    </Defs>
  );
}

const LEFT_WING = 'M 44 102 C 22 108 14 140 26 166 C 30 172 38 170 42 164 C 50 148 54 126 52 104 Z';
const RIGHT_WING = 'M 156 102 C 178 108 186 140 174 166 C 170 172 162 170 158 164 C 150 148 146 126 148 104 Z';
const WING_FEATHERS_L = 'M 30 150 q 8 -2 12 -10 M 34 162 q 7 -3 10 -10';
const WING_FEATHERS_R = 'M 170 150 q -8 -2 -12 -10 M 166 162 q -7 -3 -10 -10';

function Wing({ side, size }: { side: 'left' | 'right'; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Defsets />
      <Path d={side === 'left' ? LEFT_WING : RIGHT_WING} fill="url(#owlWing)" />
      <Path
        d={side === 'left' ? WING_FEATHERS_L : WING_FEATHERS_R}
        stroke="#FFFFFF"
        strokeOpacity={0.28}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * Zumi, a chubby blue owl. Moods change the eyes, brows, beak and wing pose;
 * the owl bobs gently, blinks now and then, waves when happy and flaps when cheering.
 */
export function Mascot({ mood = 'idle', size = 84, still = false }: { mood?: MascotMood; size?: number; still?: boolean }) {
  const bob = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const flap = useRef(new Animated.Value(0)).current;
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (still) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -size * 0.04, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver }),
        Animated.timing(bob, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, size, still]);

  useEffect(() => {
    if (still) return undefined;
    pop.setValue(0.86);
    Animated.spring(pop, { toValue: 1, friction: 3, tension: 140, useNativeDriver }).start();
    flap.setValue(0);
    if (mood !== 'cheer' && mood !== 'happy') return undefined;
    const beat = mood === 'cheer' ? 220 : 340;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flap, { toValue: 1, duration: beat, easing: Easing.inOut(Easing.sin), useNativeDriver }),
        Animated.timing(flap, { toValue: 0, duration: beat, easing: Easing.inOut(Easing.sin), useNativeDriver }),
        ...(mood === 'happy'
          ? [
              Animated.timing(flap, { toValue: 1, duration: beat, easing: Easing.inOut(Easing.sin), useNativeDriver }),
              Animated.timing(flap, { toValue: 0, duration: beat, easing: Easing.inOut(Easing.sin), useNativeDriver }),
              Animated.delay(1800),
            ]
          : []),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [mood, pop, flap, still]);

  useEffect(() => {
    if (still || mood === 'cheer') return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        setBlink(true);
        timer = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 140);
      }, 2400 + Math.random() * 2600);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [mood, still]);

  if (size <= 0) return null;

  const [leftRest, rightRest] = WING_REST[mood];
  const swing = mood === 'cheer' ? 26 : mood === 'happy' ? 24 : 0;
  const leftAngle = flap.interpolate({ inputRange: [0, 1], outputRange: [`${leftRest}deg`, `${leftRest + (mood === 'cheer' ? swing : 0)}deg`] });
  const rightAngle = flap.interpolate({ inputRange: [0, 1], outputRange: [`${rightRest}deg`, `${rightRest - swing}deg`] });

  const layer = { position: 'absolute' as const, left: 0, top: 0, width: size, height: size };

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Zumi the owl, ${mood === 'idle' ? 'waiting' : mood}`}
      style={{ width: size, height: size, transform: [{ translateY: bob }, { scale: pop }] }}
    >
      <View style={layer} pointerEvents="none">
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Defsets />
          <Body mood={mood} blink={blink} />
        </Svg>
      </View>
      <Animated.View style={[layer, { transformOrigin: '24% 52%', transform: [{ rotate: leftAngle }] }]} pointerEvents="none">
        <Wing side="left" size={size} />
      </Animated.View>
      <Animated.View style={[layer, { transformOrigin: '76% 52%', transform: [{ rotate: rightAngle }] }]} pointerEvents="none">
        <Wing side="right" size={size} />
      </Animated.View>
    </Animated.View>
  );
}
