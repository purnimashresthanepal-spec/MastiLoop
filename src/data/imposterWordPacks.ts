export const IMPOSTER_WORD_CATEGORIES = [
  'All',
  'Food',
  'Places',
  'Movies & Pop',
  'Everyday',
  'Fun',
] as const;

export type ImposterWordCategory = (typeof IMPOSTER_WORD_CATEGORIES)[number];

export interface ImposterWordEntry {
  word: string;
  category: Exclude<ImposterWordCategory, 'All'>;
  hint: string;
}

export const IMPOSTER_WORD_PACKS: ImposterWordEntry[] = [
  // Food
  { word: 'Momo', category: 'Food', hint: 'Popular snack you eat hot with sauce' },
  { word: 'Pizza', category: 'Food', hint: 'Round comfort food made for sharing' },
  { word: 'Biryani', category: 'Food', hint: 'Spiced rice dish served at celebrations' },
  { word: 'Pani Puri', category: 'Food', hint: 'Crispy street food eaten in one bite' },
  { word: 'Masala Tea', category: 'Food', hint: 'Warm drink loved during gossip' },
  { word: 'Dal Bhat', category: 'Food', hint: 'Everyday home meal that keeps you full' },
  { word: 'Ice Cream', category: 'Food', hint: 'Cold treat that melts quickly' },
  { word: 'Chowmein', category: 'Food', hint: 'Stir-fried noodles from a street stall' },
  { word: 'Burger', category: 'Food', hint: 'Stacked handheld fast food' },
  { word: 'Sushi', category: 'Food', hint: 'Small bite-sized rolls eaten with dip' },
  { word: 'Mango', category: 'Food', hint: 'Sweet summer fruit with a big seed' },
  { word: 'Chocolate', category: 'Food', hint: 'Sweet gift people rarely share' },

  // Places
  { word: 'Pokhara', category: 'Places', hint: 'Scenic lakeside hangout spot' },
  { word: 'Airport', category: 'Places', hint: 'Busy place full of goodbyes and waits' },
  { word: 'Cinema Hall', category: 'Places', hint: 'Dark room where people whisper' },
  { word: 'Hospital', category: 'Places', hint: 'Clean building with bright lights' },
  { word: 'Beach', category: 'Places', hint: 'Sunny place with sand and waves' },
  { word: 'Rooftop Cafe', category: 'Places', hint: 'High-up place for evening photos' },
  { word: 'Library', category: 'Places', hint: 'Quiet room filled with shelves' },
  { word: 'Night Market', category: 'Places', hint: 'Crowded street full of bargaining' },
  { word: 'Gym', category: 'Places', hint: 'Place people visit for sweat and mirrors' },
  { word: 'Wedding Hall', category: 'Places', hint: 'Loud venue with music and buffet' },
  { word: 'Train Station', category: 'Places', hint: 'Place where people run on time' },
  { word: 'Amusement Park', category: 'Places', hint: 'Noisy place that makes you dizzy' },

  // Movies & Pop
  { word: 'Superhero', category: 'Movies & Pop', hint: 'Character who saves everyone dramatically' },
  { word: 'Karaoke', category: 'Movies & Pop', hint: 'Group singing that gets out of tune' },
  { word: 'Horror Movie', category: 'Movies & Pop', hint: 'Entertainment people watch through fingers' },
  { word: 'Viral Reel', category: 'Movies & Pop', hint: 'Short video everyone keeps repeating' },
  { word: 'Concert', category: 'Movies & Pop', hint: 'Loud event full of glowing phone lights' },
  { word: 'Podcast', category: 'Movies & Pop', hint: 'Audio show people listen to while commuting' },
  { word: 'Anime', category: 'Movies & Pop', hint: 'Colorful episodes people binge late at night' },
  { word: 'Stand-up Comedy', category: 'Movies & Pop', hint: 'Stage show where the crowd reacts fast' },
  { word: 'Action Hero', category: 'Movies & Pop', hint: 'Never looks back at explosions' },
  { word: 'Reality Show', category: 'Movies & Pop', hint: 'TV drama with eliminations and votes' },

  // Everyday
  { word: 'Toothbrush', category: 'Everyday', hint: 'Small daily item in the bathroom' },
  { word: 'Umbrella', category: 'Everyday', hint: 'Often forgotten until the weather changes' },
  { word: 'Charger', category: 'Everyday', hint: 'Everyone suddenly panics without this' },
  { word: 'Helmet', category: 'Everyday', hint: 'Safety gear that messes up hair' },
  { word: 'Alarm Clock', category: 'Everyday', hint: 'Most hated sound in the morning' },
  { word: 'Mirror', category: 'Everyday', hint: 'Used before stepping out the door' },
  { word: 'Headphones', category: 'Everyday', hint: 'Lets you ignore people politely' },
  { word: 'Passport', category: 'Everyday', hint: 'Important little book kept super safe' },
  { word: 'Wallet', category: 'Everyday', hint: 'Something checked twice in pockets' },
  { word: 'Sunglasses', category: 'Everyday', hint: 'Worn outside for glare or style' },
  { word: 'Blanket', category: 'Everyday', hint: 'Cozy item hard to leave on cold mornings' },
  { word: 'Backpack', category: 'Everyday', hint: 'Carried everywhere with hidden junk' },

  // Fun
  { word: 'Cricket', category: 'Fun', hint: 'Popular match where groups shout at TV' },
  { word: 'Ludo', category: 'Fun', hint: 'Board game that ruins friendships fast' },
  { word: 'Treasure Hunt', category: 'Fun', hint: 'Game involving clues and rushing around' },
  { word: 'Road Trip', category: 'Fun', hint: 'Long journey fueled by snacks and playlists' },
  { word: 'Selfie', category: 'Fun', hint: 'Quick photo taken several times' },
  { word: 'Camping', category: 'Fun', hint: 'Sleeping outdoors away from Wi-Fi' },
  { word: 'Magic Show', category: 'Fun', hint: 'Performance full of clever tricks' },
  { word: 'Birthday Party', category: 'Fun', hint: 'Surprise gathering with cake and wishes' },
  { word: 'Football', category: 'Fun', hint: 'Worldwide sport with intense fans' },
  { word: 'Roller Coaster', category: 'Fun', hint: 'Fast ride where screaming is normal' },
];

export function getWordsForCategory(category: ImposterWordCategory): ImposterWordEntry[] {
  if (category === 'All') return IMPOSTER_WORD_PACKS;
  const filtered = IMPOSTER_WORD_PACKS.filter((item) => item.category === category);
  return filtered.length > 0 ? filtered : IMPOSTER_WORD_PACKS;
}
