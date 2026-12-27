export type SoundEffectKind =
  | 'tap'
  | 'quiz-correct'
  | 'quiz-wrong'
  | 'card-flip'
  | 'game-win'
  | 'game-invite'
  | 'timer-tick'
  | 'match-found'
  | 'shuffle'
  | 'combo-up'
  | 'pop'
  | 'choice-pick'
  | 'confetti'
  | 'turn-chime'
  | 'reaction-love'
  | 'reaction-laugh'
  | 'reaction-pop'
  | 'reaction-sad'
  | 'ring-outgoing'
  | 'ring-incoming';

export type HapticPatternKind =
  | 'light'
  | 'medium'
  | 'success'
  | 'warning'
  | 'reaction'
  | 'celebrate'
  | 'invite'
  | 'turn';

export interface ToneNote {
  frequency: number;
  endFrequency?: number;
  delaySeconds: number;
  durationSeconds: number;
  gain: number;
  type: OscillatorType;
}

const SOUND_PREF_KEY = 'mastiloop_sound_enabled_v1';
const REACTION_SOUND_PREF_KEY = 'mastiloop_reaction_sounds_v1';
const HAPTICS_PREF_KEY = 'mastiloop_haptics_enabled_v1';
const RINGTONE_PREF_KEY = 'mastiloop_ringtone_v2';
export const DEFAULT_WAITING_RINGTONE_URL = '/ringtones/default-waiting.mp3';

export type RingtoneId =
  | 'default-waiting'
  | 'messenger-bright'
  | 'classic-ring'
  | 'soft-chime';

export interface RingtoneOption {
  id: RingtoneId;
  label: string;
  description: string;
}

export const RINGTONE_OPTIONS: readonly RingtoneOption[] = [
  {
    id: 'default-waiting',
    label: 'MastiLoop Ring (Default)',
    description: 'Signature waiting call ringtone used by default for everyone',
  },
  {
    id: 'messenger-bright',
    label: 'Bubble Pop',
    description: 'Bright bouncing chime inspired by modern messenger apps',
  },
  {
    id: 'classic-ring',
    label: 'Classic Ring',
    description: 'Loud dual-bell telephone ring for noisy rooms',
  },
  {
    id: 'soft-chime',
    label: 'Warm Glow',
    description: 'Gentle ascending melody for calm alerts',
  },
] as const;

let sharedAudioContext: AudioContext | null = null;
let cachedEnabled: boolean | null = null;
let cachedReactionSoundsEnabled: boolean | null = null;
let cachedHapticsEnabled: boolean | null = null;
let cachedRingtoneId: RingtoneId | null = null;
let unlockListenerInstalled = false;
const cachedRingtoneWavUrls: Record<string, string> = {};
let activePreviewAudio: HTMLAudioElement | null = null;
let prewarmedIncomingAudio: HTMLAudioElement | null = null;
let incomingAudioUnlocked = false;
let incomingAudioUnlockInFlight = false;
let activeIncomingLoopCount = 0;

function isRingtoneId(value: string | null): value is RingtoneId {
  return (
    value === 'default-waiting' ||
    value === 'messenger-bright' ||
    value === 'classic-ring' ||
    value === 'soft-chime'
  );
}

export function getSelectedRingtoneId(): RingtoneId {
  if (cachedRingtoneId) return cachedRingtoneId;
  if (typeof window === 'undefined') return 'default-waiting';
  try {
    const raw = window.localStorage.getItem(RINGTONE_PREF_KEY);
    cachedRingtoneId = isRingtoneId(raw) ? raw : 'default-waiting';
  } catch {
    cachedRingtoneId = 'default-waiting';
  }
  return cachedRingtoneId;
}

export function setSelectedRingtoneId(id: RingtoneId): void {
  cachedRingtoneId = id;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RINGTONE_PREF_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

function readStoredBoolean(key: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? true : raw !== 'false';
  } catch {
    return true;
  }
}

