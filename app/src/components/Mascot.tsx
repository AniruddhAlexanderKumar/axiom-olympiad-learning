import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

// The native animated module does not exist on web; use the JS driver there.
const useNativeDriver = Platform.OS !== 'web';

export type MascotMood = 'idle' | 'happy' | 'cheer' | 'sad' | 'think';

/** Zumi the dinosaur's palette. */
export const DINO = {
  bodyTop: '#7BE495',
  body: '#45C86E',
  bodyDeep: '#2DA65A',
  limb: '#3DBE66',
  limbDeep: '#23914C',
  spot: '#2A9E55',
  belly: '#FFF4D2',
  bellyLine: '#F1D795',
  spike: '#FFB020',
  spikeDeep: '#FF8A00',
  eye: '#FFFFFF',
  pupil: '#0B2540',
  mouth: '#17552F',
  mouthInside: '#8E2A1E',
  tongue: '#FF7A8A',
  tooth: '#FFFFFF',
  claw: '#FFF8E6',
  blush: '#FFA9C9',
  brow: '#17552F',
  nostril: '#1E7F42',
};

const PUPIL_OFFSET: Record<MascotMood, [number, number]> = {
  idle: [0, 0],
  happy: [0, 1],
  cheer: [0, 0],
  sad: [0, 5],
  think: [6, -6],
};

/** Arm rest angles in degrees: [left, right]. Positive lifts the left arm, negative lifts the right. */
const ARM_REST: Record<MascotMood, [number, number]> = {
  idle: [0, 0],
  happy: [0, -30],
  cheer: [52, -52],
  sad: [-8, 8],
  think: [0, 96],
};

