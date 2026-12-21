import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySeries,
  canAccessSection,
  canModifyAdminTarget,
  canPerformAdminAction,
  computeActiveUserBuckets,
  computeCallStatistics,
  computeCountryDistribution,
  csvEscape,
  exportRowsToCsv,
  formatDurationShort,
  getAccessibleNavItems,
  isBootstrapSuperAdminEmail,
  normalizeReportStatus,
  sanitizeAdminText,
} from './adminLogic.ts';

test('RBAC section access enforces role isolation across all 4 roles', () => {
  assert.equal(getAccessibleNavItems('super_admin').length, 14);
  assert.equal(canAccessSection('super_admin', 'admins'), true);
  assert.equal(canAccessSection('super_admin', 'settings'), true);

  assert.equal(canAccessSection('admin', 'users'), true);
  assert.equal(canAccessSection('admin', 'analytics'), true);
  assert.equal(canAccessSection('admin', 'logs'), true);
  assert.equal(canAccessSection('admin', 'admins'), false);
  assert.equal(canAccessSection('admin', 'settings'), false);

  assert.equal(canAccessSection('moderator', 'reports'), true);
  assert.equal(canAccessSection('moderator', 'content'), true);
  assert.equal(canAccessSection('moderator', 'comments'), true);
  assert.equal(canAccessSection('moderator', 'stories'), true);
  assert.equal(canAccessSection('moderator', 'analytics'), false);
  assert.equal(canAccessSection('moderator', 'comms'), false);
  assert.equal(canAccessSection('moderator', 'support'), false);
  assert.equal(canAccessSection('moderator', 'admins'), false);

  assert.equal(canAccessSection('support_agent', 'overview'), true);
  assert.equal(canAccessSection('support_agent', 'support'), true);
  assert.equal(canAccessSection('support_agent', 'users'), false);
  assert.equal(canAccessSection('support_agent', 'reports'), false);
  assert.equal(canAccessSection('support_agent', 'content'), false);

  assert.equal(canAccessSection(null, 'overview'), false);
});

test('RBAC action permissions prevent privilege escalation', () => {
  assert.equal(canPerformAdminAction('super_admin', 'manage_roles'), true);
  assert.equal(canPerformAdminAction('super_admin', 'delete_user'), true);
  assert.equal(canPerformAdminAction('admin', 'ban_user'), true);
  assert.equal(canPerformAdminAction('admin', 'manage_roles'), false);
  assert.equal(canPerformAdminAction('admin', 'delete_user'), false);
  assert.equal(canPerformAdminAction('moderator', 'moderate_reports'), true);
  assert.equal(canPerformAdminAction('moderator', 'remove_content'), true);
  assert.equal(canPerformAdminAction('moderator', 'ban_user'), false);
  assert.equal(canPerformAdminAction('support_agent', 'manage_support'), true);
  assert.equal(canPerformAdminAction('support_agent', 'remove_content'), false);
});

test('bootstrap Super Admin email check requires email verification', () => {
  assert.equal(isBootstrapSuperAdminEmail('purnimashresthanepal@gmail.com', false), false);
  assert.equal(isBootstrapSuperAdminEmail('purnimashresthanepal@gmail.com', true), true);
  assert.equal(isBootstrapSuperAdminEmail('PURNIMASHRESTHANEPAL@GMAIL.COM', true), true);
  assert.equal(isBootstrapSuperAdminEmail('other@example.com', true), false);
});