function writeStoredBoolean(key: string, enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

export function isSoundEffectsEnabled(): boolean {
  if (cachedEnabled !== null) return cachedEnabled;
  cachedEnabled = readStoredBoolean(SOUND_PREF_KEY);
  return cachedEnabled;
}

export function setSoundEffectsEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  writeStoredBoolean(SOUND_PREF_KEY, enabled);
}

export function isReactionSoundsEnabled(): boolean {
  if (cachedReactionSoundsEnabled !== null) return cachedReactionSoundsEnabled;
  cachedReactionSoundsEnabled = readStoredBoolean(REACTION_SOUND_PREF_KEY);
  return cachedReactionSoundsEnabled;
}

export function setReactionSoundsEnabled(enabled: boolean): void {
  cachedReactionSoundsEnabled = enabled;
  writeStoredBoolean(REACTION_SOUND_PREF_KEY, enabled);
}

export function isHapticsEnabled(): boolean {
  if (cachedHapticsEnabled !== null) return cachedHapticsEnabled;
  cachedHapticsEnabled = readStoredBoolean(HAPTICS_PREF_KEY);
  return cachedHapticsEnabled;
}

export function setHapticsEnabled(enabled: boolean): void {
  cachedHapticsEnabled = enabled;
  writeStoredBoolean(HAPTICS_PREF_KEY, enabled);
}

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function getHapticPattern(kind: HapticPatternKind): number | number[] {
  switch (kind) {
    case 'light':
      return 12;
    case 'medium':
      return 22;
    case 'reaction':
      return [14, 28, 18];
    case 'turn':
      return [18, 40, 24];
    case 'success':
      return [16, 36, 28];
    case 'warning':
      return [42, 34, 42];
    case 'invite':
      return [24, 55, 24, 55, 40];
    case 'celebrate':
      return [20, 32, 24, 32, 48];
  }
}

export function triggerHaptic(kind: HapticPatternKind = 'light'): boolean {
  if (!isHapticsEnabled() || !isHapticsSupported()) return false;
  try {
    return Boolean(navigator.vibrate(getHapticPattern(kind)));
  } catch {
    return false;
  }
}

function isReactionSoundKind(kind: SoundEffectKind): boolean {
  return (
    kind === 'reaction-love' ||
    kind === 'reaction-laugh' ||
    kind === 'reaction-pop' ||
    kind === 'reaction-sad'
  );
}

function getPairedHapticKind(kind: SoundEffectKind): HapticPatternKind | null {
  switch (kind) {
    case 'quiz-correct':
    case 'match-found':
      return 'success';
    case 'quiz-wrong':
      return 'warning';
    case 'combo-up':
    case 'game-win':
    case 'confetti':
      return 'celebrate';
    case 'card-flip':
    case 'choice-pick':
    case 'pop':
      return 'light';
    case 'game-invite':
      return 'invite';
    case 'turn-chime':
      return 'turn';
    case 'reaction-love':
    case 'reaction-laugh':
    case 'reaction-pop':
    case 'reaction-sad':
      return 'reaction';
    default:
      return null;
  }
}

