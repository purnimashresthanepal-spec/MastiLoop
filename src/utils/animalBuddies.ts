export interface CuteAnimalBuddy {
  id: string;
  label: string;
  emoji: string;
  bgClass: string;
}

export const CUTE_ANIMAL_BUDDIES: readonly CuteAnimalBuddy[] = [
  { id: 'cat', label: 'Cute Cat', emoji: '🐱', bgClass: 'bg-[#FFF3E0]' },
  { id: 'dog', label: 'Cute Dog', emoji: '🐶', bgClass: 'bg-[#FDEFD8]' },
  { id: 'penguin', label: 'Cute Penguin', emoji: '🐧', bgClass: 'bg-[#E3F2FD]' },
  { id: 'rabbit', label: 'Cute Rabbit', emoji: '🐰', bgClass: 'bg-[#FCE4EC]' },
  { id: 'fish', label: 'Cute Fish', emoji: '🐠', bgClass: 'bg-[#E0F7FA]' },
  { id: 'lion', label: 'Cute Lion', emoji: '🦁', bgClass: 'bg-[#FFF8E1]' },
  { id: 'tiger', label: 'Cute Tiger', emoji: '🐯', bgClass: 'bg-[#FFEBD6]' },
  { id: 'panda', label: 'Cute Panda', emoji: '🐼', bgClass: 'bg-[#ECEFF1]' },
  { id: 'fox', label: 'Cute Fox', emoji: '🦊', bgClass: 'bg-[#FFEBEE]' },
  { id: 'koala', label: 'Cute Koala', emoji: '🐨', bgClass: 'bg-[#EDE7F6]' },
  { id: 'bear', label: 'Cute Bear', emoji: '🐻', bgClass: 'bg-[#EFEBE9]' },
  { id: 'frog', label: 'Cute Frog', emoji: '🐸', bgClass: 'bg-[#E8F5E9]' },
];

/**
 * Deterministically assigns a cute animal buddy for a user/profile seed
 * so different users consistently get distinct animals (cat, dog, penguin,
 * rabbit, fish, lion, tiger, etc.).
 */
export function pickCuteAnimalBuddy(seed: string | null | undefined): CuteAnimalBuddy {
  const input = (seed || 'mastiloop').trim().toLowerCase() || 'mastiloop';
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % CUTE_ANIMAL_BUDDIES.length;
  return CUTE_ANIMAL_BUDDIES[idx];
}
