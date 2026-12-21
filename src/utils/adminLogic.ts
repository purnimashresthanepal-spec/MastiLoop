export type AdminRole = 'super_admin' | 'admin' | 'moderator' | 'support_agent';

export type AccountStatus = 'active' | 'suspended' | 'banned' | 'pending_review';

export type ReportStatus = 'submitted' | 'pending' | 'reviewing' | 'resolved' | 'rejected';

export type ReportTargetType = 'person' | 'room' | 'message' | 'post' | 'comment' | 'story';

export type SupportCategory =
  | 'feedback'
  | 'support'
  | 'account_recovery'
  | 'ban_appeal'
  | 'contact';

export type SupportStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export type AnnouncementAudience = 'all' | 'active_today' | 'moderators' | 'nepal' | 'worldwide';
export type AnnouncementStatus = 'draft' | 'published' | 'archived';
export type AnnouncementPriority = 'info' | 'important' | 'critical';

export type ModerationTargetType =
  | 'user'
  | 'post'
  | 'story'
  | 'comment'
  | 'report'
  | 'support_ticket'
  | 'admin'
  | 'announcement'
  | 'settings'
  | 'session';

export type ModerationResult = 'success' | 'failed' | 'warning';

export type AdminSectionId =
  | 'overview'
  | 'users'
  | 'content'
  | 'reports'
  | 'comments'
  | 'stories'
  | 'analytics'
  | 'comms'
  | 'support'
  | 'notifications'
  | 'admins'
  | 'logs'
  | 'health'
  | 'settings';

export type AnalyticsRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'purnimashresthanepal@gmail.com';

export const ADMIN_LIMITS = {
  REASON_MAX: 400,
  CONTENT_MOD_REASON_MAX: 300,
  DECISION_MAX: 200,
  INTERNAL_NOTES_MAX: 1000,
  TICKET_SUBJECT_MAX: 120,
  TICKET_MESSAGE_MAX: 2000,
  RESOLUTION_NOTE_MAX: 1000,
  ANNOUNCEMENT_TITLE_MAX: 120,
  ANNOUNCEMENT_BODY_MAX: 1000,
  BANNER_MAX: 240,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 64,
  AUDIT_DETAILS_MAX: 1000,
  ACTION_MAX: 64,
  PAGE_SIZE: 25,
} as const;

export const REPORT_CATEGORIES = [
  'Fake Account',
  'Harassment',
  'Bullying',
  'Spam',
  'Inappropriate Content',
  'Fake Identity',
  'Threats',
  'Other',
] as const;

export const REPORT_STATUS_OPTIONS: Array<{ value: Exclude<ReportStatus, 'submitted'>; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'reviewing', label: 'Reviewing' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
];

export const ACCOUNT_STATUS_OPTIONS: Array<{ value: AccountStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'banned', label: 'Banned' },
  { value: 'pending_review', label: 'Pending Review' },
];

export const SUPPORT_CATEGORY_OPTIONS: Array<{ value: SupportCategory; label: string }> = [
  { value: 'feedback', label: 'Feedback' },
  { value: 'support', label: 'Support Request' },
  { value: 'account_recovery', label: 'Account Recovery' },
  { value: 'ban_appeal', label: 'Ban Appeal' },
  { value: 'contact', label: 'Contact Message' },
];

export const SUPPORT_STATUS_OPTIONS: Array<{ value: SupportStatus; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  moderator: 'Moderator',
  support_agent: 'Support Agent',
};