export function getSoundToneSpec(kind: SoundEffectKind): ToneNote[] {
  if (kind === 'tap') {
    return [
      {
        frequency: 540,
        endFrequency: 360,
        delaySeconds: 0,
        durationSeconds: 0.038,
        gain: 0.032,
        type: 'sine',
      },
    ];
  }

  if (kind === 'quiz-correct') {
    return [
      {
        frequency: 523.25, // C5
        delaySeconds: 0,
        durationSeconds: 0.11,
        gain: 0.055,
        type: 'triangle',
      },
      {
        frequency: 659.25, // E5
        delaySeconds: 0.075,
        durationSeconds: 0.17,
        gain: 0.06,
        type: 'sine',
      },
    ];
  }

  if (kind === 'quiz-wrong') {
    return [
      {
        frequency: 311.13, // Eb4
        endFrequency: 246.94, // B3
        delaySeconds: 0,
        durationSeconds: 0.16,
        gain: 0.05,
        type: 'triangle',
      },
    ];
  }

  if (kind === 'card-flip') {
    return [
      {
        frequency: 392,
        endFrequency: 587.33,
        delaySeconds: 0,
        durationSeconds: 0.065,
        gain: 0.035,
        type: 'sine',
      },
    ];
  }

  if (kind === 'timer-tick') {
    return [
      {
        frequency: 880,
        delaySeconds: 0,
        durationSeconds: 0.04,
        gain: 0.028,
        type: 'sine',
      },
    ];
  }

  if (kind === 'match-found') {
    return [
      {
        frequency: 587.33, // D5
        delaySeconds: 0,
        durationSeconds: 0.1,
        gain: 0.065,
        type: 'triangle',
      },
      {
        frequency: 783.99, // G5
        delaySeconds: 0.07,
        durationSeconds: 0.12,
        gain: 0.07,
        type: 'triangle',
      },
      {
        frequency: 1174.66, // D6
        delaySeconds: 0.14,
        durationSeconds: 0.24,
        gain: 0.075,
        type: 'sine',
      },
    ];
  }

  if (kind === 'shuffle') {
    return [
      { frequency: 260, endFrequency: 420, delaySeconds: 0, durationSeconds: 0.05, gain: 0.032, type: 'triangle' },
      { frequency: 340, endFrequency: 560, delaySeconds: 0.045, durationSeconds: 0.055, gain: 0.036, type: 'triangle' },
      { frequency: 440, endFrequency: 680, delaySeconds: 0.09, durationSeconds: 0.06, gain: 0.038, type: 'sine' },
    ];
  }

  if (kind === 'combo-up') {
    return [
      { frequency: 523.25, delaySeconds: 0, durationSeconds: 0.08, gain: 0.06, type: 'triangle' },
      { frequency: 659.25, delaySeconds: 0.06, durationSeconds: 0.08, gain: 0.065, type: 'triangle' },
      { frequency: 783.99, delaySeconds: 0.12, durationSeconds: 0.09, gain: 0.07, type: 'triangle' },
      { frequency: 1046.5, delaySeconds: 0.18, durationSeconds: 0.22, gain: 0.08, type: 'sine' },
    ];
  }

  if (kind === 'pop') {
    return [
      { frequency: 420, endFrequency: 720, delaySeconds: 0, durationSeconds: 0.06, gain: 0.045, type: 'sine' },
    ];
  }

  if (kind === 'choice-pick') {
    return [
      { frequency: 440, delaySeconds: 0, durationSeconds: 0.075, gain: 0.045, type: 'triangle' },
      { frequency: 659.25, delaySeconds: 0.065, durationSeconds: 0.12, gain: 0.05, type: 'sine' },
    ];
  }

  if (kind === 'turn-chime') {
    return [
      { frequency: 440, delaySeconds: 0, durationSeconds: 0.08, gain: 0.048, type: 'triangle' },
      { frequency: 659.25, delaySeconds: 0.075, durationSeconds: 0.16, gain: 0.055, type: 'sine' },
    ];
  }

  if (kind === 'reaction-love') {
    return [
      { frequency: 783.99, delaySeconds: 0, durationSeconds: 0.09, gain: 0.048, type: 'sine' },
      { frequency: 987.77, delaySeconds: 0.06, durationSeconds: 0.1, gain: 0.05, type: 'triangle' },
      { frequency: 1174.66, delaySeconds: 0.12, durationSeconds: 0.18, gain: 0.052, type: 'sine' },
    ];
  }

  if (kind === 'reaction-laugh') {
    return [
      { frequency: 698.46, endFrequency: 783.99, delaySeconds: 0, durationSeconds: 0.055, gain: 0.046, type: 'triangle' },
      { frequency: 880, endFrequency: 987.77, delaySeconds: 0.065, durationSeconds: 0.055, gain: 0.048, type: 'triangle' },
      { frequency: 1046.5, delaySeconds: 0.13, durationSeconds: 0.11, gain: 0.05, type: 'sine' },
    ];
  }

  if (kind === 'reaction-pop') {
    return [
      { frequency: 659.25, endFrequency: 880, delaySeconds: 0, durationSeconds: 0.065, gain: 0.045, type: 'sine' },
      { frequency: 1046.5, delaySeconds: 0.055, durationSeconds: 0.1, gain: 0.042, type: 'triangle' },
    ];
  }

  if (kind === 'reaction-sad') {
    return [
      { frequency: 587.33, endFrequency: 523.25, delaySeconds: 0, durationSeconds: 0.11, gain: 0.042, type: 'sine' },
      { frequency: 493.88, endFrequency: 440, delaySeconds: 0.09, durationSeconds: 0.16, gain: 0.04, type: 'sine' },
    ];
  }

  if (kind === 'game-invite') {
    return [
      {
        frequency: 523.25, // C5
        delaySeconds: 0,
        durationSeconds: 0.12,
        gain: 0.1,
        type: 'triangle',
      },
      {
        frequency: 659.25, // E5
        delaySeconds: 0.11,
        durationSeconds: 0.12,
        gain: 0.11,
        type: 'triangle',
      },
      {
        frequency: 783.99, // G5
        delaySeconds: 0.22,
        durationSeconds: 0.22,
        gain: 0.12,
        type: 'sine',
      },
    ];
  }

  if (kind === 'game-win') {
    return [
      {
        frequency: 523.25, // C5
        delaySeconds: 0,
        durationSeconds: 0.11,
        gain: 0.07,
        type: 'triangle',
      },
      {
        frequency: 659.25, // E5
        delaySeconds: 0.08,
        durationSeconds: 0.11,
        gain: 0.075,
        type: 'triangle',
      },
      {
        frequency: 783.99, // G5
        delaySeconds: 0.16,
        durationSeconds: 0.12,
        gain: 0.08,
        type: 'triangle',
      },
      {
        frequency: 1046.5, // C6
        delaySeconds: 0.25,
        durationSeconds: 0.34,
        gain: 0.085,
        type: 'sine',
      },
    ];
  }

  if (kind === 'ring-outgoing') {
    return [
      {
        frequency: 440,
        delaySeconds: 0,
        durationSeconds: 0.9,
        gain: 0.42,
        type: 'sine',
      },
      {
        frequency: 480,
        delaySeconds: 0,
        durationSeconds: 0.9,
        gain: 0.38,
        type: 'sine',
      },
    ];
  }

  if (kind === 'ring-incoming') {
    return getIncomingRingtoneToneSpec(getSelectedRingtoneId());
  }

  return [
    {
      frequency: 523.25, // C5
      delaySeconds: 0,
      durationSeconds: 0.1,
      gain: 0.05,
      type: 'triangle',
    },
    {
      frequency: 659.25, // E5
      delaySeconds: 0.065,
      durationSeconds: 0.11,
      gain: 0.055,
      type: 'triangle',
    },
    {
      frequency: 783.99, // G5
      delaySeconds: 0.13,
      durationSeconds: 0.13,
      gain: 0.058,
      type: 'sine',
    },
    {
      frequency: 1046.5, // C6
      delaySeconds: 0.2,
      durationSeconds: 0.24,
      gain: 0.05,
      type: 'sine',
    },
  ];
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

function getOrCreatePrewarmedIncomingAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!prewarmedIncomingAudio) {
    try {
      const audio = new Audio(DEFAULT_WAITING_RINGTONE_URL);
      audio.preload = 'auto';
      audio.loop = true;
      audio.volume = 1;
      prewarmedIncomingAudio = audio;
    } catch {
      return null;
    }
  }
  return prewarmedIncomingAudio;
}

