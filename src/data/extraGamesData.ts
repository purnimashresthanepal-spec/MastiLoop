export interface WordScrambleRound {
  id: string;
  word: string;
  category: string;
  hint: string;
  funNote: string;
}

export interface EmojiDecodeRound {
  id: string;
  emojis: string;
  category: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  note: string;
}

export interface MemoryPairDef {
  id: string;
  emoji: string;
  label: string;
}

export interface WouldYouRatherPrompt {
  id: string;
  category: string;
  optionA: string;
  emojiA: string;
  percentA: number;
  optionB: string;
  emojiB: string;
  authorName?: string;
}

export const WORD_SCRAMBLE_ROUNDS: WordScrambleRound[] = [
  {
    id: 'ws-1',
    word: 'EVEREST',
    category: 'Nepal & Peaks',
    hint: 'The tallest mountain peak on Earth, called Sagarmatha in Nepali.',
    funNote: 'Mount Everest rises 8,848.86 meters along the Nepal–Tibet border.',
  },
  {
    id: 'ws-2',
    word: 'MOMO',
    category: 'Food',
    hint: 'Beloved steamed or fried dumplings dipped in spicy tomato achar.',
    funNote: 'No hangout in Kathmandu or Pokhara is complete without a plate of momos!',
  },
  {
    id: 'ws-3',
    word: 'GUITAR',
    category: 'Music',
    hint: 'Six-stringed instrument heard at almost every campfire sing-along.',
    funNote: 'Modern acoustic guitars trace their roots back to 19th-century Spain.',
  },
  {
    id: 'ws-4',
    word: 'SUNRISE',
    category: 'Nature',
    hint: 'Early golden glow worth waking up at 5 a.m. in Nagarkot or Sarangkot.',
    funNote: 'High-altitude viewpoints catch the first rays hitting snow-capped peaks.',
  },
  {
    id: 'ws-5',
    word: 'LANTERN',
    category: 'Festivals',
    hint: 'Warm glowing paper light hung during evening celebrations.',
    funNote: 'Glowing lights symbolize hope, warmth, and welcoming friends home.',
  },
  {
    id: 'ws-6',
    word: 'COMPASS',
    category: 'Travel',
    hint: 'Pocket tool that always points travelers toward north.',
    funNote: 'Before GPS, explorers crossed oceans using simple magnetic needles.',
  },
  {
    id: 'ws-7',
    word: 'MATCHA',
    category: 'Drinks',
    hint: 'Bright green powdered tea whisked in Japan.',
    funNote: 'Shade-grown green tea leaves give matcha its smooth flavor and color.',
  },
  {
    id: 'ws-8',
    word: 'RAINBOW',
    category: 'Sky',
    hint: 'Colorful arc that appears right after sun meets rain.',
    funNote: 'Sunlight bends and splits inside tiny water droplets to paint seven bands.',
  },
];