test('canModifyAdminTarget blocks self-promotion and unauthorized Super Admin edits', () => {
  assert.equal(
    canModifyAdminTarget({
      actorRole: 'admin',
      actorIsBootstrap: false,
      actorUid: 'u1',
      targetUid: 'u2',
      targetCurrentRole: null,
      nextRole: 'moderator',
    }).allowed,
    false,
  );

  assert.equal(
    canModifyAdminTarget({
      actorRole: 'super_admin',
      actorIsBootstrap: false,
      actorUid: 'sa2',
      targetUid: 'sa2',
      targetCurrentRole: 'super_admin',
      nextRole: 'super_admin',
    }).allowed,
    false,
  );

  assert.equal(
    canModifyAdminTarget({
      actorRole: 'super_admin',
      actorIsBootstrap: false,
      actorUid: 'sa2',
      targetUid: 'u2',
      targetCurrentRole: 'admin',
      nextRole: 'super_admin',
    }).allowed,
    false,
  );

  assert.equal(
    canModifyAdminTarget({
      actorRole: 'super_admin',
      actorIsBootstrap: false,
      actorUid: 'sa2',
      targetUid: 'u2',
      targetCurrentRole: 'moderator',
      nextRole: 'admin',
    }).allowed,
    true,
  );

  assert.equal(
    canModifyAdminTarget({
      actorRole: 'super_admin',
      actorIsBootstrap: true,
      actorUid: 'boot',
      targetUid: 'u2',
      targetCurrentRole: null,
      nextRole: 'super_admin',
    }).allowed,
    true,
  );
});

test('buildDailySeries buckets real timestamps accurately and keeps empty days at 0', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const day = 86_400_000;
  const series = buildDailySeries([now, now - 1000, now - 2 * day], 4, now);
  assert.equal(series.length, 4);
  assert.equal(series[3].count, 2);
  assert.equal(series[2].count, 0);
  assert.equal(series[1].count, 1);
  assert.equal(series[0].count, 0);
});

test('computeCountryDistribution and computeActiveUserBuckets return exact real counts', () => {
  const dist = computeCountryDistribution(['Nepal', 'Nepal', 'India', ''], 2);
  assert.equal(dist[0].country, 'Nepal');
  assert.equal(dist[0].count, 2);
  assert.equal(dist[0].percentage, 50);
  assert.equal(dist[2].country, 'Other');
  assert.equal(dist[2].count, 1);

  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  const day = 86_400_000;
  const activity = computeActiveUserBuckets(
    [
      { createdAtMs: now - 3600_000, lastActiveAtMs: now - 1000, accountStatus: 'active' },
      { createdAtMs: now - 10 * day, lastActiveAtMs: now - 3 * day, accountStatus: 'suspended' },
      { createdAtMs: now - 40 * day, lastActiveAtMs: now - 35 * day, accountStatus: 'banned' },
    ],
    now,
  );
  assert.equal(activity.newToday, 1);
  assert.equal(activity.activeToday, 1);
  assert.equal(activity.weeklyActive, 2);
  assert.equal(activity.monthlyActive, 2);
  assert.equal(activity.inactive30d, 1);
  assert.equal(activity.suspendedCount, 1);
  assert.equal(activity.bannedCount, 1);
});

test('computeCallStatistics marks duration unavailable when no ended calls exist', () => {
  const empty = computeCallStatistics([]);
  assert.equal(empty.totalSessions, 0);
  assert.equal(empty.estimatedTotalDurationSec, null);
  assert.equal(empty.successRatePercent, null);
  assert.equal(formatDurationShort(empty.estimatedTotalDurationSec), 'Unavailable');

  const stats = computeCallStatistics([
    { mode: 'voice', status: 'ended', createdAtMs: 1000, updatedAtMs: 61_000 },
    { mode: 'video', status: 'declined', createdAtMs: 2000, updatedAtMs: 5000 },
  ]);
  assert.equal(stats.totalSessions, 2);
  assert.equal(stats.voiceSessions, 1);
  assert.equal(stats.videoSessions, 1);
  assert.equal(stats.estimatedTotalDurationSec, 60);
  assert.equal(stats.successRatePercent, 50);
  assert.equal(formatDurationShort(stats.estimatedTotalDurationSec), '1m');
});

test('CSV export neutralizes formula injection and normalizes legacy statuses', () => {
  assert.equal(csvEscape('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvEscape('Hello, "World"'), '"Hello, ""World"""');
  const csv = exportRowsToCsv(['Name', 'Note'], [['=cmd', 'ok']]);
  assert.equal(csv, "Name,Note\n'=cmd,ok");
  assert.equal(normalizeReportStatus('submitted'), 'pending');
  assert.equal(normalizeReportStatus('resolved'), 'resolved');
  assert.equal(sanitizeAdminText('  hello   world  ', 10), 'hello worl');
});