function unlockIncomingRingtoneElement(): void {
  if (incomingAudioUnlocked || incomingAudioUnlockInFlight || activeIncomingLoopCount > 0) {
    return;
  }
  const audio = getOrCreatePrewarmedIncomingAudio();
  if (!audio) return;
  incomingAudioUnlockInFlight = true;
  try {
    audio.muted = true;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise
        .then(() => {
          incomingAudioUnlocked = true;
          incomingAudioUnlockInFlight = false;
          if (activeIncomingLoopCount === 0) {
            try {
              audio.pause();
              audio.currentTime = 0;
              audio.muted = false;
              audio.volume = 1;
            } catch {
              // Ignore reset errors
            }
          } else {
            audio.muted = false;
            audio.volume = 1;
          }
        })
        .catch(() => {
          incomingAudioUnlockInFlight = false;
          if (activeIncomingLoopCount === 0) {
            audio.muted = false;
          }
        });
    } else {
      incomingAudioUnlocked = true;
      incomingAudioUnlockInFlight = false;
      if (activeIncomingLoopCount === 0) {
        audio.pause();
        audio.currentTime = 0;
      }
      audio.muted = false;
      audio.volume = 1;
    }
  } catch {
    incomingAudioUnlockInFlight = false;
    audio.muted = false;
  }
}

