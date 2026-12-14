import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canStartDirectCall,
  formatCallDuration,
  mapMediaErrorMessage,
  removeCallParticipant,
  updateParticipantMedia,
  upsertCallParticipant,
  type CallParticipant,
} from './callLogic';

test('canStartDirectCall enforces friend-gating, block check, and privacy settings', () => {
  assert.equal(
    canStartDirectCall({ isRequest: true, personName: 'Deniz' }, 'friends', false).allowed,
    false,
  );
  assert.equal(
    canStartDirectCall({ isRequest: false, personName: 'Maya' }, 'nobody', false).allowed,
    false,
  );
  assert.equal(
    canStartDirectCall({ isRequest: false, personName: 'Maya' }, 'friends', true).allowed,
    false,
  );
  assert.equal(
    canStartDirectCall({ isRequest: false, personName: 'Maya' }, 'friends', false).allowed,
    true,
  );
});

test('formatCallDuration formats seconds cleanly', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(65), '01:05');
  assert.equal(formatCallDuration(3661), '1:01:01');
});

test('mapMediaErrorMessage returns clear user guidance for hardware/permission errors', () => {
  assert.match(mapMediaErrorMessage('NotAllowedError', 'voice'), /permission/i);
  assert.match(mapMediaErrorMessage('NotFoundError', 'video'), /camera or microphone/i);
  assert.match(mapMediaErrorMessage('NotReadableError', 'voice'), /another app/i);
});

test('participant helpers upsert, update media, and remove idempotently', () => {
  const maya: CallParticipant = {
    id: 'p1',
    name: 'Maya',
    initials: 'MS',
    avatarColor: '#6C4CF1',
    audioEnabled: true,
    videoEnabled: false,
    handRaised: false,
    isHost: true,
  };

  let list = upsertCallParticipant([], maya);
  list = upsertCallParticipant(list, { ...maya, audioEnabled: false });
  assert.equal(list.length, 1);
  assert.equal(list[0].audioEnabled, false);

  list = updateParticipantMedia(list, 'p1', { handRaised: true, videoEnabled: true });
  assert.equal(list[0].handRaised, true);
  assert.equal(list[0].videoEnabled, true);

  list = removeCallParticipant(list, 'p1');
  assert.equal(list.length, 0);
});
