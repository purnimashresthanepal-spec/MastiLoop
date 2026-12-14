export const CONFETTI_COLORS = [
  '#6C4CF1', // Brand Purple
  '#FF6B70', // Play Coral
  '#22C7B8', // Fresh Aqua
  '#FFC857', // Sunshine
  '#2BAE7B', // Success Green
] as const;

export type ConfettiReason = 'daily-challenge' | 'game-win';

export type ConfettiShape = 'ribbon' | 'rect' | 'circle';

export interface ConfettiBurst {
  id: number;
  reason: ConfettiReason;
  label: string;
}

export interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  shape: ConfettiShape;
  rotation: number;
  vr: number;
  tiltPhase: number;
  tiltSpeed: number;
  swayAmplitude: number;
  age: number;
  maxAge: number;
  opacity: number;
}

const SHAPES: ConfettiShape[] = ['ribbon', 'rect', 'circle'];

export function createConfettiParticles(
  viewportWidth: number,
  viewportHeight: number,
  count = 84,
  random: () => number = Math.random,
): ConfettiParticle[] {
  const safeWidth = Math.max(320, viewportWidth);
  const safeHeight = Math.max(480, viewportHeight);
  const particles: ConfettiParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const lane = i % 3;
    let originX: number;
    let originY: number;
    let vx: number;
    let vy: number;

    if (lane === 0) {
      // Left celebratory cannon
      originX = safeWidth * (0.22 + random() * 0.14);
      originY = safeHeight * (0.58 + random() * 0.12);
      vx = 120 + random() * 280;
      vy = -(480 + random() * 340);
    } else if (lane === 1) {
      // Right celebratory cannon
      originX = safeWidth * (0.64 + random() * 0.14);
      originY = safeHeight * (0.58 + random() * 0.12);
      vx = -(120 + random() * 280);
      vy = -(480 + random() * 340);
    } else {
      // Center-top celebratory shower
      originX = safeWidth * (0.18 + random() * 0.64);
      originY = safeHeight * (0.04 + random() * 0.14);
      vx = (random() - 0.5) * 220;
      vy = -(80 + random() * 220);
    }

    const shape = SHAPES[i % SHAPES.length];
    const baseSize = shape === 'ribbon' ? 11 + random() * 7 : 7 + random() * 5;

    particles.push({
      x: originX,
      y: originY,
      vx,
      vy,
      width: shape === 'ribbon' ? baseSize * 0.48 : baseSize,
      height: shape === 'ribbon' ? baseSize * 1.35 : baseSize * (0.65 + random() * 0.35),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      shape,
      rotation: random() * Math.PI * 2,
      vr: (random() - 0.5) * 9,
      tiltPhase: random() * Math.PI * 2,
      tiltSpeed: 5 + random() * 6,
      swayAmplitude: 24 + random() * 36,
      age: 0,
      maxAge: 2.1 + random() * 0.85,
      opacity: 1,
    });
  }

  return particles;
}

export function stepConfettiParticles(
  particles: ConfettiParticle[],
  dtSeconds: number,
  viewportHeight: number,
): ConfettiParticle[] {
  const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
  const gravity = 820;
  const drag = Math.pow(0.28, dt);
  const next: ConfettiParticle[] = [];

  for (const p of particles) {
    const age = p.age + dt;
    if (age >= p.maxAge) continue;

    const vx = p.vx * drag;
    const vy = p.vy * Math.pow(0.62, dt) + gravity * dt;
    const sway = Math.sin(p.tiltPhase + age * p.tiltSpeed) * p.swayAmplitude * dt;
    const x = p.x + vx * dt + sway;
    const y = p.y + vy * dt;

    if (y > viewportHeight + 60) continue;

    const fadeStart = p.maxAge * 0.68;
    const opacity =
      age <= fadeStart ? 1 : Math.max(0, 1 - (age - fadeStart) / (p.maxAge - fadeStart));

    next.push({
      ...p,
      x,
      y,
      vx,
      vy,
      rotation: p.rotation + p.vr * dt,
      tiltPhase: p.tiltPhase + p.tiltSpeed * dt,
      age,
      opacity,
    });
  }

  return next;
}

export function shouldCelebrateDailyPollVote(previousVoteId: string | null): boolean {
  return previousVoteId === null;
}

export function shouldCelebrateDailyReply(alreadyCompletedDailyChallenge: boolean): boolean {
  return !alreadyCompletedDailyChallenge;
}

export function shouldCelebrateQuizCompletion(
  correctCount: number,
  total: number,
  alreadyCompletedDailyChallenge: boolean,
): boolean {
  if (!alreadyCompletedDailyChallenge) return true;
  if (total <= 0) return false;
  return correctCount / total >= 0.6;
}

export function shouldCelebrateTwoTruths(isCorrect: boolean): boolean {
  return isCorrect;
}
