import type { GameId, TabId } from '../types';

export interface BackNavigationSnapshot {
  callExpanded: boolean;
  hasReportTarget: boolean;
  hasPendingPermission: boolean;
  profileOpen: boolean;
  hasPreviewRoom: boolean;
  activeGame: GameId | null;
  activeRoomId: string | null;
  activeConversationId: string | null;
  activeTab: TabId;
}

export type BackNavigationAction =
  | 'minimize-call'
  | 'close-report'
  | 'close-permission'
  | 'close-profile'
  | 'close-preview-room'
  | 'close-game'
  | 'close-room'
  | 'close-conversation'
  | 'go-home'
  | 'none';

export const BACK_GUARD_STATE_KEY = 'mastiloopBackGuard';

/**
 * Resolves the highest-priority in-app action when the user presses Back
 * (hardware Android back button, swipe-back gesture, or browser Back).
 *
 * Guarantees that pressing Back from an active call minimizes the call
 * instead of hanging up, and pressing Back from overlays, messages, rooms,
 * games, or non-Home tabs returns cleanly inside the app toward Home.
 */
export function resolveBackNavigationAction(
  snapshot: BackNavigationSnapshot,
): BackNavigationAction {
  if (snapshot.callExpanded) return 'minimize-call';
  if (snapshot.hasReportTarget) return 'close-report';
  if (snapshot.hasPendingPermission) return 'close-permission';
  if (snapshot.profileOpen) return 'close-profile';
  if (snapshot.hasPreviewRoom) return 'close-preview-room';
  if (snapshot.activeGame !== null) return 'close-game';
  if (snapshot.activeRoomId !== null) return 'close-room';
  if (snapshot.activeConversationId !== null) return 'close-conversation';
  if (snapshot.activeTab !== 'home') return 'go-home';
  return 'none';
}

export function shouldMaintainBackGuard(snapshot: BackNavigationSnapshot): boolean {
  return resolveBackNavigationAction(snapshot) !== 'none';
}

export function isBackGuardHistoryState(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  return Boolean((state as Record<string, unknown>)[BACK_GUARD_STATE_KEY]);
}