export function installAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || unlockListenerInstalled) return;
  unlockListenerInstalled = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    unlockIncomingRingtoneElement();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

if (typeof window !== 'undefined') {
  installAudioUnlockListeners();
}

export function unlockCallAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  unlockIncomingRingtoneElement();
}

function renderWaveSample(type: OscillatorType, phase: number): number {
  const normalized = phase - Math.floor(phase);
  if (type === 'triangle') {
    return 1 - 4 * Math.abs(Math.round(normalized - 0.25) - (normalized - 0.25));
  }
  if (type === 'square') {
    return normalized < 0.5 ? 1 : -1;
  }
  if (type === 'sawtooth') {
    return 2 * normalized - 1;
  }
  return Math.sin(2 * Math.PI * normalized);
}

/**
 * Synthesizes a 16-bit PCM mono WAV data URI for loud, reliable HTMLAudioElement
 * ringtone/ringback playback on mobile speaker channels.
 */
export function buildRingtoneWavDataUrl(
  kind: 'ring-outgoing' | 'ring-incoming',
  sampleRate = 16000,
  ringtoneId: RingtoneId = getSelectedRingtoneId(),
): string {
  const notes =
    kind === 'ring-incoming'
      ? getIncomingRingtoneToneSpec(ringtoneId)
      : getSoundToneSpec(kind);
  const totalSeconds = kind === 'ring-incoming' ? 1.95 : 2.2;
  const sampleCount = Math.max(1, Math.floor(sampleRate * totalSeconds));
  const pcmDataSize = sampleCount * 2;
  const buffer = new Uint8Array(44 + pcmDataSize);
  const view = new DataView(buffer.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      buffer[offset + i] = str.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmDataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcmDataSize, true);

  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / sampleRate;
    let mixed = 0;
    for (const note of notes) {
      if (t < note.delaySeconds || t > note.delaySeconds + note.durationSeconds) continue;
      const localT = t - note.delaySeconds;
      const attack = Math.min(1, localT / 0.015);
      const release = Math.min(1, (note.durationSeconds - localT) / 0.035);
      const env = Math.max(0, Math.min(attack, release));
      const base = renderWaveSample(note.type, note.frequency * localT);
      // Add subtle second harmonic on incoming ring for higher mobile speaker clarity
      const harmonic =
        kind === 'ring-incoming'
          ? 0.22 * Math.sin(2 * Math.PI * note.frequency * 2 * localT)
          : 0;
      mixed += (base + harmonic) * note.gain * env;
    }
    const clamped = Math.max(-0.96, Math.min(0.96, mixed));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(44 + i * 2, int16, true);
  }

  let binary = '';
  for (let i = 0; i < buffer.length; i += 1) {
    binary += String.fromCharCode(buffer[i]);
  }
  const encoded =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(buffer).toString('base64');
  return `data:audio/wav;base64,${encoded}`;
}