export const EMOJI_DECODE_ROUNDS: EmojiDecodeRound[] = [
  {
    id: 'ed-1',
    emojis: '🏔️☕🌅',
    category: 'Vibe',
    options: ['Sunrise trek & chai', 'Midnight bowling', 'Desert camping', 'Ice fishing'],
    correctIndex: 0,
    note: 'Early mountain air plus a steaming cup of spiced tea is unbeatable.',
  },
  {
    id: 'ed-2',
    emojis: '🦁👑🌍',
    category: 'Movie',
    options: ['Jungle Book', 'The Lion King', 'Madagascar', 'Finding Nemo'],
    correctIndex: 1,
    note: 'Classic animated tale with unforgettable savanna songs.',
  },
  {
    id: 'ed-3',
    emojis: '🥟🌶️😋',
    category: 'Food',
    options: ['Sushi roll', 'Cheese pizza', 'Spicy momos', 'Waffle cone'],
    correctIndex: 2,
    note: 'Steamed dumplings + fiery achar = instant mood boost.',
  },
  {
    id: 'ed-4',
    emojis: '🌧️🎧🪟',
    category: 'Mood',
    options: ['Rainy lo-fi chill', 'Gym sprint', 'Soccer final', 'Summer beach party'],
    correctIndex: 0,
    note: 'Nothing beats rainy-day playlists and a warm drink.',
  },
  {
    id: 'ed-5',
    emojis: '🚀🌙✨',
    category: 'Adventure',
    options: ['Submarine dive', 'Trip to the Moon', 'Cave painting', 'Train commute'],
    correctIndex: 1,
    note: 'One giant leap for curious daydreamers everywhere.',
  },
  {
    id: 'ed-6',
    emojis: '🍝🇮🇹❤️',
    category: 'Food',
    options: ['Thai curry', 'Italian pasta', 'French crepe', 'Taco night'],
    correctIndex: 1,
    note: 'Comfort food that brings whole tables together.',
  },
  {
    id: 'ed-7',
    emojis: '🎒🗺️✈️',
    category: 'Travel',
    options: ['Grocery run', 'Packing for a trip', 'Cleaning the attic', 'Exam week'],
    correctIndex: 1,
    note: 'Best feeling: passport tucked safely inside the backpack.',
  },
  {
    id: 'ed-8',
    emojis: '🎸🔥🏕️',
    category: 'Hangout',
    options: ['Office meeting', 'Campfire jam night', 'Library study', 'Dentist visit'],
    correctIndex: 1,
    note: 'A few chords around a fire turn strangers into fast friends.',
  },
];

export const MEMORY_MATCH_PAIRS: MemoryPairDef[] = [
  { id: 'momo', emoji: '🥟', label: 'Momo' },
  { id: 'mountain', emoji: '🏔️', label: 'Peak' },
  { id: 'tea', emoji: '☕', label: 'Chai' },
  { id: 'music', emoji: '🎧', label: 'Beats' },
  { id: 'spark', emoji: '✨', label: 'Spark' },
  { id: 'plane', emoji: '✈️', label: 'Trip' },
];

export const INITIAL_WOULD_YOU_RATHER: WouldYouRatherPrompt[] = [
  {
    id: 'wyr-1',
    category: 'Travel',
    optionA: 'Watch sunrise from a snowy Himalayan peak',
    emojiA: '🏔️',
    percentA: 64,
    optionB: 'Watch sunset on a quiet tropical island',
    emojiB: '🏝️',
  },
  {
    id: 'wyr-2',
    category: 'Food',
    optionA: 'Eat spicy momos every Friday forever',
    emojiA: '🥟',
    percentA: 72,
    optionB: 'Eat fresh wood-fired pizza every Friday forever',
    emojiB: '🍕',
  },
  {
    id: 'wyr-3',
    category: 'Fun',
    optionA: 'Speak every language on Earth fluently',
    emojiA: '🌍',
    percentA: 78,
    optionB: 'Play every musical instrument by ear',
    emojiB: '🎸',
  },
  {
    id: 'wyr-4',
    category: 'Powers',
    optionA: 'Teleport anywhere with zero waiting',
    emojiA: '⚡',
    percentA: 69,
    optionB: 'Pause time whenever you need a nap',
    emojiB: '⏰',
  },
  {
    id: 'wyr-5',
    category: 'Hangout',
    optionA: 'Host a cozy rainy-day movie marathon',
    emojiA: '🍿',
    percentA: 53,
    optionB: 'Lead a late-night rooftop karaoke session',
    emojiB: '🎤',
  },
  {
    id: 'wyr-6',
    category: 'Adventure',
    optionA: 'Take a scenic cross-country train journey',
    emojiA: '🚂',
    percentA: 61,
    optionB: 'Road-trip with your best friends and no GPS',
    emojiB: '🚗',
  },
];

export function scrambleWord(word: string, seedOffset = 0): string {
  const letters = word.toUpperCase().split('');
  if (letters.length <= 2) return letters.reverse().join('');
  const result = [...letters];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = (i * 7 + seedOffset * 3 + 5) % (i + 1);
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  const joined = result.join('');
  if (joined === word.toUpperCase()) {
    return `${joined.slice(1)}${joined[0]}`;
  }
  return joined;
}
