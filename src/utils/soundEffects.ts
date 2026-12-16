export type SoundEffectKind = 'tap' | 'quiz-correct' | 'confetti' | 'ring-outgoing' | 'ring-incoming';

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

  if (kind === 'ring-outgoing') {
    return [
      {
        frequency: 440,
        delaySeconds: 0,
        durationSeconds: 0.65,
        gain: 0.045,
        type: 'sine',
      },
      {
        frequency: 480,
        delaySeconds: 0,
        durationSeconds: 0.65,
        gain: 0.04,
        type: 'sine',
      },
    ];
  }

  if (kind === 'ring-incoming') {
    return [
      {
        frequency: 659.25, // E5
        delaySeconds: 0,
        durationSeconds: 0.18,
        gain: 0.08,
        type: 'triangle',
      },
      {
        frequency: 783.99, // G5
        delaySeconds: 0.19,
        durationSeconds: 0.18,
        gain: 0.085,
        type: 'triangle',
      },
      {
        frequency: 987.77, // B5
        delaySeconds: 0.38,
        durationSeconds: 0.3,
        gain: 0.09,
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

export function playSoundEffect(kind: SoundEffectKind): boolean {
  if (!isSoundEffectsEnabled()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  const notes = getSoundToneSpec(kind);
  const baseTime = ctx.currentTime;

  try {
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
      gainNode.gain.exponentialRampToValueAtTime(note.gain, start + 0.012);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(start);
      osc.stop(stop + 0.015);
    }
    return true;
  } catch {
    return false;
  }
}

export function startRingtoneLoop(
  kind: 'ring-outgoing' | 'ring-incoming',
  intervalMs = kind === 'ring-incoming' ? 2100 : 2500,
): () => void {
  if (typeof window === 'undefined') return () => {};
  let stopped = false;
  playSoundEffect(kind);
  const timer = window.setInterval(() => {
    if (!stopped) {
      playSoundEffect(kind);
    }
  }, intervalMs);

  return () => {
    stopped = true;
    window.clearInterval(timer);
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
