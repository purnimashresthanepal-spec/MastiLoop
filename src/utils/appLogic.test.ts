import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePollResults,
  createStarterStreak,
  evaluateTwoTruthsGuess,
  filterCommunities,
  filterPeople,
  filterRooms,
  formatRelativeMinutes,
  getIcebreakerSuggestions,
  getInitials,
  getLocalDateKey,
  getOffsetDateKey,
  getStreakSnapshot,
  recordDailyStreakActivity,
  scoreWorldQuiz,
  validateOnboardingBasics,
  validateTwoTruthsSubmission,
} from './appLogic';
import type { Community, DailyPollOption, Person, QuizQuestion, Room, TwoTruthsItem } from '../types';

test('validateOnboardingBasics checks name length and 18+ age gate', () => {
  const missingAge = validateOnboardingBasics({
    displayName: 'Alex',
    ageConfirmed: false,
    country: 'Nepal',
    language: 'English',
  });
  assert.equal(missingAge.valid, false);
  assert.ok(missingAge.errors.ageConfirmed);

  const shortName = validateOnboardingBasics({
    displayName: 'A',
    ageConfirmed: true,
    country: 'Nepal',
    language: 'English',
  });
  assert.equal(shortName.valid, false);
  assert.ok(shortName.errors.displayName);

  const valid = validateOnboardingBasics({
    displayName: 'Alex',
    ageConfirmed: true,
    country: 'Nepal',
    language: 'English',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('filterPeople excludes blocked users and filters by region, interest, and query', () => {
  const sample: Person[] = [
    {
      id: 'p1',
      name: 'Maya',
      initials: 'MA',
      avatarColor: '#6C4CF1',
      regionLabel: 'Nepal',
      regionGroup: 'Nepal',
      language: 'English / Nepali',
      interests: ['Travel', 'Quiz'],
      intro: 'Love tea and trivia.',
      isFriend: true,
      favoriteGame: 'world-quiz',
    },
    {
      id: 'p2',
      name: 'Kenji',
      initials: 'KE',
      avatarColor: '#22C7B8',
      regionLabel: 'Japan',
      regionGroup: 'Worldwide',
      language: 'Japanese / English',
      interests: ['Music', 'Drawing'],
      intro: 'Sketching daily.',
      isFriend: false,
      favoriteGame: 'draw-guess',
    },
  ];

  assert.equal(filterPeople(sample, '', 'All', 'Worldwide', ['p2']).length, 1);
  assert.equal(filterPeople(sample, '', 'All', 'Nepal', []).length, 1);
  assert.equal(filterPeople(sample, '', 'Drawing', 'Worldwide', []).length, 1);
  assert.equal(filterPeople(sample, 'trivia', 'All', 'Worldwide', []).length, 1);
  assert.equal(filterPeople(sample, 'nonexistent', 'All', 'Worldwide', []).length, 0);
});

test('filterRooms matches category and language filters', () => {
  const rooms: Room[] = [
    {
      id: 'r1',
      title: 'Travel Lovers',
      topic: 'Trips',
      category: 'Culture',
      language: 'English',
      hostName: 'Sofia',
      hostInitials: 'SO',
      hostColor: '#FF6B70',
      participantsCount: 8,
      rules: ['Be kind'],
      description: 'Talk travel.',
      messages: [],
    },
    {
      id: 'r2',
      title: 'Japanese Swap',
      topic: 'Language',
      category: 'Language Exchange',
      language: 'Japanese',
      hostName: 'Kenji',
      hostInitials: 'KE',
      hostColor: '#22C7B8',
      participantsCount: 6,
      rules: ['Be kind'],
      description: 'Practice greetings.',
      messages: [],
    },
  ];

  assert.equal(filterRooms(rooms, 'All', 'All').length, 2);
  assert.equal(filterRooms(rooms, 'Culture', 'All').length, 1);
  assert.equal(filterRooms(rooms, 'All', 'Japanese').length, 1);
  assert.equal(filterRooms(rooms, 'Games', 'English').length, 0);
});

test('scoreWorldQuiz computes accuracy and assigns friendly badge', () => {
  const questions: QuizQuestion[] = [
    { id: 'q1', region: 'Nepal', prompt: 'P1', options: ['A', 'B'], correctIndex: 0, fact: 'F1' },
    { id: 'q2', region: 'Japan', prompt: 'P2', options: ['A', 'B'], correctIndex: 1, fact: 'F2' },
    { id: 'q3', region: 'Spain', prompt: 'P3', options: ['A', 'B'], correctIndex: 0, fact: 'F3' },
  ];

  const perfect = scoreWorldQuiz(questions, { q1: 0, q2: 1, q3: 0 });
  assert.equal(perfect.correctCount, 3);
  assert.equal(perfect.percentage, 100);
  assert.equal(perfect.badgeTitle, 'World Explorer');

  const mid = scoreWorldQuiz(questions, { q1: 0, q2: 1, q3: 1 });
  assert.equal(mid.correctCount, 2);
  assert.equal(mid.badgeTitle, 'Culture Spark');

  const starter = scoreWorldQuiz(questions, { q1: 1, q2: 0, q3: 1 });
  assert.equal(starter.correctCount, 0);
  assert.equal(starter.badgeTitle, 'Curious Traveler');
});

test('evaluateTwoTruthsGuess and validateTwoTruthsSubmission work correctly', () => {
  const item: TwoTruthsItem = {
    id: 't1',
    authorId: 'p1',
    authorName: 'Maya',
    authorInitials: 'MA',
    avatarColor: '#6C4CF1',
    regionLabel: 'Nepal',
    statements: ['A true fact.', 'A playful lie.', 'Another true fact.'],
    lieIndex: 1,
    explanation: 'She has never flown a glider.',
  };

  assert.equal(evaluateTwoTruthsGuess(item, 1).isCorrect, true);
  assert.equal(evaluateTwoTruthsGuess(item, 0).isCorrect, false);

  assert.equal(
    validateTwoTruthsSubmission(['First true', 'Second lie', 'Third true'], 1).valid,
    true,
  );
  assert.equal(
    validateTwoTruthsSubmission(['Hi', 'Second lie', 'Third true'], null).valid,
    false,
  );
});

test('helpers format initials and relative timestamps cleanly', () => {
  assert.equal(getInitials('Maya Shrestha'), 'MS');
  assert.equal(getInitials('Alex'), 'AL');
  assert.equal(formatRelativeMinutes(0), 'Just now');
  assert.equal(formatRelativeMinutes(14), '14m ago');
  assert.equal(formatRelativeMinutes(180), '3h ago');
  assert.equal(formatRelativeMinutes(2880), '2d ago');
});

test('filterCommunities filters by region and search query', () => {
  const communities: Community[] = [
    {
      id: 'c1',
      name: 'Nepal Circle',
      region: 'Nepal',
      category: 'Country Community',
      memberCount: 200,
      description: 'Tea and mountain walks.',
      accentColor: '#6C4CF1',
    },
    {
      id: 'c2',
      name: 'Slow Travel',
      region: 'Worldwide',
      category: 'Culture',
      memberCount: 400,
      description: 'Train journeys.',
      accentColor: '#FF6B70',
    },
  ];

  assert.equal(filterCommunities(communities, '', 'Worldwide').length, 2);
  assert.equal(filterCommunities(communities, '', 'Nepal').length, 1);
  assert.equal(filterCommunities(communities, 'train', 'Worldwide').length, 1);
});

test('computePollResults adds user vote and calculates percentages', () => {
  const options: DailyPollOption[] = [
    { id: 'a', label: 'Tea', votes: 3 },
    { id: 'b', label: 'Walk', votes: 6 },
  ];
  const results = computePollResults(options, 'a');
  assert.equal(results[0].votes, 4);
  assert.equal(results[0].percentage, 40);
  assert.equal(results[1].percentage, 60);
});

test('getIcebreakerSuggestions prioritizes shared interests, supports shuffle offset, and falls back cleanly', () => {
  const person: Person = {
    id: 'p-sofia',
    name: 'Sofia',
    initials: 'SR',
    avatarColor: '#FF6B70',
    regionLabel: 'Spain',
    regionGroup: 'Worldwide',
    language: 'Spanish · English',
    interests: ['Travel', 'Languages', 'Music'],
    intro: 'Hosting calm evening language swaps.',
    activityStatus: 'Hosting Travel Lovers',
    isFriend: true,
    favoriteGame: 'two-truths',
  };

  const firstSet = getIcebreakerSuggestions(
    person,
    { interests: ['Games', 'Travel', 'Music'], language: 'English' },
    0,
    3,
  );
  assert.equal(firstSet.length, 3);
  assert.equal(firstSet[0].category, 'Shared interest · Travel');
  assert.ok(firstSet[0].prompt.includes('Sofia'));

  const rotatedSet = getIcebreakerSuggestions(
    person,
    { interests: ['Games', 'Travel', 'Music'], language: 'English' },
    3,
    3,
  );
  assert.equal(rotatedSet.length, 3);
  assert.notEqual(rotatedSet[0].id, firstSet[0].id);

  const fallbackSet = getIcebreakerSuggestions(
    null,
    { interests: ['Games'], language: 'English' },
    0,
    3,
  );
  assert.equal(fallbackSet.length, 3);
  assert.ok(fallbackSet[0].prompt.includes('there'));
});

test('daily streak helpers advance once per day, preserve best streak, and reset after missed days', () => {
  const fixedNow = new Date(2026, 11, 14, 10, 0, 0);
  const todayKey = getLocalDateKey(fixedNow);
  const yesterdayKey = getOffsetDateKey(-1, fixedNow);
  const threeDaysAgoKey = getOffsetDateKey(-3, fixedNow);

  const starter = createStarterStreak(fixedNow);
  assert.equal(starter.current, 3);
  assert.equal(starter.best, 5);
  assert.equal(starter.lastActiveDate, yesterdayKey);

  const beforeToday = getStreakSnapshot(starter, todayKey);
  assert.equal(beforeToday.displayCount, 3);
  assert.equal(beforeToday.activeToday, false);
  assert.equal(beforeToday.canContinueToday, true);

  const firstActivity = recordDailyStreakActivity(starter, todayKey);
  assert.equal(firstActivity.incremented, true);
  assert.equal(firstActivity.streak.current, 4);
  assert.equal(firstActivity.streak.best, 5);
  assert.equal(firstActivity.streak.lastActiveDate, todayKey);

  const afterToday = getStreakSnapshot(firstActivity.streak, todayKey);
  assert.equal(afterToday.displayCount, 4);
  assert.equal(afterToday.activeToday, true);

  const secondSameDay = recordDailyStreakActivity(firstActivity.streak, todayKey);
  assert.equal(secondSameDay.incremented, false);
  assert.equal(secondSameDay.streak.current, 4);

  const lapsedSnapshot = getStreakSnapshot(
    { current: 4, best: 5, lastActiveDate: threeDaysAgoKey },
    todayKey,
  );
  assert.equal(lapsedSnapshot.displayCount, 0);
  assert.equal(lapsedSnapshot.bestCount, 5);
  assert.equal(lapsedSnapshot.activeToday, false);

  const restartAfterGap = recordDailyStreakActivity(
    { current: 4, best: 5, lastActiveDate: threeDaysAgoKey },
    todayKey,
  );
  assert.equal(restartAfterGap.incremented, true);
  assert.equal(restartAfterGap.streak.current, 1);
  assert.equal(restartAfterGap.streak.best, 5);
});


