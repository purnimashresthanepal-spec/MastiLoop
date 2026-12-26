import gameWorldQuiz from '../assets/images/game_world_quiz_1797238374774.jpg';
import gameDrawGuess from '../assets/images/game_draw_guess_1797238374289.jpg';
import gameTwoTruths from '../assets/images/game_two_truths_1797238375677.jpg';
import gameWordScramble from '../assets/images/game_word_scramble_1797689956521.jpg';
import gameEmojiDecode from '../assets/images/game_emoji_decode_1797689956674.jpg';
import gameMemoryMatch from '../assets/images/game_memory_match_1797689957888.jpg';
import gameWouldRather from '../assets/images/game_would_rather_1797689957790.jpg';
import gameImposter from '../assets/images/imposter_mystery_card_1798185737318.jpg';

export type GameMascotKey =
  | 'world-quiz'
  | 'draw-guess'
  | 'two-truths'
  | 'word-scramble'
  | 'emoji-decode'
  | 'memory-match'
  | 'would-you-rather'
  | 'imposter';

export const GAME_ART_IMAGES: Record<GameMascotKey, string> = {
  'world-quiz': gameWorldQuiz,
  'draw-guess': gameDrawGuess,
  'two-truths': gameTwoTruths,
  'word-scramble': gameWordScramble,
  'emoji-decode': gameEmojiDecode,
  'memory-match': gameMemoryMatch,
  'would-you-rather': gameWouldRather,
  imposter: gameImposter,
};

export const GAME_FUN_TAGLINES: Record<GameMascotKey, string> = {
  'world-quiz': 'Curious Owl says: fast wits win the crown!',
  'draw-guess': 'Artist Cat is cheering for your masterpiece!',
  'two-truths': 'Theater Fox spotted a sneaky bluff!',
  'word-scramble': 'Letter Bot is juggling bonus clues!',
  'emoji-decode': 'Cool Bunny cracks emoji riddles fast!',
  'memory-match': 'Wizard Panda remembers every card!',
  'would-you-rather': 'Pick a side — debate the wildest choices!',
  imposter: 'Detective Fox is watching every clue closely!',
};

export function inferGameMascotKey(titleOrId: string): GameMascotKey {
  const lower = titleOrId.toLowerCase();
  if (lower.includes('imposter') || lower.includes('group')) return 'imposter';
  if (lower.includes('quiz')) return 'world-quiz';
  if (lower.includes('draw')) return 'draw-guess';
  if (lower.includes('truth')) return 'two-truths';
  if (lower.includes('scramble') || lower.includes('word')) return 'word-scramble';
  if (lower.includes('emoji')) return 'emoji-decode';
  if (lower.includes('memory') || lower.includes('match')) return 'memory-match';
  if (lower.includes('rather') || lower.includes('would')) return 'would-you-rather';
  return 'world-quiz';
}