export interface AdminNavItem {
  id: AdminSectionId;
  label: string;
  shortLabel: string;
  group: 'Core' | 'Moderation' | 'Insights' | 'Operations' | 'System';
  allowedRoles: AdminRole[];
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    group: 'Core',
    allowedRoles: ['super_admin', 'admin', 'moderator', 'support_agent'],
  },
  {
    id: 'users',
    label: 'User Management',
    shortLabel: 'Users',
    group: 'Core',
    allowedRoles: ['super_admin', 'admin', 'moderator'],
  },
  {
    id: 'content',
    label: 'Content Management',
    shortLabel: 'Posts',
    group: 'Moderation',
    allowedRoles: ['super_admin', 'admin', 'moderator'],
  },
  {
    id: 'reports',
    label: 'Reports & Moderation',
    shortLabel: 'Reports',
    group: 'Moderation',
    allowedRoles: ['super_admin', 'admin', 'moderator'],
  },
  {
    id: 'comments',
    label: 'Comments Management',
    shortLabel: 'Comments',
    group: 'Moderation',
    allowedRoles: ['super_admin', 'admin', 'moderator'],
  },
  {
    id: 'stories',
    label: 'Stories Management',
    shortLabel: 'Stories',
    group: 'Moderation',
    allowedRoles: ['super_admin', 'admin', 'moderator'],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    shortLabel: 'Analytics',
    group: 'Insights',
    allowedRoles: ['super_admin', 'admin'],
  },
  {
    id: 'comms',
    label: 'Communication & Calls',
    shortLabel: 'Calls',
    group: 'Insights',
    allowedRoles: ['super_admin', 'admin'],
  },
  {
    id: 'support',
    label: 'Support & Feedback',
    shortLabel: 'Support',
    group: 'Operations',
    allowedRoles: ['super_admin', 'admin', 'support_agent'],
  },
  {
    id: 'notifications',
    label: 'Notifications Management',
    shortLabel: 'Notices',
    group: 'Operations',
    allowedRoles: ['super_admin', 'admin'],
  },
  {
    id: 'admins',
    label: 'Admin Management',
    shortLabel: 'Admins',
    group: 'System',
    allowedRoles: ['super_admin'],
  },
  {
    id: 'logs',
    label: 'Activity Logs',
    shortLabel: 'Logs',
    group: 'System',
    allowedRoles: ['super_admin', 'admin'],
  },
  {
    id: 'health',
    label: 'System Health',
    shortLabel: 'Health',
    group: 'System',
    allowedRoles: ['super_admin', 'admin'],
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    group: 'System',
    allowedRoles: ['super_admin'],
  },
];

export type AdminCapability =
  | 'suspend_user'
  | 'ban_user'
  | 'unban_user'
  | 'delete_user'
  | 'warn_user'
  | 'remove_content'
  | 'restore_content'
  | 'delete_content'
  | 'moderate_reports'
  | 'manage_support'
  | 'manage_announcements'
  | 'manage_roles'
  | 'view_audit_logs'
  | 'view_analytics'
  | 'manage_settings'
  | 'view_private_email';

const ROLE_CAPABILITIES: Record<AdminRole, AdminCapability[]> = {
  super_admin: [
    'suspend_user',
    'ban_user',
    'unban_user',
    'delete_user',
    'warn_user',
    'remove_content',
    'restore_content',
    'delete_content',
    'moderate_reports',
    'manage_support',
    'manage_announcements',
    'manage_roles',
    'view_audit_logs',
    'view_analytics',
    'manage_settings',
    'view_private_email',
  ],
  admin: [
    'suspend_user',
    'ban_user',
    'unban_user',
    'warn_user',
    'remove_content',
    'restore_content',
    'delete_content',
    'moderate_reports',
    'manage_support',
    'manage_announcements',
    'view_audit_logs',
    'view_analytics',
  ],
  moderator: ['warn_user', 'remove_content', 'restore_content', 'moderate_reports'],
  support_agent: ['manage_support'],
};

export function getRoleCapabilities(role: AdminRole): AdminCapability[] {
  return [...ROLE_CAPABILITIES[role]];
}

export function canPerformAdminAction(role: AdminRole | null, action: AdminCapability): boolean {
  if (!role) return false;
  return ROLE_CAPABILITIES[role].includes(action);
}

export function canAccessSection(role: AdminRole | null, sectionId: AdminSectionId): boolean {
  if (!role) return false;
  const item = ADMIN_NAV_ITEMS.find((entry) => entry.id === sectionId);
  return Boolean(item && item.allowedRoles.includes(role));
}

export function getAccessibleNavItems(role: AdminRole | null): AdminNavItem[] {
  if (!role) return [];
  return ADMIN_NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
}

