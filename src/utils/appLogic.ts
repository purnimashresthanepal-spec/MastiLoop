import type {
  Community,
  DailyPollOption,
  Person,
  QuizQuestion,
  RegionFilter,
  Room,
  TwoTruthsItem,
  UserProfile,
} from '../types';

export interface OnboardingBasicsInput {
  displayName: string;
  ageConfirmed: boolean;
  country: string;
  language: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateOnboardingBasics(input: OnboardingBasicsInput): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.displayName.trim();

  if (trimmedName.length < 2) {
    errors.displayName = 'Please enter a display name (at least 2 characters).';
  } else if (trimmedName.length > 28) {
    errors.displayName = 'Please keep your display name under 28 characters.';
  }

  if (!input.ageConfirmed) {
    errors.ageConfirmed = 'Please confirm you are 18 or older to join MastiLoop.';
  }

  if (!input.country.trim()) {
    errors.country = 'Choose a broad country or region.';
  }

  if (!input.language.trim()) {
    errors.language = 'Pick your preferred language.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateTwoTruthsSubmission(
  statements: [string, string, string],
  lieIndex: number | null,
): ValidationResult {
  const errors: Record<string, string> = {};

  statements.forEach((stmt, idx) => {
    if (stmt.trim().length < 5) {
      errors[`statement${idx}`] = `Write at least 5 characters for statement ${idx + 1}.`;
    }
  });

  if (lieIndex === null || lieIndex < 0 || lieIndex > 2) {
    errors.lieIndex = 'Pick which statement is the lie.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function filterPeople(
  people: Person[],
  query: string,
  interest: string,
  region: RegionFilter,
  blockedIds: string[],
): Person[] {
  const normalizedQuery = query.trim().toLowerCase();
  const blockedSet = new Set(blockedIds);

  return people.filter((person) => {
    if (blockedSet.has(person.id)) return false;

    if (region !== 'Worldwide' && person.regionGroup !== region) {
      return false;
    }

    if (interest !== 'All' && !person.interests.includes(interest)) {
      return false;
    }

    if (normalizedQuery) {
      const haystack = [
        person.name,
        person.regionLabel,
        person.language,
        person.intro,
        ...person.interests,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });
}

export function filterRooms(rooms: Room[], category: string, language: string): Room[] {
  return rooms.filter((room) => {
    if (category !== 'All' && room.category !== category) return false;
    if (language !== 'All' && room.language !== language) return false;
    return true;
  });
}

export interface QuizScoreResult {
  correctCount: number;
  total: number;
  percentage: number;
  badgeTitle: string;
  summary: string;
}

export function scoreWorldQuiz(
  questions: QuizQuestion[],
  answers: Record<string, number>,
): QuizScoreResult {
  const total = questions.length;
  if (total === 0) {
    return {
      correctCount: 0,
      total: 0,
      percentage: 0,
      badgeTitle: 'Curious Explorer',
      summary: 'Ready to explore a fresh round whenever you like.',
    };
  }

  const correctCount = questions.reduce((acc, q) => {
    return answers[q.id] === q.correctIndex ? acc + 1 : acc;
  }, 0);

  const percentage = Math.round((correctCount / total) * 100);

  if (percentage === 100) {
    return {
      correctCount,
      total,
      percentage,
      badgeTitle: 'World Explorer',
      summary: 'You got every single one! You know your corners of the map.',
    };
  }

  if (percentage >= 60) {
    return {
      correctCount,
      total,
      percentage,
      badgeTitle: 'Culture Spark',
      summary: 'Nice round! Every question is a great icebreaker to share with a friend.',
    };
  }

  return {
    correctCount,
    total,
    percentage,
    badgeTitle: 'Curious Traveler',
    summary: 'Fun facts unlocked! No pressure on scores — you learned something new today.',
  };
}

export function evaluateTwoTruthsGuess(item: TwoTruthsItem, selectedIndex: number) {
  const isCorrect = selectedIndex === item.lieIndex;
  return {
    isCorrect,
    lieIndex: item.lieIndex,
    explanation: item.explanation,
  };
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ML';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatRelativeMinutes(minutesAgo: number): string {
  if (minutesAgo <= 1) return 'Just now';
  if (minutesAgo < 60) return `${minutesAgo}m ago`;
  const hours = Math.floor(minutesAgo / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function getLoopTranslateText(text: string, sourceLanguage: string): string {
  const known: Record<string, string> = {
    'Namaste! Want to play a quick World Quiz round?':
      'Hello! Want to play a quick World Quiz round?',
    'Konnichiwa! Your drawing of the paper plane made me laugh.':
      'Hello! Your drawing of the paper plane made me laugh.',
    '¡Hola! Let’s try the Travel Lovers room later if you are free.':
      'Hello! Let’s try the Travel Lovers room later if you are free.',
    'Merhaba! Thanks for the Two Truths round — I totally guessed wrong.':
      'Hello! Thanks for the Two Truths round — I totally guessed wrong.',
  };
  if (known[text]) return known[text];
  if (sourceLanguage === 'English') return text;
  return `[Translated from ${sourceLanguage}] ${text}`;
}

export function filterCommunities(
  communities: Community[],
  query: string,
  region: RegionFilter,
): Community[] {
  const normalizedQuery = query.trim().toLowerCase();
  return communities.filter((community) => {
    if (region !== 'Worldwide' && community.region !== region) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [community.name, community.category, community.region, community.description]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function computePollResults(
  options: DailyPollOption[],
  selectedOptionId: string | null,
): { id: string; label: string; votes: number; percentage: number }[] {
  const updated = options.map((opt) => ({
    ...opt,
    votes: opt.id === selectedOptionId ? opt.votes + 1 : opt.votes,
  }));
  const total = updated.reduce((sum, item) => sum + item.votes, 0);
  return updated.map((item) => ({
    ...item,
    percentage: total > 0 ? Math.round((item.votes / total) * 100) : 0,
  }));
}

export interface IcebreakerSuggestion {
  id: string;
  category: string;
  prompt: string;
}

const INTEREST_PROMPTS: Record<string, (name: string) => string> = {
  Travel: (name) =>
    `Hey ${name}! What is one town, train ride, or view you would gladly visit twice?`,
  Music: (name) =>
    `Hi ${name}! Which song or album has been on repeat for you this week?`,
  Games: (name) =>
    `Hey ${name}! Want to break the ice with a 3-minute World Quiz or Two Truths round?`,
  Food: (name) =>
    `Hi ${name}! What is your ultimate comfort snack after a long day?`,
  Culture: (name) =>
    `Hey ${name}! What is a small local tradition from home that always makes you smile?`,
  Drawing: (name) =>
    `Hi ${name}! If we played Draw & Guess right now, what would be your funniest sketch word?`,
  Languages: (name) =>
    `Hey ${name}! What is one cheerful greeting or idiom in your language I should learn?`,
  Comedy: (name) =>
    `Hi ${name}! What is the last movie, joke, or tiny moment that made you laugh out loud?`,
  Movies: (name) =>
    `Hey ${name}! What is a feel-good film or series you always recommend to friends?`,
  Quiz: (name) =>
    `Hi ${name}! Ready to see if we can beat today’s World Quiz together?`,
};

export function getIcebreakerSuggestions(
  person: Pick<Person, 'name' | 'regionLabel' | 'language' | 'interests' | 'activityStatus'> | null,
  profile: Pick<UserProfile, 'interests' | 'language'>,
  offset = 0,
  count = 3,
): IcebreakerSuggestion[] {
  const name = person?.name || 'there';
  const candidates: IcebreakerSuggestion[] = [];
  const seenPrompts = new Set<string>();

  const pushCandidate = (id: string, category: string, prompt: string) => {
    if (seenPrompts.has(prompt)) return;
    seenPrompts.add(prompt);
    candidates.push({ id, category, prompt });
  };

  if (person) {
    const userInterests = new Set(profile.interests);
    const shared = person.interests.filter((item) => userInterests.has(item));
    const other = person.interests.filter((item) => !userInterests.has(item));

    shared.forEach((interest) => {
      const builder = INTEREST_PROMPTS[interest];
      if (builder) {
        pushCandidate(`shared-${interest.toLowerCase()}`, `Shared interest · ${interest}`, builder(name));
      }
    });

    if (person.activityStatus) {
      const formattedStatus =
        person.activityStatus.charAt(0).toLowerCase() + person.activityStatus.slice(1);
      pushCandidate(
        'activity-opener',
        'Happening now',
        `Hey ${name}! Saw you’re ${formattedStatus} — how is it going so far?`,
      );
    }

    const primaryLang = person.language.split('·')[0].trim();
    if (primaryLang && primaryLang.toLowerCase() !== profile.language.toLowerCase()) {
      pushCandidate(
        'language-swap',
        `Language · ${primaryLang}`,
        `Hi ${name}! How do you say “Good to meet you” casually in ${primaryLang}?`,
      );
    }

    if (person.regionLabel && person.regionLabel !== 'Prefer not to say') {
      pushCandidate(
        'region-food',
        `Local vibe · ${person.regionLabel}`,
        `Hey ${name}! What is a favorite tea spot or local dish people love in ${person.regionLabel}?`,
      );
    }

    other.forEach((interest) => {
      const builder = INTEREST_PROMPTS[interest];
      if (builder) {
        pushCandidate(`interest-${interest.toLowerCase()}`, `${interest}`, builder(name));
      }
    });
  }

  pushCandidate(
    'universal-two-truths',
    'Playful opener',
    `Hi ${name}! Want to trade Two Truths and a Lie instead of a boring “hello”?`,
  );
  pushCandidate(
    'universal-ritual',
    'Light check-in',
    `Hey ${name}! Tea, coffee, or something sweet — what is fueling your day right now?`,
  );
  pushCandidate(
    'universal-sunday',
    'Easy question',
    `Hi ${name}! If you had an unscheduled afternoon with zero errands, how would you spend it?`,
  );
  pushCandidate(
    'universal-win',
    'Warm hello',
    `Hey ${name}! What is one small thing that made this week better than expected?`,
  );

  if (candidates.length <= count) {
    return candidates;
  }

  const start = ((offset % candidates.length) + candidates.length) % candidates.length;
  const result: IcebreakerSuggestion[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(candidates[(start + i) % candidates.length]);
  }
  return result;
}