function Eye({ cx, mood, blink, side }: { cx: number; mood: MascotMood; blink: boolean; side: 'left' | 'right' }) {
  const cy = 80;
  if (mood === 'cheer') {
    // Joyful closed eyes: ^ ^
    return (
      <Path
        d={`M ${cx - 15} ${cy + 5} Q ${cx} ${cy - 13} ${cx + 15} ${cy + 5}`}
        stroke={DINO.pupil}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  if (blink) {
    return (
      <G>
        <Circle cx={cx} cy={cy} r={22} fill={DINO.eye} opacity={0.3} />
        <Path d={`M ${cx - 15} ${cy} Q ${cx} ${cy + 8} ${cx + 15} ${cy}`} stroke={DINO.pupil} strokeWidth={5} strokeLinecap="round" fill="none" />
      </G>
    );
  }
  const [dx, dy] = PUPIL_OFFSET[mood];
  const pupilR = mood === 'happy' ? 13 : 12;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={22} fill={DINO.eye} />
      <Circle cx={cx + dx} cy={cy + dy} r={pupilR} fill={DINO.pupil} />
      <Circle cx={cx + dx + 4.5} cy={cy + dy - 5} r={4.4} fill="#FFFFFF" />
      <Circle cx={cx + dx - 4} cy={cy + dy + 4.5} r={1.9} fill="#FFFFFF" opacity={0.85} />
      {mood === 'sad' ? (
        // Heavy upper lids make the eyes droop.
        <Path
          d={side === 'left' ? `M ${cx - 23} ${cy - 5} Q ${cx - 4} ${cy - 28} ${cx + 23} ${cy - 14} L ${cx + 23} ${cy - 28} L ${cx - 23} ${cy - 28} Z` : `M ${cx + 23} ${cy - 5} Q ${cx + 4} ${cy - 28} ${cx - 23} ${cy - 14} L ${cx - 23} ${cy - 28} L ${cx + 23} ${cy - 28} Z`}
          fill={DINO.body}
        />
      ) : null}
    </G>
  );
}

function Brows({ mood }: { mood: MascotMood }) {
  const common = { stroke: DINO.brow, strokeWidth: 5.5, strokeLinecap: 'round' as const, fill: 'none' };
  if (mood === 'sad') {
    return (
      <G>
        <Path d="M 52 56 Q 68 50 86 46" {...common} />
        <Path d="M 148 56 Q 132 50 114 46" {...common} />
      </G>
    );
  }
  if (mood === 'think') {
    return (
      <G>
        <Path d="M 56 52 L 88 54" {...common} />
        <Path d="M 112 50 Q 129 40 146 48" {...common} />
      </G>
    );
  }
  return null;
}

function Mouth({ mood }: { mood: MascotMood }) {
  const nostrils = (
    <G fill={DINO.nostril}>
      <Ellipse cx={92} cy={103} rx={2.8} ry={2.1} />
      <Ellipse cx={108} cy={103} rx={2.8} ry={2.1} />
    </G>
  );
  if (mood === 'cheer' || mood === 'happy') {
    return (
      <G>
        {nostrils}
        <Path d="M 76 111 Q 100 116 124 111 Q 120 139 100 139 Q 80 139 76 111 Z" fill={DINO.mouthInside} />
        <Path d="M 87 130 Q 100 121 113 130 Q 108 138 100 138 Q 92 138 87 130 Z" fill={DINO.tongue} />
        {/* two tiny baby teeth */}
        <Path d="M 85 112.6 L 89.5 120 L 94 113.6 Z" fill={DINO.tooth} />
        <Path d="M 106 113.6 L 110.5 120 L 115 112.6 Z" fill={DINO.tooth} />
        <Path d="M 76 111 Q 100 116 124 111" stroke={DINO.mouth} strokeWidth={3.5} strokeLinecap="round" fill="none" />
      </G>
    );
  }
  if (mood === 'think') {
    return (
      <G>
        {nostrils}
        <Path d="M 92 120 Q 103 115 114 119" stroke={DINO.mouth} strokeWidth={5} strokeLinecap="round" fill="none" />
      </G>
    );
  }
  if (mood === 'sad') {
    return (
      <G>
        {nostrils}
        <Path d="M 84 124 Q 100 112 116 124" stroke={DINO.mouth} strokeWidth={5} strokeLinecap="round" fill="none" />
      </G>
    );
  }
  return (
    <G>
      {nostrils}
      <Path d="M 80 113 Q 100 128 120 113" stroke={DINO.mouth} strokeWidth={5} strokeLinecap="round" fill="none" />
      <Path d="M 89 117.5 L 92 122.5 L 95 119.4 Z" fill={DINO.tooth} />
    </G>
  );
}

function Body({ mood, blink }: { mood: MascotMood; blink: boolean }) {
  return (
    <G>
      <Ellipse cx={104} cy={194} rx={58} ry={6} fill="#0B2540" opacity={0.08} />
      {/* tail, curling out behind on the right */}
      <Path d="M 146 128 C 180 126 196 146 200 174 C 186 180 166 183 146 181 Z" fill="url(#dinoLimb)" />
      <G fill="url(#dinoSpike)">
        <Path d="M 166 132 Q 178 114 186 138 Z" />
        <Path d="M 184 145 Q 200 136 196 160 Z" />
      </G>
      {/* a crest of back plates running over the head */}
      <G fill="url(#dinoSpike)">
        <Path d="M 82 44 Q 86 12 100 0 Q 114 12 118 44 Z" />
        <Path d="M 56 56 Q 50 26 58 12 Q 76 20 88 40 Z" />
        <Path d="M 144 56 Q 150 26 142 12 Q 124 20 112 40 Z" />
        <Path d="M 36 84 Q 22 60 26 44 Q 46 46 60 60 Z" />
        <Path d="M 164 84 Q 178 60 174 44 Q 154 46 140 60 Z" />
      </G>
      {/* feet */}
      <G fill={DINO.limbDeep}>
        <Ellipse cx={76} cy={185} rx={15} ry={8} />
        <Ellipse cx={124} cy={185} rx={15} ry={8} />
      </G>
      <G fill={DINO.claw}>
        <Circle cx={67} cy={188} r={2.4} />
        <Circle cx={76} cy={190} r={2.4} />
        <Circle cx={85} cy={188} r={2.4} />
        <Circle cx={115} cy={188} r={2.4} />
        <Circle cx={124} cy={190} r={2.4} />
        <Circle cx={133} cy={188} r={2.4} />
      </G>
      {/* body */}
      <Path
        d="M 100 30 C 150 30 174 70 174 118 C 174 162 144 188 100 188 C 56 188 26 162 26 118 C 26 70 50 30 100 30 Z"
        fill="url(#dinoBody)"
      />
      {/* freckle spots */}
      <G fill={DINO.spot} opacity={0.45}>
        <Circle cx={42} cy={100} r={6} />
        <Circle cx={50} cy={84} r={3.6} />
        <Circle cx={158} cy={100} r={6} />
        <Circle cx={150} cy={84} r={3.6} />
        <Circle cx={100} cy={48} r={4.5} />
        <Circle cx={86} cy={44} r={2.6} />
        <Circle cx={114} cy={44} r={2.6} />
      </G>
      {/* lighter muzzle */}
      <Ellipse cx={100} cy={112} rx={34} ry={22} fill={DINO.bodyTop} opacity={0.5} />
      {/* striped belly */}
      <Ellipse cx={100} cy={160} rx={44} ry={26} fill={DINO.belly} />
      <G stroke={DINO.bellyLine} strokeWidth={3.2} strokeLinecap="round" fill="none">
        <Path d="M 66 150 Q 100 156 134 150" />
        <Path d="M 60 163 Q 100 170 140 163" />
        <Path d="M 70 176 Q 100 182 130 176" />
      </G>
      {mood === 'happy' || mood === 'cheer' ? (
        <G fill={DINO.blush} opacity={0.9}>
          <Ellipse cx={48} cy={106} rx={10} ry={6} />
          <Ellipse cx={152} cy={106} rx={10} ry={6} />
        </G>
      ) : null}
      <Eye cx={72} mood={mood} blink={blink} side="left" />
      <Eye cx={128} mood={mood} blink={blink} side="right" />
      <Brows mood={mood} />
      <Mouth mood={mood} />
      {mood === 'sad' ? <Path d="M 50 102 Q 44 112 50 116 Q 56 112 50 102 Z" fill="#9BE0FF" /> : null}
      {/* top sheen */}
      <Path d="M 70 40 Q 100 30 128 40" stroke="#FFFFFF" strokeOpacity={0.4} strokeWidth={5} strokeLinecap="round" fill="none" />
    </G>
  );
}

function Defsets() {
  return (
    <Defs>
      <LinearGradient id="dinoBody" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={DINO.bodyTop} />
        <Stop offset="0.5" stopColor={DINO.body} />
        <Stop offset="1" stopColor={DINO.bodyDeep} />
      </LinearGradient>
      <RadialGradient id="dinoLimb" cx="0.3" cy="0.2" r="0.9">
        <Stop offset="0" stopColor={DINO.limb} />
        <Stop offset="1" stopColor={DINO.limbDeep} />
      </RadialGradient>
      <LinearGradient id="dinoSpike" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FFC94D" />
        <Stop offset="1" stopColor={DINO.spikeDeep} />
      </LinearGradient>
    </Defs>
  );
}

/** Short stubby arms: a thick rounded stroke from the shoulder with three little claws. */
const LEFT_ARM = 'M 50 124 Q 34 128 24 144';
const RIGHT_ARM = 'M 150 124 Q 166 128 176 144';

function Arm({ side, size }: { side: 'left' | 'right'; size: number }) {
  const claws = side === 'left' ? [[14, 147], [19, 154], [27, 156]] : [[186, 147], [181, 154], [173, 156]];
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Path d={side === 'left' ? LEFT_ARM : RIGHT_ARM} stroke={DINO.limbDeep} strokeWidth={21} strokeLinecap="round" fill="none" />
      <Path d={side === 'left' ? LEFT_ARM : RIGHT_ARM} stroke={DINO.limb} strokeWidth={15} strokeLinecap="round" fill="none" />
      <G fill={DINO.claw}>
        {claws.map(([x, y]) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={2.8} />
        ))}
      </G>
    </Svg>
  );
}

