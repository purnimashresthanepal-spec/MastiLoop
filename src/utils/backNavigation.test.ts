import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACK_GUARD_STATE_KEY,
  isBackGuardHistoryState,
  resolveBackNavigationAction,
  shouldMaintainBackGuard,
  type BackNavigationSnapshot,
} from './backNavigation';

const BASE_HOME: BackNavigationSnapshot = {
  callExpanded: false,
  hasReportTarget: false,
  hasPendingPermission: false,
  profileOpen: false,
  hasPreviewRoom: false,
  activeGame: null,
  activeRoomId: null,
  activeConversationId: null,
  activeTab: 'home',
};

test('resolveBackNavigationAction returns none on clean Home screen', () => {
  assert.equal(resolveBackNavigationAction(BASE_HOME), 'none');
  assert.equal(shouldMaintainBackGuard(BASE_HOME), false);
});

test('resolveBackNavigationAction minimizes expanded call before anything else', () => {
  const snapshot: BackNavigationSnapshot = {
    ...BASE_HOME,
    callExpanded: true,
    hasReportTarget: true,
    profileOpen: true,
    activeConversationId: 'conv-1',
    activeTab: 'inbox',
  };
  assert.equal(resolveBackNavigationAction(snapshot), 'minimize-call');
  assert.equal(shouldMaintainBackGuard(snapshot), true);
});

test('resolveBackNavigationAction unwinds overlays, chats, games, rooms, and tabs back to Home', () => {
  assert.equal(
    resolveBackNavigationAction({ ...BASE_HOME, hasReportTarget: true, profileOpen: true }),
    'close-report',
  );
  assert.equal(
    resolveBackNavigationAction({ ...BASE_HOME, hasPendingPermission: true, profileOpen: true }),
    'close-permission',
  );
  assert.equal(
    resolveBackNavigationAction({ ...BASE_HOME, profileOpen: true, activeTab: 'explore' }),
    'close-profile',
  );
  assert.equal(
    resolveBackNavigationAction({ ...BASE_HOME, hasPreviewRoom: true, activeTab: 'rooms' }),
    'close-preview-room',
  );
  assert.equal(
    resolveBackNavigationAction({ ...BASE_HOME, activeGame: 'world-quiz', activeTab: 'play' }),
    'close-game',
  );
  assert.equal(
    resolveBackNavigationAction({ ...BASE_HOME, activeRoomId: 'room-1', activeTab: 'rooms' }),
    'close-room',
  );
  assert.equal(
    resolveBackNavigationAction({
      ...BASE_HOME,
      activeConversationId: 'conv-42',
      activeTab: 'inbox',
    }),
    'close-conversation',
  );
  for (const tab of ['reels', 'explore', 'play', 'rooms', 'inbox'] as const) {
    assert.equal(resolveBackNavigationAction({ ...BASE_HOME, activeTab: tab }), 'go-home');
    assert.equal(shouldMaintainBackGuard({ ...BASE_HOME, activeTab: tab }), true);
  }
});

test('isBackGuardHistoryState validates sentinel objects safely', () => {
  assert.equal(isBackGuardHistoryState(null), false);
  assert.equal(isBackGuardHistoryState(undefined), false);
  assert.equal(isBackGuardHistoryState('guard'), false);
  assert.equal(isBackGuardHistoryState({ [BACK_GUARD_STATE_KEY]: false }), false);
  assert.equal(isBackGuardHistoryState({ [BACK_GUARD_STATE_KEY]: true }), true);
});