export function getIncomingRingtoneToneSpec(ringtoneId: RingtoneId): ToneNote[] {
  if (ringtoneId === 'classic-ring') {
    return [
      { frequency: 740, delaySeconds: 0, durationSeconds: 0.1, gain: 0.68, type: 'triangle' },
      { frequency: 932, delaySeconds: 0.09, durationSeconds: 0.1, gain: 0.72, type: 'triangle' },
      { frequency: 740, delaySeconds: 0.18, durationSeconds: 0.1, gain: 0.68, type: 'triangle' },
      { frequency: 932, delaySeconds: 0.27, durationSeconds: 0.1, gain: 0.72, type: 'triangle' },
      { frequency: 740, delaySeconds: 0.56, durationSeconds: 0.1, gain: 0.68, type: 'triangle' },
      { frequency: 932, delaySeconds: 0.65, durationSeconds: 0.12, gain: 0.75, type: 'triangle' },
    ];
  }
  if (ringtoneId === 'soft-chime') {
    return [
      { frequency: 523.25, delaySeconds: 0, durationSeconds: 0.24, gain: 0.62, type: 'sine' },
      { frequency: 659.25, delaySeconds: 0.22, durationSeconds: 0.24, gain: 0.68, type: 'sine' },
      { frequency: 783.99, delaySeconds: 0.44, durationSeconds: 0.36, gain: 0.72, type: 'sine' },
      { frequency: 1046.5, delaySeconds: 0.66, durationSeconds: 0.42, gain: 0.7, type: 'sine' },
    ];
  }
  // messenger-bright: bouncy, unmistakable rising pop chime
  return [
    { frequency: 659.25, delaySeconds: 0, durationSeconds: 0.13, gain: 0.66, type: 'triangle' },
    { frequency: 783.99, delaySeconds: 0.12, durationSeconds: 0.13, gain: 0.7, type: 'triangle' },
    { frequency: 987.77, delaySeconds: 0.24, durationSeconds: 0.16, gain: 0.74, type: 'sine' },
    { frequency: 1318.51, delaySeconds: 0.38, durationSeconds: 0.26, gain: 0.76, type: 'sine' },
    { frequency: 987.77, delaySeconds: 0.74, durationSeconds: 0.12, gain: 0.65, type: 'triangle' },
    { frequency: 1318.51, delaySeconds: 0.86, durationSeconds: 0.32, gain: 0.76, type: 'sine' },
  ];
}

function getRingtoneWavUrl(
  kind: 'ring-outgoing' | 'ring-incoming',
  ringtoneId: RingtoneId = getSelectedRingtoneId(),
): string {
  if (kind === 'ring-incoming' && ringtoneId === 'default-waiting') {
    return DEFAULT_WAITING_RINGTONE_URL;
  }
  const cacheKey = kind === 'ring-incoming' ? `${kind}:${ringtoneId}` : kind;
  const cached = cachedRingtoneWavUrls[cacheKey];
  if (cached) return cached;
  const generated = buildRingtoneWavDataUrl(kind, 16000, ringtoneId);
  cachedRingtoneWavUrls[cacheKey] = generated;
  return generated;
}

export function previewRingtone(ringtoneId: RingtoneId): void {
  if (typeof window === 'undefined') return;
  if (activePreviewAudio) {
    try {
      activePreviewAudio.pause();
      activePreviewAudio.currentTime = 0;
    } catch {
      // Ignore cleanup error
    }
    activePreviewAudio = null;
  }
  try {
    if (typeof Audio !== 'undefined') {
      const audio = new Audio(getRingtoneWavUrl('ring-incoming', ringtoneId));
      audio.volume = 0.9;
      activePreviewAudio = audio;
      audio.onended = () => {
        if (activePreviewAudio === audio) activePreviewAudio = null;
      };
      void audio.play().catch(() => {
        if (activePreviewAudio === audio) activePreviewAudio = null;
        // Fallback to Web Audio burst if blocked
        playRingtoneBurst(ringtoneId);
      });
      return;
    }
  } catch {
    // Fallback below
  }
  playRingtoneBurst(ringtoneId);
}

