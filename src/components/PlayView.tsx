import React, { useState } from 'react';
import { Gamepad2, Users } from 'lucide-react';
import { GAME_CATALOG } from '../data/seedData';
import type { GameId, TwoTruthsItem, UserProfile } from '../types';
import { WorldQuizGame } from './games/WorldQuizGame';
import { DrawGuessGame } from './games/DrawGuessGame';
import { TwoTruthsGame } from './games/TwoTruthsGame';

interface PlayViewProps {
  activeGame: GameId | null;
  profile: UserProfile;
  twoTruthsItems: TwoTruthsItem[];
  onSelectGame: (gameId: GameId | null) => void;
  onQuizComplete: (badgeTitle: string, correctCount: number, total: number) => void;
  onDrawShared: (word: string) => void;
  onDrawGuessMatch?: (word: string) => void;
  onAddTwoTruths: (item: TwoTruthsItem) => void;
  onTwoTruthsGuess: (isCorrect: boolean) => void;
  onFindPlayers: () => void;
}

const CATEGORIES = ['All', 'Quiz', 'Word & Drawing', 'Party Games'] as const;

export const PlayView: React.FC<PlayViewProps> = ({
  activeGame,
  profile,
  twoTruthsItems,
  onSelectGame,
  onQuizComplete,
  onDrawShared,
  onDrawGuessMatch,
  onAddTwoTruths,
  onTwoTruthsGuess,
  onFindPlayers,
}) => {
  const [category, setCategory] = useState<string>('All');

  if (activeGame === 'world-quiz') {
    return (
      <WorldQuizGame
        onBack={() => onSelectGame(null)}
        onComplete={onQuizComplete}
      />
    );
  }

  if (activeGame === 'draw-guess') {
    return (
      <DrawGuessGame
        onBack={() => onSelectGame(null)}
        onShareSuccess={onDrawShared}
        onGuessMatch={onDrawGuessMatch}
      />
    );
  }

  if (activeGame === 'two-truths') {
    return (
      <TwoTruthsGame
        items={twoTruthsItems}
        profile={profile}
        onBack={() => onSelectGame(null)}
        onAddCustom={onAddTwoTruths}
        onGuessComplete={onTwoTruthsGuess}
      />
    );
  }

  const visibleGames =
    category === 'All'
      ? GAME_CATALOG
      : GAME_CATALOG.filter((g) => g.category === category);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            Social icebreakers
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            Light, 3-minute group activities to spark easy conversations — voice is always optional.
          </p>
        </div>
        <button
          type="button"
          onClick={onFindPlayers}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap shrink-0"
        >
          <Users className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
          Meet people
        </button>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Game categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            aria-pressed={category === cat}
            className={`min-h-[40px] rounded-xl border px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visibleGames.map((game) => (
          <article
            key={game.id}
            className="flex flex-col overflow-hidden rounded-[20px] border border-[#E7E3F3] bg-white"
          >
            <img
              src={game.imageUrl}
              alt={game.title}
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full object-cover bg-[#F3F0FF]"
            />
            <div className="flex flex-1 flex-col p-5">
              <p className="text-sm text-[#716D7D] tabular-nums">
                {game.category} · {game.duration} · {game.players}
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-[#201C2B]">
                {game.title}
              </h2>
              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#716D7D]">
                {game.description}
              </p>
              <p className="mt-3 text-sm font-medium text-[#2BAE7B]">{game.voiceNote}</p>
              <div className="mt-4 pt-4 border-t border-[#F1EEF8]">
                <button
                  type="button"
                  onClick={() => onSelectGame(game.id)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#6C4CF1] px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
                >
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                  Play now
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
