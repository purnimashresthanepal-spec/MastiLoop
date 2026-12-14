import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eraser, RefreshCw, Send, CheckCircle2 } from 'lucide-react';
import { DRAW_PROMPTS } from '../../data/seedData';

interface DrawGuessGameProps {
  onBack: () => void;
  onShareSuccess: (word: string) => void;
  onGuessMatch?: (word: string) => void;
}

const BRUSH_COLORS = [
  { name: 'Deep Ink', value: '#201C2B' },
  { name: 'Brand Purple', value: '#6C4CF1' },
  { name: 'Fresh Aqua', value: '#22C7B8' },
  { name: 'Play Coral', value: '#FF6B70' },
  { name: 'Sunshine', value: '#FFC857' },
];

export const DrawGuessGame: React.FC<DrawGuessGameProps> = ({
  onBack,
  onShareSuccess,
  onGuessMatch,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [promptIndex, setPromptIndex] = useState(0);
  const [brushColor, setBrushColor] = useState('#6C4CF1');
  const [brushSize, setBrushSize] = useState(6);
  const [strokeCount, setStrokeCount] = useState(0);
  const [guesses, setGuesses] = useState<{ author: string; text: string; matched?: boolean }[]>([]);
  const [customGuess, setCustomGuess] = useState('');
  const [roundShared, setRoundShared] = useState(false);

  const currentPrompt = DRAW_PROMPTS[promptIndex];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, [promptIndex]);

  const getCoords = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const pt = getCoords(event);
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = brushColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
      setStrokeCount((c) => c + 1);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const last = lastPointRef.current;
    if (!canvas || !last) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getCoords(event);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setStrokeCount(0);
    setGuesses([]);
    setRoundShared(false);
  };

  const nextPrompt = () => {
    setPromptIndex((prev) => (prev + 1) % DRAW_PROMPTS.length);
    setStrokeCount(0);
    setGuesses([]);
    setRoundShared(false);
  };

  const handleShareDrawing = () => {
    setRoundShared(true);
    setGuesses([
      { author: 'Kenji', text: `Wait… is that a ${currentPrompt.word.toLowerCase()}?`, matched: true },
      { author: 'Maya', text: 'Love that sketch!' },
    ]);
    onShareSuccess(currentPrompt.word);
  };

  const handleGuessSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = customGuess.trim();
    if (!cleaned) return;
    const matched = cleaned.toLowerCase().includes(currentPrompt.word.toLowerCase());
    setGuesses((prev) => [...prev, { author: 'You', text: cleaned, matched }]);
    setCustomGuess('');
    if (matched) {
      onGuessMatch?.(currentPrompt.word);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Play
        </button>
        <p className="text-sm text-[#716D7D]">
          Draw & Guess · Text-first · No microphone needed
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-3 rounded-[22px] border border-[#E7E3F3] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-[#716D7D]">Your prompt to sketch</p>
              <h2 className="font-display text-xl font-semibold text-[#201C2B]">
                {currentPrompt.word}
              </h2>
              <p className="text-sm text-[#716D7D]">{currentPrompt.hint}</p>
            </div>
            <button
              type="button"
              onClick={nextPrompt}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] px-3.5 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              New word
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E7E3F3] bg-white">
            <canvas
              ref={canvasRef}
              width={640}
              height={360}
              data-testid="draw-canvas"
              aria-label={`Drawing canvas for prompt ${currentPrompt.word}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="aspect-[16/9] w-full touch-none cursor-crosshair bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Brush color">
              {BRUSH_COLORS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  onClick={() => setBrushColor(color.value)}
                  aria-label={`Brush color ${color.name}`}
                  aria-pressed={brushColor === color.value}
                  className={`h-9 w-9 rounded-xl transition-transform ${
                    brushColor === color.value
                      ? 'ring-2 ring-[#201C2B] ring-offset-2 scale-105'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.value }}
                />
              ))}
              <label className="ml-2 inline-flex items-center gap-2 text-sm text-[#716D7D]">
                <span>Size</span>
                <input
                  type="range"
                  min={3}
                  max={18}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  aria-label="Brush size"
                  className="w-20 accent-[#6C4CF1]"
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] px-3.5 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
              >
                <Eraser className="h-4 w-4" aria-hidden="true" />
                Clear
              </button>
              <button
                type="button"
                disabled={strokeCount === 0}
                onClick={handleShareDrawing}
                className="min-h-[42px] rounded-xl bg-[#6C4CF1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-50"
              >
                Share to circle
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col rounded-[22px] border border-[#E7E3F3] bg-white p-5">
          <h3 className="font-display text-lg font-semibold text-[#201C2B]">
            Guessing board
          </h3>
          <p className="mt-1 text-sm text-[#716D7D]">
            {roundShared
              ? 'Your sketch is live with Kenji and Maya!'
              : 'Draw a few strokes and share to see friendly guesses.'}
          </p>

          <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto min-h-[160px]">
            {guesses.length === 0 ? (
              <div className="rounded-xl bg-[#F8F7FC] p-4 text-sm text-[#716D7D]">
                Guesses will appear here once you share your sketch or drop a hint.
              </div>
            ) : (
              guesses.map((g, i) => (
                <div
                  key={`${g.author}-${i}`}
                  className={`rounded-xl px-3.5 py-2.5 text-sm ${
                    g.matched
                      ? 'bg-[#F1FBF6] border border-[#2BAE7B]/40 text-[#175B40]'
                      : 'bg-[#F8F7FC] text-[#201C2B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{g.author}</span>
                    {g.matched && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2BAE7B]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Match!
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5">{g.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleGuessSubmit} className="mt-4 flex items-center gap-2">
            <label htmlFor="draw-guess-input" className="sr-only">
              Write a hint or test guess
            </label>
            <input
              id="draw-guess-input"
              type="text"
              value={customGuess}
              onChange={(e) => setCustomGuess(e.target.value)}
              placeholder="Write a hint or guess…"
              className="min-h-[44px] flex-1 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send hint or guess"
              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] text-white hover:bg-[#5738DB]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