export function isBootstrapSuperAdminEmail(
  email: string | null | undefined,
  emailVerified: boolean | undefined,
): boolean {
  if (!emailVerified || !email) return false;
  return email.trim().toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
}

export function canModifyAdminTarget(params: {
  actorRole: AdminRole;
  actorIsBootstrap: boolean;
  actorUid: string;
  targetUid: string;
  targetCurrentRole: AdminRole | null;
  nextRole: AdminRole;
}): { allowed: boolean; reason?: string } {
  if (params.actorRole !== 'super_admin') {
    return { allowed: false, reason: 'Only Super Admins can manage staff roles.' };
  }
  if (params.actorIsBootstrap) {
    return { allowed: true };
  }
  if (params.targetUid === params.actorUid) {
    return { allowed: false, reason: 'You cannot modify your own role or privileges.' };
  }
  if (params.nextRole === 'super_admin' || params.targetCurrentRole === 'super_admin') {
    return {
      allowed: false,
      reason: 'Only the primary Super Admin can assign or modify Super Admin privileges.',
    };
  }
  return { allowed: true };
}

export function normalizeReportStatus(raw: string | undefined): Exclude<ReportStatus, 'submitted'> {
  if (raw === 'reviewing' || raw === 'resolved' || raw === 'rejected') return raw;
  return 'pending';
}

export function sanitizeAdminText(value: string | undefined | null, maxLength: number): string {
  const cleaned = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength);
}

export function sanitizeAdminMultiline(value: string | undefined | null, maxLength: number): string {
  const cleaned = String(value ?? '').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength);
}

export function csvEscape(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportRowsToCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((h) => csvEscape(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => csvEscape(cell)).join(','));
  return [headerLine, ...dataLines].join('\n');
}

export interface TimeSeriesPoint {
  dateKey: string;
  label: string;
  count: number;
}

function toDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getRangeDays(range: AnalyticsRange): number {
  switch (range) {
    case 'daily':
      return 7;
    case 'weekly':
      return 28;
    case 'monthly':
      return 90;
    case 'yearly':
      return 365;
  }
}

export function buildDailySeries(
  timestampsMs: number[],
  days: number,
  nowMs = Date.now(),
): TimeSeriesPoint[] {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days)));
  const dayMs = 86_400_000;
  const counts = new Map<string, number>();

  for (const ts of timestampsMs) {
    if (!Number.isFinite(ts) || ts <= 0) continue;
    const key = toDayKey(ts);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const points: TimeSeriesPoint[] = [];
  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const ms = nowMs - i * dayMs;
    const d = new Date(ms);
    const key = toDayKey(ms);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    points.push({
      dateKey: key,
      label,
      count: counts.get(key) ?? 0,
    });
  }
  return points;
}

export interface CountryDistributionRow {
  country: string;
  count: number;
  percentage: number;
}

export function computeCountryDistribution(
  countries: Array<string | undefined | null>,
  topN = 8,
): CountryDistributionRow[] {
  const map = new Map<string, number>();
  let total = 0;

  for (const raw of countries) {
    const clean = (raw ?? '').trim() || 'Unspecified';
    map.set(clean, (map.get(clean) ?? 0) + 1);
    total += 1;
  }

  if (total === 0) return [];

  const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, topN);
  const rest = sorted.slice(topN).reduce((sum, [, c]) => sum + c, 0);

  const result: CountryDistributionRow[] = top.map(([country, count]) => ({
    country,
    count,
    percentage: Math.round((count / total) * 1000) / 10,
  }));

  if (rest > 0) {
    result.push({
      country: 'Other',
      count: rest,
      percentage: Math.round((rest / total) * 1000) / 10,
    });
  }

  return result;
}

export interface UserActivityMetrics {
  sampleSize: number;
  newToday: number;
  activeToday: number;
  weeklyActive: number;
  monthlyActive: number;
  inactive30d: number;
  suspendedCount: number;
  bannedCount: number;
  pendingReviewCount: number;
  activeAccountCount: number;
}

