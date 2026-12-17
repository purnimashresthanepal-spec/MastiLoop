import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, XCircle, PlusCircle } from 'lucide-react';
import type { TwoTruthsItem, UserProfile } from '../../types';
import { evaluateTwoTruthsGuess, validateTwoTruthsSubmission } from '../../utils/appLogic';
import { COMMUNITY_LIMITS } from '../../utils/communityLogic';
import { Avatar } from '../Avatar';

interface TwoTruthsGameProps {
  items: TwoTruthsItem[];
  profile: UserProfile;
  onBack: () => void;
  onAddCustom: (item: TwoTruthsItem) => void;
  onGuessComplete: (isCorrect: boolean) => void;
}

export const TwoTruthsGame: React.FC<TwoTruthsGameProps> = ({
  items,
  profile,
  onBack,
  onAddCustom,
  onGuessComplete,
}) => {
  const [mode, setMode] = useState<'guess' | 'create'>('guess');
  const [roundIdx, setRoundIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const [stmt0, setStmt0] = useState('');
  const [stmt1, setStmt1] = useState('');
  const [stmt2, setStmt2] = useState('');
  const [lieIndex, setLieIndex] = useState<0 | 1 | 2 | null>(null);
  const [explanation, setExplanation] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const currentItem = items[roundIdx % items.length];
  const evaluation =
    selectedIdx !== null ? evaluateTwoTruthsGuess(currentItem, selectedIdx) : null;

  const handleSelectStatement = (idx: number) => {
    if (selectedIdx !== null) return;
    setSelectedIdx(idx);
    onGuessComplete(idx === currentItem.lieIndex);
  };

  const handleNextRound = () => {
    setRoundIdx((prev) => (prev + 1) % items.length);
    setSelectedIdx(null);
  };

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateTwoTruthsSubmission([stmt0, stmt1, stmt2], lieIndex);
    if (!check.valid || lieIndex === null) {
      setErrors(check.errors);
      return;
    }

    onAddCustom({
      id: `tt-custom-${Date.now()}`,
      authorId: 'self',
      authorName: profile.displayName,
      authorInitials: profile.avatarInitials,
      avatarColor: profile.avatarColor,
      regionLabel: profile.country,
      statements: [stmt0.trim(), stmt1.trim(), stmt2.trim()],
      lieIndex,
      explanation: explanation.trim() || `Nice try! Statement ${lieIndex + 1} was the playful lie.`,
    });

    setStmt0('');
    setStmt1('');
    setStmt2('');
    setLieIndex(null);
    setExplanation('');
    setErrors({});
    setMode('guess');
    setRoundIdx(0);
    setSelectedIdx(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Play
        </button>

        <div className="inline-flex rounded-[14px] bg-[#F3F0FF] p-1">
          <button
            type="button"
            onClick={() => setMode('guess')}
            aria-pressed={mode === 'guess'}
            className={`min-h-[38px] rounded-xl px-4 text-sm font-semibold transition-colors ${
              mode === 'guess' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
            }`}
          >
            Spot the lie
          </button>
          <button
            type="button"
            onClick={() => setMode('create')}
            aria-pressed={mode === 'create'}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors ${
              mode === 'create' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
            }`}
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Share yours
          </button>
        </div>
      </div>

      {mode === 'guess' ? (
        <article className="rounded-[22px] border border-[#E7E3F3] bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Avatar
                initials={currentItem.authorInitials}
                color={currentItem.avatarColor}
                size="md"
                alt={currentItem.authorName}
              />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#201C2B]">
                  {currentItem.authorName}’s three statements
                </h2>
                <p className="text-sm text-[#716D7D]">
                  {currentItem.regionLabel} · Two truths and one playful lie
                </p>
              </div>
            </div>
            <span className="text-sm text-[#716D7D] tabular-nums">
              {(roundIdx % items.length) + 1} / {items.length}
            </span>
          </div>

          <p className="text-[15px] text-[#524E5E]">
            Tap the statement you think is the lie:
          </p>

          <div className="space-y-3">
            {currentItem.statements.map((stmt, idx) => {
              const revealed = selectedIdx !== null;
              const isLie = idx === currentItem.lieIndex;
              const picked = idx === selectedIdx;

              let classes =
                'border-[#E7E3F3] bg-white text-[#201C2B] hover:border-[#6C4CF1]/60 hover:bg-[#FAF9FE]';
              if (revealed) {
                if (isLie) {
                  classes = 'border-[#FF6B70] bg-[#FFF4F4] text-[#9E262B]';
                } else {
                  classes = 'border-[#2BAE7B] bg-[#F1FBF6] text-[#175B40]';
                }
              }

              return (
                <button
                  key={`${currentItem.id}-${idx}`}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleSelectStatement(idx)}
                  className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[16px] border px-4 py-3.5 text-left text-[15px] leading-snug font-medium transition-colors ${classes}`}
                >
                  <span>{stmt}</span>
                  {revealed && isLie && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                      <XCircle className="h-4 w-4 text-[#D93D43]" aria-hidden="true" />
                      The lie
                    </span>
                  )}
                  {revealed && !isLie && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                      <CheckCircle2 className="h-4 w-4 text-[#2BAE7B]" aria-hidden="true" />
                      Truth{picked ? ' (you picked)' : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {evaluation && (
            <div className="rounded-2xl bg-[#F3F0FF] p-4 space-y-2">
              <p className="text-sm font-semibold text-[#201C2B]">
                {evaluation.isCorrect ? 'You spotted it!' : 'Good guess — that one caught a few people!'}
              </p>
              <p className="text-sm leading-relaxed text-[#524E5E]">{evaluation.explanation}</p>
            </div>
          )}

          {evaluation && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNextRound}
                className="min-h-[46px] rounded-[14px] bg-[#6C4CF1] px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
              >
                Next person
              </button>
            </div>
          )}
        </article>
      ) : (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-[22px] border border-[#E7E3F3] bg-white p-6 sm:p-8 space-y-5"
        >
          <div>
            <h2 className="font-display text-xl font-semibold text-[#201C2B]">
              Write your own Two Truths and a Lie
            </h2>
            <p className="mt-1 text-sm text-[#716D7D]">
              Keep it friendly and fun. Mark which one is the lie below.
            </p>
          </div>

          {[
            { value: stmt0, set: setStmt0, idx: 0 as const },
            { value: stmt1, set: setStmt1, idx: 1 as const },
            { value: stmt2, set: setStmt2, idx: 2 as const },
          ].map((field) => (
            <div key={field.idx} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`tt-stmt-${field.idx}`} className="text-sm font-semibold text-[#201C2B]">
                  Statement {field.idx + 1}
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-[#6C4CF1]">
                  <input
                    type="radio"
                    name="tt-lie"
                    checked={lieIndex === field.idx}
                    onChange={() => {
                      setLieIndex(field.idx);
                      setErrors((prev) => ({ ...prev, lieIndex: '' }));
                    }}
                    className="h-4 w-4 accent-[#6C4CF1]"
                  />
                  <span>Mark as lie</span>
                </label>
              </div>
              <input
                id={`tt-stmt-${field.idx}`}
                type="text"
                maxLength={COMMUNITY_LIMITS.TWO_TRUTHS_STMT_MAX}
                value={field.value}
                onChange={(e) => {
                  field.set(e.target.value);
                  setErrors((prev) => ({ ...prev, [`statement${field.idx}`]: '' }));
                }}
                placeholder={`Write statement ${field.idx + 1}…`}
                className="min-h-[46px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
              />
              {errors[`statement${field.idx}`] && (
                <p className="text-sm font-medium text-[#D93D43]" role="alert">
                  {errors[`statement${field.idx}`]}
                </p>
              )}
            </div>
          ))}

          {errors.lieIndex && (
            <p className="text-sm font-medium text-[#D93D43]" role="alert">
              {errors.lieIndex}
            </p>
          )}

          <div>
            <label htmlFor="tt-explanation" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
              Reveal note (optional)
            </label>
            <input
              id="tt-explanation"
              type="text"
              maxLength={COMMUNITY_LIMITS.TWO_TRUTHS_EXPLANATION_MAX}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Explain the funny story behind the lie"
              className="min-h-[46px] w-full rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setMode('guess')}
              className="min-h-[46px] rounded-[14px] border border-[#DDD7EE] px-5 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[46px] rounded-[14px] bg-[#6C4CF1] px-6 py-2 text-sm font-semibold text-white hover:bg-[#5738DB]"
            >
              Post to circle
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
