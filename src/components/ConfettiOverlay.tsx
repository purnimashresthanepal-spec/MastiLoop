import React, { useEffect, useRef } from 'react';
import {
  createConfettiParticles,
  stepConfettiParticles,
  type ConfettiBurst,
  type ConfettiParticle,
} from '../utils/confettiLogic';

interface ConfettiOverlayProps {
  burst: ConfettiBurst | null;
  onComplete: (burstId: number) => void;
}

export const ConfettiOverlay: React.FC<ConfettiOverlayProps> = ({ burst, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const activeBurstIdRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!burst) return;
    activeBurstIdRef.current = burst.id;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const timeoutId = window.setTimeout(() => {
        if (activeBurstIdRef.current === burst.id) {
          onCompleteRef.current(burst.id);
        }
      }, 1200);
      return () => {
        window.clearTimeout(timeoutId);
      };
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);

    const newParticles = createConfettiParticles(
      window.innerWidth,
      window.innerHeight,
      window.innerWidth < 640 ? 64 : 92,
    );
    particlesRef.current = [...particlesRef.current, ...newParticles];

    if (rafIdRef.current === null) {
      lastTimeRef.current = performance.now();

      const draw = (now: number) => {
        const dt = (now - lastTimeRef.current) / 1000;
        lastTimeRef.current = now;

        const width = window.innerWidth;
        const height = window.innerHeight;
        ctx.clearRect(0, 0, width, height);

        const next = stepConfettiParticles(particlesRef.current, dt, height);
        particlesRef.current = next;

        for (const p of next) {
          const flipScale = 0.35 + Math.abs(Math.cos(p.tiltPhase)) * 0.65;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.scale(1, flipScale);
          ctx.fillStyle = p.color;

          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.width * 0.52, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'ribbon') {
            ctx.beginPath();
            ctx.roundRect(-p.width / 2, -p.height / 2, p.width, p.height, 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          }

          ctx.restore();
        }

        if (next.length > 0) {
          rafIdRef.current = window.requestAnimationFrame(draw);
        } else {
          rafIdRef.current = null;
          ctx.clearRect(0, 0, width, height);
          if (activeBurstIdRef.current !== null) {
            onCompleteRef.current(activeBurstIdRef.current);
          }
        }
      };

      rafIdRef.current = window.requestAnimationFrame(draw);
    }

    return () => {
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, [burst]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      particlesRef.current = [];
    };
  }, []);

  if (!burst) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="confetti-overlay"
      data-reason={burst.reason}
      data-label={burst.label}
      data-burst-id={burst.id}
      className="pointer-events-none fixed inset-0 z-[110] overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
