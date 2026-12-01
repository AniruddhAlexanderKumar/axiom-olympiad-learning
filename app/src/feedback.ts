import { Platform, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Sound effects and haptics. Sounds are synthesised with the Web Audio API, so there are no
 * audio files to download. Native builds get vibration only.
 */

export type Cue = 'tap' | 'correct' | 'wrong' | 'complete' | 'levelUp' | 'combo';

const SOUND_KEY = 'zumi.sound';
let soundOn = true;

if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
  soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
} else {
  AsyncStorage.getItem(SOUND_KEY)
    .then((value) => {
      soundOn = value !== 'off';
    })
    .catch(() => undefined);
}

const listeners = new Set<(on: boolean) => void>();

export function isSoundOn(): boolean {
  return soundOn;
}

export function setSoundOn(on: boolean): void {
  soundOn = on;
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  AsyncStorage.setItem(SOUND_KEY, on ? 'on' : 'off').catch(() => undefined);
  listeners.forEach((listener) => listener(on));
  if (on) play('tap');
}

export function onSoundChange(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type Note = { f: number; t: number; d: number; wave?: OscillatorType; g?: number };

const CUES: Record<Cue, Note[]> = {
  tap: [{ f: 880, t: 0, d: 0.04, wave: 'triangle', g: 0.05 }],
  correct: [
    { f: 784, t: 0, d: 0.1, wave: 'triangle' },
    { f: 1175, t: 0.09, d: 0.18, wave: 'triangle' },
  ],
  wrong: [
    { f: 233, t: 0, d: 0.14, wave: 'square', g: 0.05 },
    { f: 185, t: 0.12, d: 0.22, wave: 'square', g: 0.05 },
  ],
  combo: [
    { f: 880, t: 0, d: 0.08, wave: 'triangle' },
    { f: 1109, t: 0.07, d: 0.08, wave: 'triangle' },
    { f: 1319, t: 0.14, d: 0.2, wave: 'triangle' },
  ],
  complete: [
    { f: 523, t: 0, d: 0.14, wave: 'triangle' },
    { f: 659, t: 0.12, d: 0.14, wave: 'triangle' },
    { f: 784, t: 0.24, d: 0.14, wave: 'triangle' },
    { f: 1047, t: 0.36, d: 0.4, wave: 'triangle' },
  ],
  levelUp: [
    { f: 392, t: 0, d: 0.12, wave: 'square', g: 0.05 },
    { f: 523, t: 0.11, d: 0.12, wave: 'square', g: 0.05 },
    { f: 659, t: 0.22, d: 0.12, wave: 'square', g: 0.05 },
    { f: 784, t: 0.33, d: 0.12, wave: 'square', g: 0.05 },
    { f: 1047, t: 0.44, d: 0.5, wave: 'triangle', g: 0.12 },
    { f: 1319, t: 0.44, d: 0.5, wave: 'triangle', g: 0.08 },
  ],
};

const VIBRATION: Partial<Record<Cue, number | number[]>> = {
  tap: 8,
  correct: 18,
  wrong: [0, 40, 60, 40],
  complete: [0, 30, 50, 30, 50, 60],
  levelUp: [0, 40, 40, 40, 40, 90],
  combo: 25,
};

let audio: AudioContext | null = null;

function context(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) audio = new Ctor();
  if (audio.state === 'suspended') audio.resume().catch(() => undefined);
  return audio;
}

function vibrate(cue: Cue): void {
  const pattern = VIBRATION[cue];
  if (pattern === undefined) return;
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
    } else {
      Vibration.vibrate(pattern);
    }
  } catch {
    // Haptics are a nice-to-have.
  }
}

/** Play a cue. Never throws; silently does nothing where audio is unavailable or muted. */
export function play(cue: Cue): void {
  vibrate(cue);
  if (!soundOn) return;
  try {
    const ctx = context();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    for (const note of CUES[cue]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.wave ?? 'sine';
      osc.frequency.setValueAtTime(note.f, now + note.t);
      const peak = note.g ?? 0.12;
      gain.gain.setValueAtTime(0.0001, now + note.t);
      gain.gain.exponentialRampToValueAtTime(peak, now + note.t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.t + note.d);
      osc.connect(gain).connect(master);
      osc.start(now + note.t);
      osc.stop(now + note.t + note.d + 0.05);
    }
  } catch {
    // Audio can be blocked by the browser; the app works the same without it.
  }
}