export function computeActiveUserBuckets(
  users: Array<{
    createdAtMs: number;
    lastActiveAtMs: number;
    accountStatus?: AccountStatus;
  }>,
  nowMs = Date.now(),
): UserActivityMetrics {
  const dayMs = 86_400_000;
  const weekMs = 7 * dayMs;
  const monthMs = 30 * dayMs;

  let newToday = 0;
  let activeToday = 0;
  let weeklyActive = 0;
  let monthlyActive = 0;
  let inactive30d = 0;
  let suspendedCount = 0;
  let bannedCount = 0;
  let pendingReviewCount = 0;
  let activeAccountCount = 0;

  for (const user of users) {
    if (user.createdAtMs > 0 && nowMs - user.createdAtMs <= dayMs) newToday += 1;
    if (user.lastActiveAtMs > 0 && nowMs - user.lastActiveAtMs <= dayMs) activeToday += 1;
    if (user.lastActiveAtMs > 0 && nowMs - user.lastActiveAtMs <= weekMs) weeklyActive += 1;
    if (user.lastActiveAtMs > 0 && nowMs - user.lastActiveAtMs <= monthMs) {
      monthlyActive += 1;
    } else {
      inactive30d += 1;
    }

    const status = user.accountStatus ?? 'active';
    if (status === 'suspended') suspendedCount += 1;
    else if (status === 'banned') bannedCount += 1;
    else if (status === 'pending_review') pendingReviewCount += 1;
    else activeAccountCount += 1;
  }

  return {
    sampleSize: users.length,
    newToday,
    activeToday,
    weeklyActive,
    monthlyActive,
    inactive30d,
    suspendedCount,
    bannedCount,
    pendingReviewCount,
    activeAccountCount,
  };
}

export interface CallStatSummary {
  totalSessions: number;
  voiceSessions: number;
  videoSessions: number;
  ringingSessions: number;
  connectedSessions: number;
  declinedSessions: number;
  endedSessions: number;
  estimatedTotalDurationSec: number | null;
  estimatedAvgDurationSec: number | null;
  successRatePercent: number | null;
}

export function computeCallStatistics(
  calls: Array<{
    mode: 'voice' | 'video';
    status: 'ringing' | 'connected' | 'declined' | 'ended';
    createdAtMs: number;
    updatedAtMs: number;
  }>,
): CallStatSummary {
  let voiceSessions = 0;
  let videoSessions = 0;
  let ringingSessions = 0;
  let connectedSessions = 0;
  let declinedSessions = 0;
  let endedSessions = 0;
  let durationSumSec = 0;
  let durationSamples = 0;

  for (const call of calls) {
    if (call.mode === 'video') videoSessions += 1;
    else voiceSessions += 1;

    if (call.status === 'ringing') ringingSessions += 1;
    else if (call.status === 'connected') connectedSessions += 1;
    else if (call.status === 'declined') declinedSessions += 1;
    else if (call.status === 'ended') {
      endedSessions += 1;
      if (call.createdAtMs > 0 && call.updatedAtMs > call.createdAtMs) {
        const diffSec = Math.round((call.updatedAtMs - call.createdAtMs) / 1000);
        // Ignore implausibly stale (> 12h) sessions left open
        if (diffSec > 0 && diffSec <= 43_200) {
          durationSumSec += diffSec;
          durationSamples += 1;
        }
      }
    }
  }

  const resolvedCalls = connectedSessions + endedSessions + declinedSessions;
  const completedOrConnected = connectedSessions + endedSessions;

  return {
    totalSessions: calls.length,
    voiceSessions,
    videoSessions,
    ringingSessions,
    connectedSessions,
    declinedSessions,
    endedSessions,
    estimatedTotalDurationSec: durationSamples > 0 ? durationSumSec : null,
    estimatedAvgDurationSec:
      durationSamples > 0 ? Math.round(durationSumSec / durationSamples) : null,
    successRatePercent:
      resolvedCalls > 0 ? Math.round((completedOrConnected / resolvedCalls) * 1000) / 10 : null,
  };
}

export function formatDurationShort(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return 'Unavailable';
  }
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

export function formatRelativeDateTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Unknown';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Unknown';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