function playRingtoneBurst(ringtoneId: RingtoneId): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const notes = getIncomingRingtoneToneSpec(ringtoneId);
    const baseTime = ctx.currentTime;
    for (const note of notes) {
      const start = baseTime + note.delaySeconds;
      const stop = start + note.durationSeconds;
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.frequency, start);
      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(Math.min(0.28, note.gain * 0.3), start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, stop);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(start);
      osc.stop(stop + 0.02);
    }
  } catch {
    // Ignore audio errors
  }
}

export function playSoundEffect(kind: SoundEffectKind): boolean {
  const pairedHaptic = getPairedHapticKind(kind);
  if (pairedHaptic) {
    triggerHaptic(pairedHaptic);
  }
  const soundEnabled = isReactionSoundKind(kind)
    ? isReactionSoundsEnabled()
    : isSoundEffectsEnabled();
  if (!soundEnabled) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  const scheduleNotes = () => {
    const notes = getSoundToneSpec(kind);
    const baseTime = ctx.currentTime;

    for (const note of notes) {
      const start = baseTime + note.delaySeconds;
      const stop = start + note.durationSeconds;

      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = note.type;
      osc.frequency.setValueAtTime(note.frequency, start);
      if (note.endFrequency) {
        osc.frequency.exponentialRampToValueAtTime(note.endFrequency, stop);
      }

      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(start);
      osc.stop(stop + 0.02);
    }
  };

  try {
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          scheduleNotes();
        })
        .catch(() => {});
      return false;
    }
    scheduleNotes();
    return true;
  } catch {
    return false;
  }
}

export interface RingtoneLoopOptions {
  intervalMs?: number;
  onAutoplayBlocked?: (blocked: boolean) => void;
}

