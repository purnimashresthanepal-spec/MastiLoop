import type { PartySoundId, VibeTrackId } from './entertainmentLogic';
import { isSoundEffectsEnabled, triggerHaptic } from './soundEffects';

let sharedPartyCtx: AudioContext | null = null;
let sharedReverbBuffer: AudioBuffer | null = null;
let sharedReverbNode: ConvolverNode | null = null;
let sharedReverbGain: GainNode | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;

function getPartyAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedPartyCtx || sharedPartyCtx.state === 'closed') {
    sharedPartyCtx = new AudioCtx();
    sharedReverbBuffer = null;
    sharedReverbNode = null;
    sharedReverbGain = null;
    sharedNoiseBuffer = null;
  }
  if (sharedPartyCtx.state === 'suspended') {
    void sharedPartyCtx.resume().catch(() => {});
  }
  return sharedPartyCtx;
}

function getSharedNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const durationSeconds = 2.0;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Generates a subtle warm room impulse response for natural acoustic tails.
 */
function getRoomReverbBus(ctx: AudioContext): GainNode {
  if (sharedReverbNode && sharedReverbGain) {
    return sharedReverbGain;
  }
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 1.15);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      // Fast natural early reflection + smooth exponential decay
      const decay = Math.pow(1 - t, 3.1);
      channelData[i] = (Math.random() * 2 - 1) * decay;
    }
  }
  sharedReverbBuffer = impulse;
  const convolver = ctx.createConvolver();
  convolver.buffer = sharedReverbBuffer;
  const wetGain = ctx.createGain();
  wetGain.gain.setValueAtTime(0.28, ctx.currentTime);
  const inputBus = ctx.createGain();
  inputBus.gain.setValueAtTime(1, ctx.currentTime);

  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.frequency.setValueAtTime(3400, ctx.currentTime);

  inputBus.connect(convolver);
  convolver.connect(toneFilter);
  toneFilter.connect(wetGain);
  wetGain.connect(ctx.destination);

  sharedReverbNode = convolver;
  sharedReverbGain = inputBus;
  return inputBus;
}

function connectWithRoom(ctx: AudioContext, node: AudioNode, wetAmount = 0.25): void {
  node.connect(ctx.destination);
  if (wetAmount > 0.01) {
    const send = ctx.createGain();
    send.gain.setValueAtTime(wetAmount, ctx.currentTime);
    node.connect(send);
    send.connect(getRoomReverbBus(ctx));
  }
}

function playFilteredTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    delay: number;
    duration: number;
    gain: number;
    attack?: number;
    filterType?: BiquadFilterType;
    filterFreq?: number;
    filterEndFreq?: number;
    filterQ?: number;
    wet?: number;
    detune?: number;
  },
) {
  const t0 = ctx.currentTime + opts.delay;
  const t1 = t0 + opts.duration;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gainNode = ctx.createGain();

  osc.type = opts.type;
  osc.frequency.setValueAtTime(Math.max(20, opts.startFreq), t0);
  if (opts.detune) osc.detune.setValueAtTime(opts.detune, t0);
  if (opts.endFreq && opts.endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t1);
  }

  filter.type = opts.filterType ?? 'lowpass';
  filter.frequency.setValueAtTime(opts.filterFreq ?? 4200, t0);
  if (opts.filterQ) filter.Q.setValueAtTime(opts.filterQ, t0);
  if (opts.filterEndFreq && opts.filterEndFreq > 0) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEndFreq), t1);
  }

  const attack = Math.min(opts.attack ?? 0.012, opts.duration * 0.35);
  gainNode.gain.setValueAtTime(0.0001, t0);
  gainNode.gain.exponentialRampToValueAtTime(opts.gain, t0 + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t1);

  osc.connect(filter);
  filter.connect(gainNode);
  connectWithRoom(ctx, gainNode, opts.wet ?? 0.22);

  osc.start(t0);
  osc.stop(t1 + 0.04);
}