/**
 * Zumi, a chubby baby dinosaur. Moods change the eyes, brows, mouth and arm pose;
 * Zumi bobs gently, blinks now and then, waves when happy and pumps both arms when cheering.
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

  const [leftRest, rightRest] = ARM_REST[mood];
  const swing = mood === 'cheer' ? 22 : mood === 'happy' ? 24 : 0;
  const leftAngle = flap.interpolate({ inputRange: [0, 1], outputRange: [`${leftRest}deg`, `${leftRest + (mood === 'cheer' ? swing : 0)}deg`] });
  const rightAngle = flap.interpolate({ inputRange: [0, 1], outputRange: [`${rightRest}deg`, `${rightRest - swing}deg`] });

  const layer = { position: 'absolute' as const, left: 0, top: 0, width: size, height: size };

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Zumi the dinosaur, ${mood === 'idle' ? 'waiting' : mood}`}
      style={{ width: size, height: size, transform: [{ translateY: bob }, { scale: pop }] }}
    >
      <View style={layer} pointerEvents="none">
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Defsets />
          <Body mood={mood} blink={blink} />
        </Svg>
      </View>
      <Animated.View style={[layer, { transformOrigin: '24% 62%', transform: [{ rotate: leftAngle }] }]} pointerEvents="none">
        <Arm side="left" size={size} />
      </Animated.View>
      <Animated.View style={[layer, { transformOrigin: '76% 62%', transform: [{ rotate: rightAngle }] }]} pointerEvents="none">
        <Arm side="right" size={size} />
      </Animated.View>
    </Animated.View>
  );
}