export function startRingtoneLoop(
  kind: 'ring-outgoing' | 'ring-incoming',
  optionsOrInterval: number | RingtoneLoopOptions = {},
): () => void {
  if (typeof window === 'undefined') return () => {};

  const opts: RingtoneLoopOptions =
    typeof optionsOrInterval === 'number'
      ? { intervalMs: optionsOrInterval }
      : optionsOrInterval;
  const intervalMs = opts.intervalMs ?? (kind === 'ring-incoming' ? 1900 : 2300);

  let stopped = false;
  let audioEl: HTMLAudioElement | null = null;
  let usingPrewarmed = false;

  const triggerVibration = () => {
    if (
      kind === 'ring-incoming' &&
      isHapticsEnabled() &&
      isHapticsSupported()
    ) {
      try {
        navigator.vibrate([420, 180, 420, 220, 620]);
      } catch {
        // Ignore browser vibration restrictions
      }
    }
  };

  const tryPlayAudio = () => {
    if (stopped || !audioEl || !isSoundEffectsEnabled()) return;
    if (!audioEl.paused && !audioEl.muted) return;
    try {
      audioEl.muted = false;
      audioEl.volume = 1;
      void audioEl
        .play()
        .then(() => {
          if (usingPrewarmed) {
            incomingAudioUnlocked = true;
          }
          if (!stopped) {
            opts.onAutoplayBlocked?.(false);
          }
        })
        .catch(() => {
          if (!stopped) {
            opts.onAutoplayBlocked?.(true);
            playSoundEffect(kind);
          }
        });
    } catch {
      if (!stopped) {
        opts.onAutoplayBlocked?.(true);
        playSoundEffect(kind);
      }
    }
  };

  if (typeof Audio !== 'undefined' && isSoundEffectsEnabled()) {
    const selectedRingtone = getSelectedRingtoneId();
    if (kind === 'ring-incoming' && selectedRingtone === 'default-waiting') {
      audioEl = getOrCreatePrewarmedIncomingAudio();
      if (audioEl) {
        usingPrewarmed = true;
        activeIncomingLoopCount += 1;
        try {
          audioEl.loop = true;
          audioEl.muted = false;
          audioEl.volume = 1;
          audioEl.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
    } else {
      try {
        audioEl = new Audio(getRingtoneWavUrl(kind, selectedRingtone));
        audioEl.loop = true;
        audioEl.volume = 1;
      } catch {
        audioEl = null;
      }
    }
  }

  if (audioEl) {
    tryPlayAudio();
  } else {
    playSoundEffect(kind);
  }
  triggerVibration();

  const onVisibilityChange = () => {
    if (stopped) return;
    if (audioEl && audioEl.paused && isSoundEffectsEnabled()) {
      tryPlayAudio();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  const timer = window.setInterval(() => {
    if (stopped) return;
    triggerVibration();
    if (audioEl) {
      if (audioEl.paused && isSoundEffectsEnabled()) {
        tryPlayAudio();
      }
    } else {
      playSoundEffect(kind);
    }
  }, intervalMs);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (audioEl) {
      if (usingPrewarmed) {
        activeIncomingLoopCount = Math.max(0, activeIncomingLoopCount - 1);
        if (activeIncomingLoopCount === 0) {
          try {
            audioEl.pause();
            audioEl.currentTime = 0;
            audioEl.muted = false;
            audioEl.volume = 1;
          } catch {
            // Ignore audio cleanup errors
          }
        }
      } else {
        try {
          audioEl.pause();
          audioEl.src = '';
        } catch {
          // Ignore audio cleanup errors
        }
      }
      audioEl = null;
    }
    if (kind === 'ring-incoming' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  };
}

export function playTapSound(): boolean {
  return playSoundEffect('tap');
}

export function playQuizCorrectSound(): boolean {
  return playSoundEffect('quiz-correct');
}

export function playConfettiSound(): boolean {
  return playSoundEffect('confetti');
}

export function playQuizWrongSound(): boolean {
  return playSoundEffect('quiz-wrong');
}

export function playCardFlipSound(): boolean {
  return playSoundEffect('card-flip');
}

export function playGameWinSound(): boolean {
  return playSoundEffect('game-win');
}

export function playGameInviteSound(): boolean {
  return playSoundEffect('game-invite');
}

export function playTimerTickSound(): boolean {
  return playSoundEffect('timer-tick');
}

export function playMatchFoundSound(): boolean {
  return playSoundEffect('match-found');
}

export function playShuffleSound(): boolean {
  return playSoundEffect('shuffle');
}

export function playComboUpSound(): boolean {
  return playSoundEffect('combo-up');
}

export function playPopSound(): boolean {
  return playSoundEffect('pop');
}

export function playChoicePickSound(): boolean {
  return playSoundEffect('choice-pick');
}

export function playTurnChimeSound(): boolean {
  return playSoundEffect('turn-chime');
}

export function resolveReactionSoundKind(emojiOrType?: string): SoundEffectKind {
  const normalized = (emojiOrType ?? '').trim().toLowerCase();
  if (
    normalized === 'love' ||
    normalized === 'heart' ||
    normalized === 'like' ||
    /[❤♥😍🥰💖💕💗💓😘🔥]/u.test(normalized)
  ) {
    return 'reaction-love';
  }
  if (
    normalized === 'laugh' ||
    normalized === 'haha' ||
    normalized === 'joy' ||
    /[😂🤣😄😆😁🎉🥳]/u.test(normalized)
  ) {
    return 'reaction-laugh';
  }
  if (
    normalized === 'sad' ||
    normalized === 'cry' ||
    /[😢😭😔😞🥺💔]/u.test(normalized)
  ) {
    return 'reaction-sad';
  }
  return 'reaction-pop';
}

export function playReactionFeedback(emojiOrType?: string): boolean {
  return playSoundEffect(resolveReactionSoundKind(emojiOrType));
}