function playNoiseBurst(
  ctx: AudioContext,
  opts: {
    delay: number;
    duration: number;
    gain: number;
    freq: number;
    endFreq?: number;
    q?: number;
    type?: BiquadFilterType;
    attack?: number;
    wet?: number;
  },
) {
  const t0 = ctx.currentTime + opts.delay;
  const src = ctx.createBufferSource();
  src.buffer = getSharedNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.setValueAtTime(Math.max(40, opts.freq), t0);
  if (opts.endFreq && opts.endFreq > 0) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), t0 + opts.duration);
  }
  if (opts.q) filter.Q.setValueAtTime(opts.q, t0);

  const gainNode = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.006, opts.duration * 0.35);
  gainNode.gain.setValueAtTime(0.0001, t0);
  gainNode.gain.exponentialRampToValueAtTime(opts.gain, t0 + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);

  src.connect(filter);
  filter.connect(gainNode);
  connectWithRoom(ctx, gainNode, opts.wet ?? 0.24);

  const randomOffset = Math.random() * 1.1;
  src.start(t0, randomOffset, opts.duration + 0.04);
  src.stop(t0 + opts.duration + 0.05);
}

/**
 * Plays a realistic warm brass note with slight detuned layering + breathy attack.
 */
function playBrassNote(
  ctx: AudioContext,
  freq: number,
  endFreq: number | undefined,
  delay: number,
  duration: number,
  gain: number,
) {
  playFilteredTone(ctx, {
    type: 'sawtooth',
    startFreq: freq,
    endFreq,
    delay,
    duration,
    gain: gain * 0.58,
    attack: 0.025,
    filterType: 'lowpass',
    filterFreq: 850,
    filterEndFreq: 2600,
    wet: 0.32,
  });
  playFilteredTone(ctx, {
    type: 'sawtooth',
    startFreq: freq,
    endFreq,
    detune: 6,
    delay,
    duration,
    gain: gain * 0.44,
    attack: 0.032,
    filterType: 'lowpass',
    filterFreq: 750,
    filterEndFreq: 2200,
    wet: 0.32,
  });
  // Soft breath noise on attack
  playNoiseBurst(ctx, {
    delay,
    duration: 0.05,
    gain: gain * 0.14,
    freq: freq * 2.2,
    q: 2.0,
    wet: 0.18,
  });
}

/**
 * Plays an acoustic snare hit (resonant shell body + snappy wire rattle).
 */
function playSnareHit(ctx: AudioContext, delay: number, gain: number, tight = false) {
  playFilteredTone(ctx, {
    type: 'triangle',
    startFreq: tight ? 220 : 195,
    endFreq: tight ? 140 : 118,
    delay,
    duration: tight ? 0.06 : 0.085,
    gain: gain * 0.65,
    attack: 0.002,
    filterFreq: 900,
    wet: 0.18,
  });
  playNoiseBurst(ctx, {
    delay,
    duration: tight ? 0.055 : 0.12,
    gain: gain * 0.9,
    freq: tight ? 2200 : 1850,
    q: 0.85,
    type: 'highpass',
    attack: 0.002,
    wet: 0.28,
  });
}

/**
 * Plays a realistic struck metal bell/coin transient using inharmonic partials.
 */
function playMetallicPing(
  ctx: AudioContext,
  baseFreq: number,
  delay: number,
  duration: number,
  gain: number,
  wet = 0.28,
) {
  const partials = [
    { ratio: 1.0, amp: 1.0, decay: 1.0 },
    { ratio: 2.71, amp: 0.42, decay: 0.68 },
    { ratio: 3.92, amp: 0.24, decay: 0.46 },
    { ratio: 5.41, amp: 0.14, decay: 0.32 },
  ];
  partials.forEach((p) => {
    playFilteredTone(ctx, {
      type: 'sine',
      startFreq: baseFreq * p.ratio,
      delay,
      duration: Math.max(0.05, duration * p.decay),
      gain: gain * p.amp,
      attack: 0.002,
      filterFreq: 9500,
      wet,
    });
  });
}

