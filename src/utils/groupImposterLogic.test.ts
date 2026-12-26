import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImposterRoomId,
  computeRoundPointDeltas,
  generateImposterRoomCode,
  isValidImposterRoomCode,
  normalizeImposterRoomCode,
  sanitizeClueText,
  tallyImposterVotes,
} from './groupImposterLogic.ts';

test('room code generator and id builder produce valid 6-char codes', () => {
  const code = generateImposterRoomCode();
  assert.equal(code.length, 6);
  assert.equal(isValidImposterRoomCode(code), true);
  assert.equal(buildImposterRoomId(` ${code.toLowerCase()} `), `imp_${code}`);
  assert.equal(normalizeImposterRoomCode('ab-12!cd99'), 'AB12CD');
});

test('sanitizeClueText collapses whitespace and enforces max length', () => {
  assert.equal(sanitizeClueText('   hot   steamed  snack  '), 'hot steamed snack');
  assert.equal(sanitizeClueText('a'.repeat(120)).length, 60);
});

test('tallyImposterVotes declares crew victory when majority votes out imposter', () => {
  const result = tallyImposterVotes(
    [
      { targetUid: 'imp' },
      { targetUid: 'imp' },
      { targetUid: 'p2' },
      { targetUid: 'imp' },
    ],
    'imp',
  );
  assert.equal(result.winner, 'crew');
  assert.equal(result.ejectedUid, 'imp');
  assert.equal(result.isTie, false);
  assert.equal(result.totalVotes, 4);
});

test('tallyImposterVotes lets imposter escape on tie or wrong ejection', () => {
  const tie = tallyImposterVotes(
    [
      { targetUid: 'imp' },
      { targetUid: 'p2' },
      { targetUid: 'imp' },
      { targetUid: 'p2' },
    ],
    'imp',
  );
  assert.equal(tie.winner, 'imposter');
  assert.equal(tie.isTie, true);
  assert.equal(tie.ejectedUid, 'none');

  const wrong = tallyImposterVotes(
    [
      { targetUid: 'p2' },
      { targetUid: 'p2' },
      { targetUid: 'imp' },
    ],
    'imp',
  );
  assert.equal(wrong.winner, 'imposter');
  assert.equal(wrong.ejectedUid, 'p2');
});

test('computeRoundPointDeltas awards crew bonus and imposter escape bonus properly', () => {
  const crewWin = computeRoundPointDeltas({
    joinedUids: ['p1', 'p2', 'p3', 'imp'],
    imposterUid: 'imp',
    winner: 'crew',
    votes: [
      { voterUid: 'p1', targetUid: 'imp' },
      { voterUid: 'p2', targetUid: 'imp' },
      { voterUid: 'p3', targetUid: 'p2' },
      { voterUid: 'imp', targetUid: 'p3' },
    ],
  });
  assert.equal(crewWin.p1.scoreDelta, 250);
  assert.equal(crewWin.p3.scoreDelta, 150);
  assert.equal(crewWin.imp.scoreDelta, 0);

  const impWin = computeRoundPointDeltas({
    joinedUids: ['p1', 'p2', 'p3', 'imp'],
    imposterUid: 'imp',
    winner: 'imposter',
    votes: [
      { voterUid: 'p1', targetUid: 'p2' },
      { voterUid: 'p2', targetUid: 'p3' },
      { voterUid: 'p3', targetUid: 'imp' },
      { voterUid: 'imp', targetUid: 'p2' },
    ],
  });
  assert.equal(impWin.imp.scoreDelta, 300);
  assert.equal(impWin.imp.winDelta, 1);
  assert.equal(impWin.p3.scoreDelta, 100);
  assert.equal(impWin.p1.scoreDelta, 0);
});
