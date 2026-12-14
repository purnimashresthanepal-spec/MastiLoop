import React, { useState } from 'react';
import { ArrowLeft, Award, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { WORLD_QUIZ_QUESTIONS } from '../../data/seedData';
import { scoreWorldQuiz } from '../../utils/appLogic';
import { playQuizCorrectSound, playTapSound } from '../../utils/soundEffects';

interface WorldQuizGameProps {
  onBack: () => void;
  onComplete: (badgeTitle: string, correctCount: number, total: number) => void;
}

export const WorldQuizGame: React.FC<WorldQuizGameProps> = ({ onBack, onComplete }) => {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);

  const currentQuestion = WORLD_QUIZ_QUESTIONS[index];
  const selectedOption = answers[currentQuestion.id];
  const hasAnswered = selectedOption !== undefined;

  const handleSelect = (optionIdx: number) => {
    if (hasAnswered) return;
    if (optionIdx === currentQuestion.correctIndex) {
      playQuizCorrectSound();
    } else {
      playTapSound();
    }
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));
  };

  const handleNext = () => {
    if (index < WORLD_QUIZ_QUESTIONS.length - 1) {
      setIndex((prev) => prev + 1);
    } else {
      const result = scoreWorldQuiz(WORLD_QUIZ_QUESTIONS, answers);
      setFinished(true);
      onComplete(result.badgeTitle, result.correctCount, result.total);
    }
  };

  const handleRestart = () => {
    setIndex(0);
    setAnswers({});
    setFinished(false);
  };

  if (finished) {
    const result = scoreWorldQuiz(WORLD_QUIZ_QUESTIONS, answers);
    return (
      <div className="mx-auto max-w-2xl rounded-[22px] border border-[#E7E3F3] bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFC857] text-[#201C2B]">
            <Award className="h-8 w-8" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-[#6C4CF1]">Round complete</p>
          <h2 className="font-display text-2xl font-semibold text-[#201C2B] sm:text-[28px]">
            {result.badgeTitle}
          </h2>
          <p className="text-3xl font-display font-semibold text-[#201C2B] tabular-nums">
            {result.correctCount} / {result.total}
          </p>
          <p className="max-w-md text-[15px] text-[#716D7D]">{result.summary}</p>
        </div>

        <div className="rounded-2xl bg-[#F8F7FC] p-4 space-y-2.5">
          <p className="text-sm font-semibold text-[#201C2B]">Today’s fun facts recap</p>
          {WORLD_QUIZ_QUESTIONS.map((q) => (
            <div key={q.id} className="text-sm leading-relaxed text-[#524E5E]">
              <span className="font-semibold text-[#201C2B]">{q.region}:</span> {q.fact}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Play again
          </button>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[48px] rounded-[14px] border border-[#DDD7EE] bg-white px-6 py-2.5 text-[15px] font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
          >
            Back to games
          </button>
        </div>
      </div>
    );
  }

  const isCorrect = hasAnswered && selectedOption === currentQuestion.correctIndex;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Play
        </button>
        <p className="text-sm font-semibold text-[#716D7D] tabular-nums">
          Question {index + 1} of {WORLD_QUIZ_QUESTIONS.length}
        </p>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAE5F7]">
        <div
          className="h-full rounded-full bg-[#22C7B8] transition-all duration-300"
          style={{ width: `${((index + (hasAnswered ? 1 : 0)) / WORLD_QUIZ_QUESTIONS.length) * 100}%` }}
        />
      </div>

      <article className="rounded-[22px] border border-[#E7E3F3] bg-white p-6 sm:p-8 space-y-6">
        <div>
          <p className="text-sm font-semibold text-[#6C4CF1]">
            World Quiz · {currentQuestion.region}
          </p>
          <h2 className="mt-2 font-display text-xl font-semibold leading-snug text-[#201C2B] sm:text-2xl">
            {currentQuestion.prompt}
          </h2>
        </div>

        <div className="space-y-2.5">
          {currentQuestion.options.map((option, optionIdx) => {
            const picked = selectedOption === optionIdx;
            const correctOption = optionIdx === currentQuestion.correctIndex;

            let classes =
              'border-[#E7E3F3] bg-white text-[#201C2B] hover:border-[#6C4CF1]/60 hover:bg-[#FAF9FE]';
            if (hasAnswered) {
              if (correctOption) {
                classes = 'border-[#2BAE7B] bg-[#F1FBF6] text-[#175B40]';
              } else if (picked && !correctOption) {
                classes = 'border-[#FF6B70] bg-[#FFF4F4] text-[#9E262B]';
              } else {
                classes = 'border-[#EFEBF9] bg-[#FAF9FE] text-[#716D7D]';
              }
            }

            return (
              <button
                key={option}
                type="button"
                data-sound="custom"
                disabled={hasAnswered}
                onClick={() => handleSelect(optionIdx)}
                className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[14px] border px-4 py-3 text-left text-[15px] font-medium transition-colors ${classes}`}
              >
                <span>{option}</span>
                {hasAnswered && correctOption && (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2BAE7B]" aria-hidden="true" />
                )}
                {hasAnswered && picked && !correctOption && (
                  <XCircle className="h-5 w-5 shrink-0 text-[#D93D43]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {hasAnswered && (
          <div className="rounded-2xl bg-[#F3F0FF] p-4 space-y-2">
            <p className="text-sm font-semibold text-[#201C2B]">
              {isCorrect ? 'Spot on!' : 'Good try — now you know!'}
            </p>
            <p className="text-sm leading-relaxed text-[#524E5E]">{currentQuestion.fact}</p>
          </div>
        )}

        {hasAnswered && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[46px] rounded-[14px] bg-[#6C4CF1] px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
            >
              {index < WORLD_QUIZ_QUESTIONS.length - 1 ? 'Next question' : 'See results'}
            </button>
          </div>
        )}
      </article>
    </div>
  );
};