export function playPartySound(soundId: PartySoundId): boolean {
  triggerHaptic(
    soundId === 'fanfare' || soundId === 'applause'
      ? 'celebrate'
      : soundId === 'fail'
        ? 'warning'
        : 'medium',
  );
  if (!isSoundEffectsEnabled()) return false;
  const ctx = getPartyAudioContext();
  if (!ctx) return false;

  try {
    switch (soundId) {
      case 'fanfare': {
        // Warm brass stadium victory fanfare + soft cymbal shimmer
        playBrassNote(ctx, 523.25, undefined, 0, 0.16, 0.13); // C5
        playBrassNote(ctx, 523.25, undefined, 0.14, 0.12, 0.12); // C5
        playBrassNote(ctx, 523.25, undefined, 0.27, 0.12, 0.12); // C5
        playBrassNote(ctx, 659.25, undefined, 0.4, 0.28, 0.14); // E5
        playBrassNote(ctx, 783.99, undefined, 0.4, 0.28, 0.12); // G5
        playBrassNote(ctx, 1046.5, undefined, 0.62, 0.62, 0.15); // C6
        playBrassNote(ctx, 783.99, undefined, 0.62, 0.62, 0.11); // G5
        playBrassNote(ctx, 523.25, undefined, 0.62, 0.62, 0.11); // C5
        playNoiseBurst(ctx, {
          delay: 0.62,
          duration: 0.72,
          gain: 0.09,
          freq: 5200,
          type: 'highpass',
          attack: 0.01,
          wet: 0.42,
        });
        break;
      }
      case 'airhorn': {
        // Rich multi-harmonic arena airhorn blasts
        const blasts = [
          { delay: 0, dur: 0.14 },
          { delay: 0.16, dur: 0.14 },
          { delay: 0.34, dur: 0.56 },
        ];
        blasts.forEach(({ delay, dur }) => {
          [466.16, 470.5, 462.5].forEach((freq, idx) => {
            playFilteredTone(ctx, {
              type: 'sawtooth',
              startFreq: freq,
              endFreq: freq * 0.985,
              delay,
              duration: dur,
              gain: idx === 0 ? 0.075 : 0.05,
              attack: 0.014,
              filterType: 'bandpass',
              filterFreq: 1450,
              filterQ: 0.9,
              wet: 0.35,
            });
          });
          playFilteredTone(ctx, {
            type: 'triangle',
            startFreq: 233.08,
            delay,
            duration: dur,
            gain: 0.07,
            attack: 0.014,
            filterFreq: 900,
            wet: 0.25,
          });
        });
        break;
      }
      case 'drumroll': {
        // Natural accelerating acoustic snare buzz roll + crash finish
        let t = 0;
        for (let i = 0; i < 20; i += 1) {
          const progress = i / 19;
          const gain = 0.032 + progress * 0.095;
          playSnareHit(ctx, t, gain, true);
          t += 0.068 - progress * 0.028;
        }
        // Final accent + crash cymbal
        playSnareHit(ctx, t + 0.03, 0.14, false);
        playNoiseBurst(ctx, {
          delay: t + 0.03,
          duration: 0.9,
          gain: 0.12,
          freq: 4800,
          type: 'highpass',
          attack: 0.008,
          wet: 0.45,
        });
        break;
      }
      case 'rimshot': {
        // Crisp acoustic "Ba-dum-tss!"
        playFilteredTone(ctx, {
          type: 'sine',
          startFreq: 155,
          endFreq: 76,
          delay: 0,
          duration: 0.14,
          gain: 0.19,
          attack: 0.003,
          filterFreq: 600,
          wet: 0.2,
        });
        playSnareHit(ctx, 0.16, 0.14, false);
        playNoiseBurst(ctx, {
          delay: 0.34,
          duration: 0.62,
          gain: 0.12,
          freq: 5200,
          type: 'highpass',
          attack: 0.006,
          wet: 0.38,
        });
        break;
      }
      case 'applause': {
        // Layered realistic audience clapping with varied hand tones & room tail
        const claps = 42;
        for (let i = 0; i < claps; i += 1) {
          const progress = i / claps;
          const swell =
            progress < 0.2
              ? 0.45 + progress * 2.5
              : progress < 0.72
                ? 1.0
                : Math.max(0.18, 1 - (progress - 0.72) * 3.1);
          const delay = i * 0.034 + Math.random() * 0.028;
          const freq = 950 + Math.random() * 1450;
          playNoiseBurst(ctx, {
            delay,
            duration: 0.042 + Math.random() * 0.035,
            gain: (0.042 + Math.random() * 0.025) * swell,
            freq,
            q: 1.4 + Math.random() * 1.1,
            type: 'bandpass',
            attack: 0.002,
            wet: 0.42,
          });
        }
        break;
      }
      case 'fail': {
        // Warm muted trombone "Wah-wah-wah-waaaah"
        const steps = [
          { start: 293.66, end: 277.18, delay: 0, dur: 0.28 },
          { start: 277.18, end: 261.63, delay: 0.31, dur: 0.28 },
          { start: 261.63, end: 246.94, delay: 0.62, dur: 0.28 },
          { start: 246.94, end: 210.0, delay: 0.93, dur: 0.75 },
        ];
        steps.forEach((s, idx) => {
          playFilteredTone(ctx, {
            type: 'sawtooth',
            startFreq: s.start,
            endFreq: s.end,
            delay: s.delay,
            duration: s.dur,
            gain: idx === 3 ? 0.11 : 0.095,
            attack: 0.035,
            filterType: 'bandpass',
            filterFreq: 520,
            filterEndFreq: idx === 3 ? 320 : 980,
            filterQ: 2.2,
            wet: 0.34,
          });
        });
        break;
      }
      case 'coin': {
        // Crisp double metallic chime like a real arcade/gold coin
        playMetallicPing(ctx, 1318.51, 0, 0.26, 0.11, 0.3);
        playMetallicPing(ctx, 1975.53, 0.075, 0.48, 0.1, 0.36);
        break;
      }
      case 'boing': {
        // Organic springy jaw-harp / elastic bounce
        const t0 = ctx.currentTime;
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gainNode = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165, t0);
        osc.frequency.exponentialRampToValueAtTime(340, t0 + 0.12);
        osc.frequency.exponentialRampToValueAtTime(195, t0 + 0.62);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(14, t0);
        lfoGain.gain.setValueAtTime(95, t0);
        lfoGain.gain.exponentialRampToValueAtTime(6, t0 + 0.6);

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, t0);

        gainNode.gain.setValueAtTime(0.0001, t0);
        gainNode.gain.exponentialRampToValueAtTime(0.18, t0 + 0.015);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.64);

        osc.connect(filter);
        filter.connect(gainNode);
        connectWithRoom(ctx, gainNode, 0.2);

        osc.start(t0);
        lfo.start(t0);
        osc.stop(t0 + 0.68);
        lfo.stop(t0 + 0.68);
        break;
      }
      case 'zap': {
        // Punchy laser sweep with sub transient
        playFilteredTone(ctx, {
          type: 'sawtooth',
          startFreq: 1950,
          endFreq: 130,
          delay: 0,
          duration: 0.26,
          gain: 0.11,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 2600,
          filterEndFreq: 420,
          filterQ: 2.8,
          wet: 0.24,
        });
        playFilteredTone(ctx, {
          type: 'sine',
          startFreq: 420,
          endFreq: 72,
          delay: 0,
          duration: 0.16,
          gain: 0.14,
          attack: 0.003,
          wet: 0.15,
        });
        break;
      }
      case 'countdown': {
        // Warm wooden marimba tones (3 - 2 - 1 - GO!)
        [0, 0.42, 0.84].forEach((delay) => {
          playMetallicPing(ctx, 523.25, delay, 0.18, 0.09, 0.22);
          playFilteredTone(ctx, {
            type: 'triangle',
            startFreq: 523.25,
            delay,
            duration: 0.16,
            gain: 0.1,
            attack: 0.003,
            filterFreq: 1800,
            wet: 0.2,
          });
        });
        playMetallicPing(ctx, 1046.5, 1.26, 0.56, 0.12, 0.35);
        playBrassNote(ctx, 783.99, undefined, 1.26, 0.42, 0.09);
        break;
      }
      case 'mystery': {
        // Lush warm cinematic minor-9th chord swell
        [220, 261.63, 329.63, 392, 493.88].forEach((freq, idx) => {
          playFilteredTone(ctx, {
            type: 'triangle',
            startFreq: freq,
            detune: idx % 2 === 0 ? -4 : 5,
            delay: idx * 0.075,
            duration: 1.05,
            gain: 0.068,
            attack: 0.18,
            filterType: 'lowpass',
            filterFreq: 680,
            filterEndFreq: 1950,
            wet: 0.45,
          });
        });
        break;
      }
      case 'sparkle': {
        // Celesta / harp glissando shimmer
        const notes = [1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2637.02];
        notes.forEach((freq, idx) => {
          playMetallicPing(ctx, freq, idx * 0.055, 0.48, 0.068, 0.42);
        });
        break;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Physical flapper-on-brass-peg tick sound whose pitch & loudness scale with wheel speed.
 */
export function playWheelTickSound(intensity = 1): boolean {
  if (!isSoundEffectsEnabled()) return false;
  const ctx = getPartyAudioContext();
  if (!ctx) return false;
  const clamped = Math.max(0.35, Math.min(1.2, intensity));
  try {
    // Crisp wooden/plastic flap click
    playNoiseBurst(ctx, {
      delay: 0,
      duration: 0.022,
      gain: 0.065 * clamped,
      freq: 2100 + Math.random() * 500,
      q: 3.4,
      attack: 0.001,
      wet: 0.12,
    });
    // Subtle wooden peg body knock
    playFilteredTone(ctx, {
      type: 'triangle',
      startFreq: 640 * clamped + Math.random() * 90,
      endFreq: 210,
      delay: 0,
      duration: 0.036,
      gain: 0.062 * clamped,
      attack: 0.001,
      filterFreq: 1600,
      wet: 0.1,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Realistic physical dice roll foley:
 * brief shake rattle followed by accelerating woody table bounces & settles.
 */
export function playDiceRattleSound(diceCount: 1 | 2 = 2): boolean {
  triggerHaptic('medium');
  if (!isSoundEffectsEnabled()) return false;
  const ctx = getPartyAudioContext();
  if (!ctx) return false;
  try {
    const playWoodenClick = (delay: number, energy: number, pitchShift = 1) => {
      // Hard ivory edge snap
      playNoiseBurst(ctx, {
        delay,
        duration: 0.018,
        gain: 0.11 * energy,
        freq: (2400 + Math.random() * 1100) * pitchShift,
        q: 2.8,
        type: 'bandpass',
        attack: 0.001,
        wet: 0.16,
      });
      // Woody table resonance
      playFilteredTone(ctx, {
        type: 'triangle',
        startFreq: (310 + Math.random() * 110) * pitchShift,
        endFreq: 155 * pitchShift,
        delay,
        duration: 0.042,
        gain: 0.095 * energy,
        attack: 0.001,
        filterFreq: 950,
        wet: 0.18,
      });
      // High glassy clack for ivory-on-ivory / hard shell
      playFilteredTone(ctx, {
        type: 'sine',
        startFreq: (1320 + Math.random() * 380) * pitchShift,
        endFreq: 980 * pitchShift,
        delay,
        duration: 0.022,
        gain: 0.042 * energy,
        attack: 0.001,
        filterFreq: 3500,
        wet: 0.14,
      });
    };

    // Quick cup shake (0 -> 0.18s)
    for (let i = 0; i < 4; i += 1) {
      playWoodenClick(i * 0.042 + Math.random() * 0.012, 0.55 + i * 0.08, 1.05 + (i % 2) * 0.12);
    }

    // Main die bounce & tumble sequence on wood table (0.20 -> 0.62s)
    const die1Schedule = [
      { t: 0.21, e: 1.0 },
      { t: 0.30, e: 0.78 },
      { t: 0.37, e: 0.56 },
      { t: 0.43, e: 0.38 },
      { t: 0.48, e: 0.22 },
      { t: 0.52, e: 0.12 },
    ];
    die1Schedule.forEach(({ t, e }) => playWoodenClick(t + Math.random() * 0.012, e, 0.96));

    if (diceCount === 2) {
      const die2Schedule = [
        { t: 0.245, e: 0.92 },
        { t: 0.34, e: 0.68 },
        { t: 0.415, e: 0.48 },
        { t: 0.47, e: 0.31 },
        { t: 0.515, e: 0.18 },
        { t: 0.56, e: 0.1 },
      ];
      die2Schedule.forEach(({ t, e }) => playWoodenClick(t + Math.random() * 0.014, e, 1.12));
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Realistic metallic coin flip foley:
 * thumb flick "ting" -> airborne spin shimmer -> decelerating table settle clinks.
 */
export function playCoinFlipSound(): boolean {
  triggerHaptic('light');
  if (!isSoundEffectsEnabled()) return false;
  const ctx = getPartyAudioContext();
  if (!ctx) return false;
  try {
    // 1. Crisp thumb-nail flick transient
    playNoiseBurst(ctx, {
      delay: 0,
      duration: 0.018,
      gain: 0.09,
      freq: 4200,
      q: 1.8,
      type: 'highpass',
      attack: 0.001,
      wet: 0.18,
    });
    // 2. Classic singing metallic coin ring rising through the air
    const ringBase = 2480 + Math.random() * 140;
    const partials = [
      { ratio: 1.0, amp: 0.11, dur: 0.58 },
      { ratio: 1.62, amp: 0.055, dur: 0.44 },
      { ratio: 2.38, amp: 0.04, dur: 0.32 },
    ];
    partials.forEach((p) => {
      playFilteredTone(ctx, {
        type: 'sine',
        startFreq: ringBase * p.ratio,
        endFreq: ringBase * p.ratio * 0.992,
        delay: 0.004,
        duration: p.dur,
        gain: p.amp,
        attack: 0.002,
        filterFreq: 10000,
        wet: 0.34,
      });
    });

    // Subtle airborne wobble/flutter during spin
    for (let i = 0; i < 6; i += 1) {
      playFilteredTone(ctx, {
        type: 'sine',
        startFreq: ringBase * (1.02 + (i % 2) * 0.06),
        delay: 0.09 + i * 0.075,
        duration: 0.055,
        gain: 0.022 - i * 0.0025,
        attack: 0.005,
        filterFreq: 8000,
        wet: 0.28,
      });
    }

    // 3. Catch / table landing micro-clinks decelerating naturally
    const landings = [
      { delay: 0.62, gain: 0.11, freq: 2150 },
      { delay: 0.70, gain: 0.068, freq: 2290 },
      { delay: 0.755, gain: 0.036, freq: 2380 },
    ];
    landings.forEach((hit) => {
      playNoiseBurst(ctx, {
        delay: hit.delay,
        duration: 0.016,
        gain: hit.gain * 0.55,
        freq: 3600,
        q: 2.2,
        attack: 0.001,
        wet: 0.16,
      });
      playMetallicPing(ctx, hit.freq, hit.delay, 0.16, hit.gain * 0.52, 0.25);
    });

    return true;
  } catch {
    return false;
  }
}

export interface VibeLoopHandle {
  stop: () => void;
  setVolume: (volume: number) => void;
}

const CHORD_PROGRESSIONS: Record<Exclude<VibeTrackId, 'calm-rain'>, number[][]> = {
  'lofi-sunset': [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [220.0, 261.63, 329.63, 392.0], // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0], // G6
  ],
  'kathmandu-night': [
    [293.66, 440.0, 587.33], // D5 / pentatonic vibe
    [261.63, 392.0, 523.25], // C5
    [220.0, 329.63, 440.0], // A5
    [246.94, 392.0, 493.88], // G/B
  ],
  'neon-drive': [
    [130.81, 261.63, 311.13, 392.0], // Cm
    [116.54, 233.08, 293.66, 349.23], // Bb
    [103.83, 207.65, 261.63, 311.13], // Ab
    [116.54, 233.08, 293.66, 392.0], // Bb6
  ],
};

export function startVibeTrackLoop(trackId: VibeTrackId, initialVolume = 0.45): VibeLoopHandle {
  const noop: VibeLoopHandle = { stop: () => {}, setVolume: () => {} };
  const ctx = getPartyAudioContext();
  if (!ctx) return noop;

  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.001, Math.min(1, initialVolume)) * 0.25, ctx.currentTime);
  master.connect(ctx.destination);

  let stopped = false;
  let timerId: number | null = null;
  let rainSource: AudioBufferSourceNode | null = null;

  if (trackId === 'calm-rain') {
    rainSource = ctx.createBufferSource();
    rainSource.buffer = getSharedNoiseBuffer(ctx);
    rainSource.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(980, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.32, ctx.currentTime);

    rainSource.connect(lowpass);
    lowpass.connect(rainGain);
    rainGain.connect(master);
    rainSource.start();

    const notes = [392, 440, 523.25, 587.33];
    let idx = 0;
    timerId = window.setInterval(() => {
      if (stopped) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[idx % notes.length], ctx.currentTime);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.4);
      osc.connect(g);
      g.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + 2.5);
      idx += 1;
    }, 3200);
  } else {
    const chords = CHORD_PROGRESSIONS[trackId];
    const stepMs = trackId === 'neon-drive' ? 1100 : trackId === 'kathmandu-night' ? 1500 : 1900;
    let step = 0;

    const playChordStep = () => {
      if (stopped) return;
      const chord = chords[step % chords.length];
      const now = ctx.currentTime;
      const dur = stepMs / 1000;

      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = trackId === 'neon-drive' ? 'sawtooth' : trackId === 'kathmandu-night' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(trackId === 'neon-drive' ? 920 : 1400, now);

        const attack = trackId === 'kathmandu-night' ? 0.04 + i * 0.14 : 0.12;
        const peak = trackId === 'neon-drive' ? 0.065 : 0.09;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(peak, now + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.98);

        osc.connect(filter);
        filter.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      });

      if (trackId === 'lofi-sunset' || trackId === 'neon-drive') {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(118, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.16);
        kg.gain.setValueAtTime(0.0001, now);
        kg.gain.exponentialRampToValueAtTime(trackId === 'neon-drive' ? 0.28 : 0.16, now + 0.015);
        kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        kick.connect(kg);
        kg.connect(master);
        kick.start(now);
        kick.stop(now + 0.24);
      }

      step += 1;
    };

    playChordStep();
    timerId = window.setInterval(playChordStep, stepMs);
  }

  return {
    setVolume: (volume: number) => {
      try {
        master.gain.setTargetAtTime(Math.max(0.001, Math.min(1, volume)) * 0.25, ctx.currentTime, 0.05);
      } catch {
        // Ignore
      }
    },
    stop: () => {
      stopped = true;
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (rainSource) {
        try {
          rainSource.stop();
          rainSource.disconnect();
        } catch {
          // Ignore
        }
        rainSource = null;
      }
      try {
        master.disconnect();
      } catch {
        // Ignore
      }
    },
  };
}
