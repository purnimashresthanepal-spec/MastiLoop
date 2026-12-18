export type SoundEffectKind =
  | 'tap'
  | 'quiz-correct'
  | 'quiz-wrong'
  | 'card-flip'
  | 'game-win'
  | 'game-invite'
  | 'timer-tick'
  | 'match-found'
  | 'confetti'
  | 'ring-outgoing'
  | 'ring-incoming';

export interface ToneNote {
  frequency: number;
  endFrequency?: number;
  delaySeconds: number;
  durationSeconds: number;
  gain: number;
  type: OscillatorType;
}

const SOUND_PREF_KEY = 'mastiloop_sound_enabled_v1';

let sharedAudioContext: AudioContext | null = null;
let cachedEnabled: boolean | null = null;
let unlockListenerInstalled = false;
const cachedRingtoneWavUrls: Partial<Record<'ring-outgoing' | 'ring-incoming', string>> = {};

export function isSoundEffectsEnabled(): boolean {
  if (cachedEnabled !== null) return cachedEnabled;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    cachedEnabled = raw === null ? true : raw !== 'false';
  } catch {
    cachedEnabled = true;
  }
  return cachedEnabled;
}

export function setSoundEffectsEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors in restricted browsing modes.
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
    return [
      {
        frequency: 659.25, // E5
        delaySeconds: 0,
        durationSeconds: 0.22,
        gain: 0.65,
        type: 'triangle',
      },
      {
        frequency: 783.99, // G5
        delaySeconds: 0.22,
        durationSeconds: 0.22,
        gain: 0.7,
        type: 'triangle',
      },
      {
        frequency: 987.77, // B5
        delaySeconds: 0.44,
        durationSeconds: 0.45,
        gain: 0.75,
        type: 'sine',
      },
    ];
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

export function installAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || unlockListenerInstalled) return;
  unlockListenerInstalled = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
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
): string {
  const notes = getSoundToneSpec(kind);
  const totalSeconds = kind === 'ring-incoming' ? 1.85 : 2.2;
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

function getRingtoneWavUrl(kind: 'ring-outgoing' | 'ring-incoming'): string {
  const cached = cachedRingtoneWavUrls[kind];
  if (cached) return cached;
  const generated = buildRingtoneWavDataUrl(kind);
  cachedRingtoneWavUrls[kind] = generated;
  return generated;
}

export function playSoundEffect(kind: SoundEffectKind): boolean {
  if (!isSoundEffectsEnabled()) return false;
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

  const triggerVibration = () => {
    if (kind === 'ring-incoming' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([260, 120, 260]);
      } catch {
        // Ignore browser vibration restrictions
      }
    }
  };

  if (typeof Audio !== 'undefined' && isSoundEffectsEnabled()) {
    try {
      audioEl = new Audio(getRingtoneWavUrl(kind));
      audioEl.loop = true;
      audioEl.volume = 1;
      void audioEl
        .play()
        .then(() => {
          if (!stopped) {
            opts.onAutoplayBlocked?.(false);
          }
        })
        .catch(() => {
          if (!stopped) {
            opts.onAutoplayBlocked?.(true);
            // Fall back to Web Audio burst if HTMLAudio playback was blocked
            playSoundEffect(kind);
          }
        });
    } catch {
      audioEl = null;
    }
  }

  if (!audioEl) {
    playSoundEffect(kind);
  }
  triggerVibration();

  const timer = window.setInterval(() => {
    if (stopped) return;
    triggerVibration();
    if (audioEl) {
      if (audioEl.paused && isSoundEffectsEnabled()) {
        void audioEl
          .play()
          .then(() => {
            if (!stopped) {
              opts.onAutoplayBlocked?.(false);
            }
          })
          .catch(() => {
            if (!stopped) {
              playSoundEffect(kind);
            }
          });
      }
    } else {
      playSoundEffect(kind);
    }
  }, intervalMs);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.src = '';
      } catch {
        // Ignore audio cleanup errors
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
