import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AuthAccountInfo } from '../types';
import {
  ADMIN_LIMITS,
  getRoleCapabilities,
  isBootstrapSuperAdminEmail,
  normalizeReportStatus,
  sanitizeAdminMultiline,
  sanitizeAdminText,
  type AccountStatus,
  type AdminRole,
  type AnnouncementAudience,
  type AnnouncementPriority,
  type AnnouncementStatus,
  type ModerationResult,
  type ModerationTargetType,
  type ReportStatus,
  type ReportTargetType,
  type SupportCategory,
  type SupportStatus,
} from '../utils/adminLogic';

function toMillis(value: unknown, fallback = 0): number {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// In-memory runtime error buffer for System Health (zero secrets stored)
// ---------------------------------------------------------------------------
export interface RuntimeErrorEntry {
  id: string;
  source: 'window' | 'promise' | 'firestore' | 'network';
  message: string;
  timestampMs: number;
}

const runtimeErrors: RuntimeErrorEntry[] = [];
const MAX_RUNTIME_ERRORS = 40;

export function recordRuntimeError(
  source: RuntimeErrorEntry['source'],
  rawMessage: unknown,
): void {
  const message = sanitizeAdminText(
    rawMessage instanceof Error ? rawMessage.message : String(rawMessage ?? 'Unknown error'),
    260,
  );
  if (!message) return;
  runtimeErrors.unshift({
    id: makeId('err'),
    source,
    message,
    timestampMs: Date.now(),
  });
  if (runtimeErrors.length > MAX_RUNTIME_ERRORS) {
    runtimeErrors.length = MAX_RUNTIME_ERRORS;
  }
}

export function getRuntimeErrors(): RuntimeErrorEntry[] {
  return [...runtimeErrors];
}

// ---------------------------------------------------------------------------
// Data Models
// ---------------------------------------------------------------------------
export interface AdminActor {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  isBootstrap: boolean;
  active: boolean;
}

export interface AdminRoleEntry {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  permissions: string[];
  assignedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminUserRecord {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  country: string;
  language: string;
  interests: string[];
  avatarColor: string;
  avatarInitials: string;
  photoURL?: string;
  coverPhotoURL?: string;
  isOnline: boolean;
  friendsCount: number;
  postsCount: number;
  gamesPlayed: number;
  streakCurrent: number;
  accountStatus: AccountStatus;
  suspendedUntilMs?: number;
  moderationReason?: string;
  warningCount: number;
  createdAtMs: number;
  lastActiveAtMs: number;
  updatedAtMs: number;
}

export interface AdminPostRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername?: string;
  authorInitials: string;
  avatarColor: string;
  authorPhotoURL?: string;
  regionLabel: string;
  imageUrl: string;
  caption: string;
  visibility: 'public' | 'friends';
  likesCount: number;
  commentsCount: number;
  moderationStatus: 'active' | 'removed';
  moderatedAtMs?: number;
  moderatedByUid?: string;
  moderationReason?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminCommentRecord {
  id: string;
  postId: string;
  postAuthorName: string;
  postCaptionSnippet: string;
  authorUid: string;
  authorName: string;
  authorUsername?: string;
  authorInitials: string;
  avatarColor: string;
  text: string;
  createdAtMs: number;
}

export interface AdminStoryRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorInitials: string;
  avatarColor: string;
  authorPhotoURL?: string;
  imageUrl: string;
  caption: string;
  visibility: 'public' | 'friends';
  viewsCount: number;
  moderationStatus: 'active' | 'removed';
  moderatedAtMs?: number;
  moderatedByUid?: string;
  moderationReason?: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface AdminReportRecord {
  id: string;
  reporterUid: string;
  targetType: ReportTargetType;
  targetId: string;
  targetName: string;
  reason: string;
  details: string;
  status: Exclude<ReportStatus, 'submitted'>;
  rawStatus: ReportStatus;
  assignedModeratorUid?: string;
  decision?: string;
  internalNotes?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface AdminCallRecord {
  id: string;
  mode: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'declined' | 'ended';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAuditLogRecord {
  id: string;
  adminUid: string;
  adminEmail: string;
  adminRole: AdminRole;
  action: string;
  targetType: ModerationTargetType;
  targetId: string;
  details: string;
  result: ModerationResult;
  createdAtMs: number;
}

export interface SupportTicketRecord {
  id: string;
  userUid: string;
  userName: string;
  userEmail: string;
  category: SupportCategory;
  subject: string;
  message: string;
  status: SupportStatus;
  assignedToUid?: string;
  resolutionNote?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAnnouncementRecord {
  id: string;
  createdByUid: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  status: AnnouncementStatus;
  priority: AnnouncementPriority;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SystemSettingsRecord {
  id: 'appConfig';
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  allowPublicPosts: boolean;
  allowStories: boolean;
  allowVoiceVideoCalls: boolean;
  reportAutoReviewThreshold: number;
  supportEmail: string;
  announcementBanner: string;
  updatedByUid: string;
  updatedAtMs: number;
}

export interface AdminOverviewCounts {
  totalUsers: number | null;
  totalPosts: number | null;
  totalStories: number | null;
  totalReports: number | null;
  pendingReports: number | null;
  totalCalls: number | null;
  openTickets: number | null;
  totalAnnouncements: number | null;
  totalAuditLogs: number | null;
}

export interface PaginatedResult<T> {
  items: T[];
  cursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------
function mapUserDoc(d: QueryDocumentSnapshot | { id: string; data: () => Record<string, unknown> }): AdminUserRecord {
  const data = d.data();
  const statusRaw = String(data.accountStatus || 'active');
  const accountStatus: AccountStatus =
    statusRaw === 'suspended' || statusRaw === 'banned' || statusRaw === 'pending_review'
      ? statusRaw
      : 'active';
  return {
    uid: String(data.uid || d.id),
    username: String(data.username || ''),
    displayName: String(data.displayName || 'Member'),
    bio: String(data.bio || ''),
    country: String(data.country || 'Unspecified'),
    language: String(data.language || 'English'),
    interests: Array.isArray(data.interests) ? data.interests.map(String) : [],
    avatarColor: String(data.avatarColor || '#6C4CF1'),
    avatarInitials: String(data.avatarInitials || 'ML'),
    photoURL: typeof data.photoURL === 'string' && data.photoURL ? data.photoURL : undefined,
    coverPhotoURL: typeof data.coverPhotoURL === 'string' && data.coverPhotoURL ? data.coverPhotoURL : undefined,
    isOnline: Boolean(data.isOnline),
    friendsCount: typeof data.friendsCount === 'number' ? data.friendsCount : 0,
    postsCount: typeof data.postsCount === 'number' ? data.postsCount : 0,
    gamesPlayed: typeof data.gamesPlayed === 'number' ? data.gamesPlayed : 0,
    streakCurrent: typeof data.streakCurrent === 'number' ? data.streakCurrent : 0,
    accountStatus,
    suspendedUntilMs: data.suspendedUntil ? toMillis(data.suspendedUntil) : undefined,
    moderationReason: typeof data.moderationReason === 'string' ? data.moderationReason : undefined,
    warningCount: typeof data.warningCount === 'number' ? data.warningCount : 0,
    createdAtMs: toMillis(data.createdAt),
    lastActiveAtMs: toMillis(data.lastActiveAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapPostDoc(d: QueryDocumentSnapshot): AdminPostRecord {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    authorUid: String(data.authorUid || ''),
    authorName: String(data.authorName || 'Member'),
    authorUsername: typeof data.authorUsername === 'string' ? data.authorUsername : undefined,
    authorInitials: String(data.authorInitials || 'ML'),
    avatarColor: String(data.avatarColor || '#6C4CF1'),
    authorPhotoURL: typeof data.authorPhotoURL === 'string' ? data.authorPhotoURL : undefined,
    regionLabel: String(data.regionLabel || 'Worldwide'),
    imageUrl: String(data.imageUrl || ''),
    caption: String(data.caption || ''),
    visibility: data.visibility === 'friends' ? 'friends' : 'public',
    likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
    commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
    moderationStatus: data.moderationStatus === 'removed' ? 'removed' : 'active',
    moderatedAtMs: data.moderatedAt ? toMillis(data.moderatedAt) : undefined,
    moderatedByUid: typeof data.moderatedByUid === 'string' ? data.moderatedByUid : undefined,
    moderationReason: typeof data.moderationReason === 'string' ? data.moderationReason : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapStoryDoc(d: QueryDocumentSnapshot): AdminStoryRecord {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    authorUid: String(data.authorUid || ''),
    authorName: String(data.authorName || 'Member'),
    authorInitials: String(data.authorInitials || 'ML'),
    avatarColor: String(data.avatarColor || '#6C4CF1'),
    authorPhotoURL: typeof data.authorPhotoURL === 'string' ? data.authorPhotoURL : undefined,
    imageUrl: String(data.imageUrl || ''),
    caption: String(data.caption || ''),
    visibility: data.visibility === 'friends' ? 'friends' : 'public',
    viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
    moderationStatus: data.moderationStatus === 'removed' ? 'removed' : 'active',
    moderatedAtMs: data.moderatedAt ? toMillis(data.moderatedAt) : undefined,
    moderatedByUid: typeof data.moderatedByUid === 'string' ? data.moderatedByUid : undefined,
    moderationReason: typeof data.moderationReason === 'string' ? data.moderationReason : undefined,
    createdAtMs: toMillis(data.createdAt),
    expiresAtMs: toMillis(data.expiresAt),
  };
}

function mapReportDoc(d: QueryDocumentSnapshot): AdminReportRecord {
  const data = d.data();
  const targetRaw = String(data.targetType || 'person');
  const targetType: ReportTargetType =
    targetRaw === 'room' ||
    targetRaw === 'message' ||
    targetRaw === 'post' ||
    targetRaw === 'comment' ||
    targetRaw === 'story'
      ? targetRaw
      : 'person';
  const rawStatus = String(data.status || 'submitted') as ReportStatus;
  return {
    id: String(data.id || d.id),
    reporterUid: String(data.reporterUid || ''),
    targetType,
    targetId: String(data.targetId || ''),
    targetName: String(data.targetName || 'Unknown'),
    reason: String(data.reason || 'Other'),
    details: String(data.details || ''),
    status: normalizeReportStatus(rawStatus),
    rawStatus,
    assignedModeratorUid:
      typeof data.assignedModeratorUid === 'string' ? data.assignedModeratorUid : undefined,
    decision: typeof data.decision === 'string' ? data.decision : undefined,
    internalNotes: typeof data.internalNotes === 'string' ? data.internalNotes : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: data.updatedAt ? toMillis(data.updatedAt) : undefined,
  };
}

function mapAuditDoc(d: QueryDocumentSnapshot): AdminAuditLogRecord {
  const data = d.data();
  const roleRaw = String(data.adminRole || 'moderator');
  const adminRole: AdminRole =
    roleRaw === 'super_admin' || roleRaw === 'admin' || roleRaw === 'support_agent'
      ? roleRaw
      : 'moderator';
  const resRaw = String(data.result || 'success');
  const result: ModerationResult = resRaw === 'failed' || resRaw === 'warning' ? resRaw : 'success';
  return {
    id: String(data.id || d.id),
    adminUid: String(data.adminUid || ''),
    adminEmail: String(data.adminEmail || ''),
    adminRole,
    action: String(data.action || ''),
    targetType: String(data.targetType || 'user') as ModerationTargetType,
    targetId: String(data.targetId || ''),
    details: String(data.details || ''),
    result,
    createdAtMs: toMillis(data.createdAt),
  };
}

function mapTicketDoc(d: QueryDocumentSnapshot): SupportTicketRecord {
  const data = d.data();
  const catRaw = String(data.category || 'support');
  const category: SupportCategory =
    catRaw === 'feedback' ||
    catRaw === 'account_recovery' ||
    catRaw === 'ban_appeal' ||
    catRaw === 'contact'
      ? catRaw
      : 'support';
  const stRaw = String(data.status || 'open');
  const status: SupportStatus =
    stRaw === 'in_progress' || stRaw === 'resolved' || stRaw === 'closed' ? stRaw : 'open';
  return {
    id: String(data.id || d.id),
    userUid: String(data.userUid || ''),
    userName: String(data.userName || 'Member'),
    userEmail: String(data.userEmail || ''),
    category,
    subject: String(data.subject || ''),
    message: String(data.message || ''),
    status,
    assignedToUid: typeof data.assignedToUid === 'string' ? data.assignedToUid : undefined,
    resolutionNote: typeof data.resolutionNote === 'string' ? data.resolutionNote : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapAnnouncementDoc(d: QueryDocumentSnapshot): AdminAnnouncementRecord {
  const data = d.data();
  const audRaw = String(data.audience || 'all');
  const audience: AnnouncementAudience =
    audRaw === 'active_today' ||
    audRaw === 'moderators' ||
    audRaw === 'nepal' ||
    audRaw === 'worldwide'
      ? audRaw
      : 'all';
  const stRaw = String(data.status || 'draft');
  const status: AnnouncementStatus =
    stRaw === 'published' || stRaw === 'archived' ? stRaw : 'draft';
  const prRaw = String(data.priority || 'info');
  const priority: AnnouncementPriority =
    prRaw === 'important' || prRaw === 'critical' ? prRaw : 'info';
  return {
    id: String(data.id || d.id),
    createdByUid: String(data.createdByUid || ''),
    title: String(data.title || ''),
    body: String(data.body || ''),
    audience,
    status,
    priority,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

// ---------------------------------------------------------------------------
// RBAC Identity Resolution (never trusts frontend-only flags)
// ---------------------------------------------------------------------------
export async function resolveAdminActor(authUser: AuthAccountInfo | null): Promise<AdminActor | null> {
  if (!authUser || !authUser.emailVerified) return null;

  const isBootstrap = isBootstrapSuperAdminEmail(authUser.email, authUser.emailVerified);
  if (isBootstrap) {
    return {
      uid: authUser.uid,
      email: authUser.email || '',
      displayName: authUser.displayName || 'Super Admin',
      role: 'super_admin',
      isBootstrap: true,
      active: true,
    };
  }

  try {
    const snap = await getDoc(doc(db, 'admins', authUser.uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.active !== true) return null;
    const roleRaw = String(data.role || '');
    if (
      roleRaw !== 'super_admin' &&
      roleRaw !== 'admin' &&
      roleRaw !== 'moderator' &&
      roleRaw !== 'support_agent'
    ) {
      return null;
    }
    return {
      uid: authUser.uid,
      email: String(data.email || authUser.email || ''),
      displayName: String(data.displayName || authUser.displayName || 'Staff'),
      role: roleRaw,
      isBootstrap: false,
      active: true,
    };
  } catch (err) {
    recordRuntimeError('firestore', err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Audit Logging Helper
// ---------------------------------------------------------------------------
function addAuditLogToBatch(
  batch: ReturnType<typeof writeBatch>,
  actor: AdminActor,
  params: {
    action: string;
    targetType: ModerationTargetType;
    targetId: string;
    details: string;
    result?: ModerationResult;
  },
): void {
  const actionId = makeId('log');
  batch.set(doc(db, 'moderationActions', actionId), {
    id: actionId,
    adminUid: actor.uid,
    adminEmail: sanitizeAdminText(actor.email, ADMIN_LIMITS.EMAIL_MAX),
    adminRole: actor.role,
    action: sanitizeAdminText(params.action, ADMIN_LIMITS.ACTION_MAX),
    targetType: params.targetType,
    targetId: sanitizeAdminText(params.targetId, 160),
    details: sanitizeAdminText(params.details, ADMIN_LIMITS.AUDIT_DETAILS_MAX),
    result: params.result ?? 'success',
    createdAt: serverTimestamp(),
  });
}

export async function logAdminEvent(
  actor: AdminActor,
  params: {
    action: string;
    targetType: ModerationTargetType;
    targetId: string;
    details: string;
    result?: ModerationResult;
  },
): Promise<void> {
  const actionId = makeId('log');
  try {
    await setDoc(doc(db, 'moderationActions', actionId), {
      id: actionId,
      adminUid: actor.uid,
      adminEmail: sanitizeAdminText(actor.email, ADMIN_LIMITS.EMAIL_MAX),
      adminRole: actor.role,
      action: sanitizeAdminText(params.action, ADMIN_LIMITS.ACTION_MAX),
      targetType: params.targetType,
      targetId: sanitizeAdminText(params.targetId, 160),
      details: sanitizeAdminText(params.details, ADMIN_LIMITS.AUDIT_DETAILS_MAX),
      result: params.result ?? 'success',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    recordRuntimeError('firestore', err);
  }
}

// ---------------------------------------------------------------------------
// Aggregate KPI Counts (quota-efficient getCountFromServer)
// ---------------------------------------------------------------------------
async function safeCount(q: ReturnType<typeof query> | ReturnType<typeof collection>): Promise<number | null> {
  try {
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch (err) {
    recordRuntimeError('firestore', err);
    return null;
  }
}

export async function fetchOverviewCounts(role: AdminRole): Promise<AdminOverviewCounts> {
  const canUsers = role === 'super_admin' || role === 'admin' || role === 'moderator';
  const canAdmin = role === 'super_admin' || role === 'admin';
  const canSupport = role === 'super_admin' || role === 'admin' || role === 'support_agent';

  const [
    totalUsers,
    totalPosts,
    totalStories,
    totalReports,
    pendingSubmitted,
    pendingQueued,
    totalCalls,
    openTickets,
    totalAnnouncements,
    totalAuditLogs,
  ] = await Promise.all([
    canUsers ? safeCount(collection(db, 'users')) : Promise.resolve(null),
    canUsers ? safeCount(collection(db, 'posts')) : Promise.resolve(null),
    canUsers ? safeCount(collection(db, 'statuses')) : Promise.resolve(null),
    canUsers ? safeCount(collection(db, 'safetyReports')) : Promise.resolve(null),
    canUsers
      ? safeCount(query(collection(db, 'safetyReports'), where('status', '==', 'submitted')))
      : Promise.resolve(null),
    canUsers
      ? safeCount(query(collection(db, 'safetyReports'), where('status', '==', 'pending')))
      : Promise.resolve(null),
    canAdmin ? safeCount(collection(db, 'calls')) : Promise.resolve(null),
    canSupport
      ? safeCount(query(collection(db, 'supportTickets'), where('status', '==', 'open')))
      : Promise.resolve(null),
    canAdmin ? safeCount(collection(db, 'adminAnnouncements')) : Promise.resolve(null),
    canAdmin ? safeCount(collection(db, 'moderationActions')) : Promise.resolve(null),
  ]);

  const pendingReports =
    pendingSubmitted !== null || pendingQueued !== null
      ? (pendingSubmitted ?? 0) + (pendingQueued ?? 0)
      : null;

  return {
    totalUsers,
    totalPosts,
    totalStories,
    totalReports,
    pendingReports,
    totalCalls,
    openTickets,
    totalAnnouncements,
    totalAuditLogs,
  };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
export async function fetchUsersPage(params: {
  cursor?: QueryDocumentSnapshot | null;
  pageSize?: number;
  statusFilter?: AccountStatus | 'all';
} = {}): Promise<PaginatedResult<AdminUserRecord>> {
  const pageSize = params.pageSize ?? ADMIN_LIMITS.PAGE_SIZE;
  const path = 'users';
  try {
    const constraints = [
      ...(params.statusFilter && params.statusFilter !== 'all' && params.statusFilter !== 'active'
        ? [where('accountStatus', '==', params.statusFilter)]
        : []),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(pageSize + 1),
    ];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map(mapUserDoc),
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    // Fallback without composite orderBy if index missing
    try {
      const fallbackSnap = await getDocs(query(collection(db, path), limit(pageSize)));
      return {
        items: fallbackSnap.docs
          .map(mapUserDoc)
          .sort((a, b) => b.createdAtMs - a.createdAtMs),
        cursor: null,
        hasMore: false,
      };
    } catch (innerError) {
      recordRuntimeError('firestore', innerError);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function fetchUserPrivateEmail(uid: string): Promise<string | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!snap.exists()) return null;
    const email = (snap.data() as Record<string, unknown>).email;
    return typeof email === 'string' && email ? email : null;
  } catch {
    return null;
  }
}

export async function fetchUserPostsForAdmin(uid: string): Promise<AdminPostRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'posts'), where('authorUid', '==', uid), limit(20)),
    );
    return snap.docs.map(mapPostDoc).sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    recordRuntimeError('firestore', error);
    return [];
  }
}

export async function updateUserModerationStatus(params: {
  actor: AdminActor;
  targetUid: string;
  accountStatus: AccountStatus;
  reason: string;
  suspendDays?: number;
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  const cleanReason = sanitizeAdminText(params.reason, ADMIN_LIMITS.REASON_MAX) || 'Status updated by admin';
  try {
    const batch = writeBatch(db);
    const updates: Record<string, unknown> = {
      accountStatus: params.accountStatus,
      moderationReason: cleanReason,
      updatedAt: serverTimestamp(),
    };
    if (params.accountStatus === 'suspended' && params.suspendDays && params.suspendDays > 0) {
      updates.suspendedUntil = Timestamp.fromMillis(
        Date.now() + params.suspendDays * 86_400_000,
      );
    } else if (params.accountStatus !== 'suspended') {
      updates.suspendedUntil = deleteField();
    }
    batch.update(doc(db, 'users', params.targetUid), updates);
    addAuditLogToBatch(batch, params.actor, {
      action: `user_${params.accountStatus}`,
      targetType: 'user',
      targetId: params.targetUid,
      details: `${cleanReason}${params.suspendDays ? ` (${params.suspendDays}d)` : ''}`,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function issueUserWarning(params: {
  actor: AdminActor;
  targetUid: string;
  reason: string;
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  const cleanReason = sanitizeAdminText(params.reason, ADMIN_LIMITS.REASON_MAX) || 'Community guidelines warning';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.targetUid), {
      warningCount: increment(1),
      moderationReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: 'user_warning_issued',
      targetType: 'user',
      targetId: params.targetUid,
      details: cleanReason,
      result: 'warning',
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserAccountRecord(params: {
  actor: AdminActor;
  targetUid: string;
  reason: string;
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  const cleanReason = sanitizeAdminText(params.reason, ADMIN_LIMITS.REASON_MAX) || 'Account deleted by Super Admin';
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', params.targetUid));
    addAuditLogToBatch(batch, params.actor, {
      action: 'user_account_deleted',
      targetType: 'user',
      targetId: params.targetUid,
      details: cleanReason,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Posts, Stories, Comments
// ---------------------------------------------------------------------------
export async function fetchPostsPage(params: {
  cursor?: QueryDocumentSnapshot | null;
  pageSize?: number;
} = {}): Promise<PaginatedResult<AdminPostRecord>> {
  const pageSize = params.pageSize ?? ADMIN_LIMITS.PAGE_SIZE;
  const path = 'posts';
  try {
    const constraints = [
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(pageSize + 1),
    ];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map(mapPostDoc),
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, path), limit(pageSize)));
      return {
        items: snap.docs.map(mapPostDoc).sort((a, b) => b.createdAtMs - a.createdAtMs),
        cursor: null,
        hasMore: false,
      };
    } catch (innerError) {
      recordRuntimeError('firestore', innerError);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function moderatePostVisibility(params: {
  actor: AdminActor;
  postId: string;
  moderationStatus: 'active' | 'removed';
  reason: string;
}): Promise<void> {
  const path = `posts/${params.postId}`;
  const cleanReason =
    sanitizeAdminText(params.reason, ADMIN_LIMITS.CONTENT_MOD_REASON_MAX) ||
    (params.moderationStatus === 'removed' ? 'Removed for policy review' : 'Restored by moderator');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'posts', params.postId), {
      moderationStatus: params.moderationStatus,
      moderatedAt: serverTimestamp(),
      moderatedByUid: params.actor.uid,
      moderationReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: params.moderationStatus === 'removed' ? 'post_removed' : 'post_restored',
      targetType: 'post',
      targetId: params.postId,
      details: cleanReason,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePostPermanently(params: {
  actor: AdminActor;
  postId: string;
  reason: string;
}): Promise<void> {
  const path = `posts/${params.postId}`;
  const cleanReason = sanitizeAdminText(params.reason, ADMIN_LIMITS.CONTENT_MOD_REASON_MAX) || 'Deleted by admin';
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', params.postId));
    addAuditLogToBatch(batch, params.actor, {
      action: 'post_deleted_permanent',
      targetType: 'post',
      targetId: params.postId,
      details: cleanReason,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchStoriesPage(params: {
  cursor?: QueryDocumentSnapshot | null;
  pageSize?: number;
} = {}): Promise<PaginatedResult<AdminStoryRecord>> {
  const pageSize = params.pageSize ?? ADMIN_LIMITS.PAGE_SIZE;
  const path = 'statuses';
  try {
    const constraints = [
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(pageSize + 1),
    ];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map(mapStoryDoc),
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, path), limit(pageSize)));
      return {
        items: snap.docs.map(mapStoryDoc).sort((a, b) => b.createdAtMs - a.createdAtMs),
        cursor: null,
        hasMore: false,
      };
    } catch (innerError) {
      recordRuntimeError('firestore', innerError);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function moderateStoryVisibility(params: {
  actor: AdminActor;
  storyId: string;
  moderationStatus: 'active' | 'removed';
  reason: string;
}): Promise<void> {
  const path = `statuses/${params.storyId}`;
  const cleanReason =
    sanitizeAdminText(params.reason, ADMIN_LIMITS.CONTENT_MOD_REASON_MAX) ||
    (params.moderationStatus === 'removed' ? 'Story removed by moderator' : 'Story restored');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'statuses', params.storyId), {
      moderationStatus: params.moderationStatus,
      moderatedAt: serverTimestamp(),
      moderatedByUid: params.actor.uid,
      moderationReason: cleanReason,
    });
    addAuditLogToBatch(batch, params.actor, {
      action: params.moderationStatus === 'removed' ? 'story_removed' : 'story_restored',
      targetType: 'story',
      targetId: params.storyId,
      details: cleanReason,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchRecentCommentsFromPosts(maxPosts = 15): Promise<AdminCommentRecord[]> {
  // Fetch bounded recent posts with commentsCount > 0 (avoids unbounded collectionGroup scans).
  try {
    const postsPage = await fetchPostsPage({ pageSize: maxPosts });
    const withComments = postsPage.items.filter((p) => p.commentsCount > 0);
    const lists = await Promise.all(
      withComments.map(async (post) => {
        try {
          const snap = await getDocs(
            query(collection(db, 'posts', post.id, 'comments'), limit(15)),
          );
          return snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: String(data.id || d.id),
              postId: post.id,
              postAuthorName: post.authorName,
              postCaptionSnippet: post.caption.slice(0, 60),
              authorUid: String(data.authorUid || ''),
              authorName: String(data.authorName || 'Member'),
              authorUsername:
                typeof data.authorUsername === 'string' ? data.authorUsername : undefined,
              authorInitials: String(data.authorInitials || 'ML'),
              avatarColor: String(data.avatarColor || '#6C4CF1'),
              text: String(data.text || ''),
              createdAtMs: toMillis(data.createdAt),
            } satisfies AdminCommentRecord;
          });
        } catch {
          return [] as AdminCommentRecord[];
        }
      }),
    );
    return lists.flat().sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    recordRuntimeError('firestore', error);
    return [];
  }
}

export async function deleteCommentAsModerator(params: {
  actor: AdminActor;
  postId: string;
  commentId: string;
  reason: string;
}): Promise<void> {
  const path = `posts/${params.postId}/comments/${params.commentId}`;
  const cleanReason =
    sanitizeAdminText(params.reason, ADMIN_LIMITS.CONTENT_MOD_REASON_MAX) || 'Comment removed by moderator';
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', params.postId, 'comments', params.commentId));
    batch.update(doc(db, 'posts', params.postId), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: 'comment_removed',
      targetType: 'comment',
      targetId: `${params.postId}/${params.commentId}`,
      details: cleanReason,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Reports & Moderation
// ---------------------------------------------------------------------------
export async function fetchReportsPage(params: {
  cursor?: QueryDocumentSnapshot | null;
  pageSize?: number;
} = {}): Promise<PaginatedResult<AdminReportRecord>> {
  const pageSize = params.pageSize ?? ADMIN_LIMITS.PAGE_SIZE;
  const path = 'safetyReports';
  try {
    const constraints = [
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(pageSize + 1),
    ];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map(mapReportDoc),
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, path), limit(pageSize)));
      return {
        items: snap.docs.map(mapReportDoc).sort((a, b) => b.createdAtMs - a.createdAtMs),
        cursor: null,
        hasMore: false,
      };
    } catch (innerError) {
      recordRuntimeError('firestore', innerError);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function updateSafetyReportModeration(params: {
  actor: AdminActor;
  reportId: string;
  status: Exclude<ReportStatus, 'submitted'>;
  decision: string;
  internalNotes: string;
}): Promise<void> {
  const path = `safetyReports/${params.reportId}`;
  const cleanDecision = sanitizeAdminText(params.decision, ADMIN_LIMITS.DECISION_MAX);
  const cleanNotes = sanitizeAdminMultiline(params.internalNotes, ADMIN_LIMITS.INTERNAL_NOTES_MAX);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'safetyReports', params.reportId), {
      status: params.status,
      assignedModeratorUid: params.actor.uid,
      decision: cleanDecision,
      internalNotes: cleanNotes,
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: `report_${params.status}`,
      targetType: 'report',
      targetId: params.reportId,
      details: cleanDecision || `Marked as ${params.status}`,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Communication & Calls Statistics (NO private message contents read)
// ---------------------------------------------------------------------------
export async function fetchCallSessionsSample(maxCount = 200): Promise<AdminCallRecord[]> {
  const path = 'calls';
  try {
    const snap = await getDocs(query(collection(db, path), limit(maxCount)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const mode: 'voice' | 'video' = data.mode === 'video' ? 'video' : 'voice';
      const stRaw = String(data.status || 'ended');
      const status: AdminCallRecord['status'] =
        stRaw === 'ringing' || stRaw === 'connected' || stRaw === 'declined' ? stRaw : 'ended';
      return {
        id: d.id,
        mode,
        status,
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    recordRuntimeError('firestore', error);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Support Tickets & Ban Appeals
// ---------------------------------------------------------------------------
export async function submitSupportTicket(params: {
  userUid: string;
  userName: string;
  userEmail: string;
  category: SupportCategory;
  subject: string;
  message: string;
}): Promise<string> {
  const ticketId = makeId('tkt');
  const path = `supportTickets/${ticketId}`;
  try {
    await setDoc(doc(db, 'supportTickets', ticketId), {
      id: ticketId,
      userUid: params.userUid,
      userName: sanitizeAdminText(params.userName, ADMIN_LIMITS.DISPLAY_NAME_MAX) || 'Member',
      userEmail: sanitizeAdminText(params.userEmail, ADMIN_LIMITS.EMAIL_MAX),
      category: params.category,
      subject: sanitizeAdminText(params.subject, ADMIN_LIMITS.TICKET_SUBJECT_MAX) || 'Support request',
      message: sanitizeAdminMultiline(params.message, ADMIN_LIMITS.TICKET_MESSAGE_MAX),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ticketId;
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSupportTickets(maxCount = 50): Promise<SupportTicketRecord[]> {
  const path = 'supportTickets';
  try {
    const snap = await getDocs(query(collection(db, path), limit(maxCount)));
    return snap.docs.map(mapTicketDoc).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateSupportTicketStatus(params: {
  actor: AdminActor;
  ticketId: string;
  status: SupportStatus;
  resolutionNote: string;
}): Promise<void> {
  const path = `supportTickets/${params.ticketId}`;
  const note = sanitizeAdminMultiline(params.resolutionNote, ADMIN_LIMITS.RESOLUTION_NOTE_MAX);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'supportTickets', params.ticketId), {
      status: params.status,
      assignedToUid: params.actor.uid,
      resolutionNote: note,
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: `ticket_${params.status}`,
      targetType: 'support_ticket',
      targetId: params.ticketId,
      details: note || `Support ticket marked ${params.status}`,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Announcements / Notifications Management
// ---------------------------------------------------------------------------
export async function fetchAnnouncements(maxCount = 50): Promise<AdminAnnouncementRecord[]> {
  const path = 'adminAnnouncements';
  try {
    const snap = await getDocs(query(collection(db, path), limit(maxCount)));
    return snap.docs.map(mapAnnouncementDoc).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnouncement(params: {
  actor: AdminActor;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  status: AnnouncementStatus;
  priority: AnnouncementPriority;
}): Promise<string> {
  const id = makeId('ann');
  const path = `adminAnnouncements/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'adminAnnouncements', id), {
      id,
      createdByUid: params.actor.uid,
      title: sanitizeAdminText(params.title, ADMIN_LIMITS.ANNOUNCEMENT_TITLE_MAX),
      body: sanitizeAdminMultiline(params.body, ADMIN_LIMITS.ANNOUNCEMENT_BODY_MAX),
      audience: params.audience,
      status: params.status,
      priority: params.priority,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: 'announcement_created',
      targetType: 'announcement',
      targetId: id,
      details: `${params.title} (${params.audience}, ${params.status})`,
    });
    await batch.commit();
    return id;
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnnouncementStatus(params: {
  actor: AdminActor;
  id: string;
  status: AnnouncementStatus;
}): Promise<void> {
  const path = `adminAnnouncements/${params.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'adminAnnouncements', params.id), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    addAuditLogToBatch(batch, params.actor, {
      action: `announcement_${params.status}`,
      targetType: 'announcement',
      targetId: params.id,
      details: `Announcement set to ${params.status}`,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncementRecord(actor: AdminActor, id: string): Promise<void> {
  const path = `adminAnnouncements/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'adminAnnouncements', id));
    addAuditLogToBatch(batch, actor, {
      action: 'announcement_deleted',
      targetType: 'announcement',
      targetId: id,
      details: 'Announcement removed by admin',
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Roles Management (Super Admin only)
// ---------------------------------------------------------------------------
export async function fetchAdminRoles(): Promise<AdminRoleEntry[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const roleRaw = String(data.role || 'moderator');
      const role: AdminRole =
        roleRaw === 'super_admin' || roleRaw === 'admin' || roleRaw === 'support_agent'
          ? roleRaw
          : 'moderator';
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        displayName: String(data.displayName || 'Staff'),
        role,
        active: data.active === true,
        permissions: Array.isArray(data.permissions) ? data.permissions.map(String) : [],
        assignedByUid: String(data.assignedByUid || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertAdminRole(params: {
  actor: AdminActor;
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  isNew: boolean;
}): Promise<void> {
  const path = `admins/${params.uid}`;
  const cleanEmail = sanitizeAdminText(params.email, ADMIN_LIMITS.EMAIL_MAX);
  const cleanName = sanitizeAdminText(params.displayName, ADMIN_LIMITS.DISPLAY_NAME_MAX) || 'Staff';
  const permissions = getRoleCapabilities(params.role).slice(0, 20);
  try {
    const batch = writeBatch(db);
    if (params.isNew) {
      batch.set(doc(db, 'admins', params.uid), {
        uid: params.uid,
        email: cleanEmail,
        displayName: cleanName,
        role: params.role,
        active: params.active,
        permissions,
        assignedByUid: params.actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'admins', params.uid), {
        email: cleanEmail,
        displayName: cleanName,
        role: params.role,
        active: params.active,
        permissions,
        assignedByUid: params.actor.uid,
        updatedAt: serverTimestamp(),
      });
    }
    addAuditLogToBatch(batch, params.actor, {
      action: params.isNew ? 'admin_role_assigned' : 'admin_role_updated',
      targetType: 'admin',
      targetId: params.uid,
      details: `${cleanEmail} → ${params.role} (${params.active ? 'active' : 'disabled'})`,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAdminRole(actor: AdminActor, uid: string, email: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
    await logAdminEvent(actor, {
      action: 'admin_role_removed',
      targetType: 'admin',
      targetId: uid,
      details: `Removed staff access for ${email || uid}`,
    });
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Audit Logs
// ---------------------------------------------------------------------------
export async function fetchAuditLogsPage(params: {
  cursor?: QueryDocumentSnapshot | null;
  pageSize?: number;
} = {}): Promise<PaginatedResult<AdminAuditLogRecord>> {
  const pageSize = params.pageSize ?? 40;
  const path = 'moderationActions';
  try {
    const constraints = [
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(pageSize + 1),
    ];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map(mapAuditDoc),
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, path), limit(pageSize)));
      return {
        items: snap.docs.map(mapAuditDoc).sort((a, b) => b.createdAtMs - a.createdAtMs),
        cursor: null,
        hasMore: false,
      };
    } catch (innerError) {
      recordRuntimeError('firestore', innerError);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

// ---------------------------------------------------------------------------
// System Settings (/systemSettings/appConfig)
// ---------------------------------------------------------------------------
export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsRecord = {
  id: 'appConfig',
  maintenanceMode: false,
  allowNewRegistrations: true,
  allowPublicPosts: true,
  allowStories: true,
  allowVoiceVideoCalls: true,
  reportAutoReviewThreshold: 5,
  supportEmail: '',
  announcementBanner: '',
  updatedByUid: '',
  updatedAtMs: 0,
};

export async function fetchSystemSettings(): Promise<SystemSettingsRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'systemSettings', 'appConfig'));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      id: 'appConfig',
      maintenanceMode: Boolean(d.maintenanceMode),
      allowNewRegistrations: d.allowNewRegistrations !== false,
      allowPublicPosts: d.allowPublicPosts !== false,
      allowStories: d.allowStories !== false,
      allowVoiceVideoCalls: d.allowVoiceVideoCalls !== false,
      reportAutoReviewThreshold:
        typeof d.reportAutoReviewThreshold === 'number' ? d.reportAutoReviewThreshold : 5,
      supportEmail: typeof d.supportEmail === 'string' ? d.supportEmail : '',
      announcementBanner: typeof d.announcementBanner === 'string' ? d.announcementBanner : '',
      updatedByUid: String(d.updatedByUid || ''),
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function saveSystemSettings(
  actor: AdminActor,
  next: Omit<SystemSettingsRecord, 'id' | 'updatedByUid' | 'updatedAtMs'>,
  existsAlready: boolean,
): Promise<void> {
  const path = 'systemSettings/appConfig';
  const payload = {
    maintenanceMode: next.maintenanceMode,
    allowNewRegistrations: next.allowNewRegistrations,
    allowPublicPosts: next.allowPublicPosts,
    allowStories: next.allowStories,
    allowVoiceVideoCalls: next.allowVoiceVideoCalls,
    reportAutoReviewThreshold: Math.max(1, Math.min(100, Math.round(next.reportAutoReviewThreshold))),
    supportEmail: sanitizeAdminText(next.supportEmail, ADMIN_LIMITS.EMAIL_MAX),
    announcementBanner: sanitizeAdminText(next.announcementBanner, ADMIN_LIMITS.BANNER_MAX),
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    if (existsAlready) {
      batch.update(doc(db, 'systemSettings', 'appConfig'), payload);
    } else {
      batch.set(doc(db, 'systemSettings', 'appConfig'), { id: 'appConfig', ...payload });
    }
    addAuditLogToBatch(batch, actor, {
      action: 'system_settings_updated',
      targetType: 'settings',
      targetId: 'appConfig',
      details: `maintenance=${next.maintenanceMode}, reg=${next.allowNewRegistrations}, calls=${next.allowVoiceVideoCalls}`,
    });
    await batch.commit();
  } catch (error) {
    recordRuntimeError('firestore', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// System Health Probe (real Firestore latency + /api/health check, zero secrets)
// ---------------------------------------------------------------------------
export interface SystemHealthSnapshot {
  firestoreConnected: boolean;
  firestoreLatencyMs: number | null;
  firestoreError?: string;
  apiHealthy: boolean | null;
  wsSupported: boolean | null;
  activeCallChannels: number | null;
  activeRelayChannels: number | null;
  pushConfigured: boolean | null;
  runtimeErrorsCount: number;
  checkedAtMs: number;
}

export async function runSystemHealthCheck(): Promise<SystemHealthSnapshot> {
  const checkedAtMs = Date.now();
  let firestoreConnected = false;
  let firestoreLatencyMs: number | null = null;
  let firestoreError: string | undefined;

  const t0 = performance.now();
  try {
    await getDoc(doc(db, 'systemSettings', 'appConfig'));
    firestoreLatencyMs = Math.round(performance.now() - t0);
    firestoreConnected = true;
  } catch (err) {
    firestoreLatencyMs = Math.round(performance.now() - t0);
    firestoreError = err instanceof Error ? err.message : 'Unable to reach Firestore';
    firestoreConnected = false;
  }

  let apiHealthy: boolean | null = null;
  let wsSupported: boolean | null = null;
  let activeCallChannels: number | null = null;
  let activeRelayChannels: number | null = null;
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean;
        wsSupported?: boolean;
        activeChannels?: number;
        activeRelays?: number;
      };
      apiHealthy = Boolean(json.ok);
      wsSupported = typeof json.wsSupported === 'boolean' ? json.wsSupported : null;
      activeCallChannels = typeof json.activeChannels === 'number' ? json.activeChannels : null;
      activeRelayChannels = typeof json.activeRelays === 'number' ? json.activeRelays : null;
    } else {
      apiHealthy = false;
    }
  } catch {
    apiHealthy = false;
  }

  let pushConfigured: boolean | null = null;
  try {
    const res = await fetch('/api/push', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as { configured?: boolean };
      pushConfigured = typeof json.configured === 'boolean' ? json.configured : null;
    }
  } catch {
    pushConfigured = null;
  }

  return {
    firestoreConnected,
    firestoreLatencyMs,
    firestoreError,
    apiHealthy,
    wsSupported,
    activeCallChannels,
    activeRelayChannels,
    pushConfigured,
    runtimeErrorsCount: runtimeErrors.length,
    checkedAtMs,
  };
}

// Re-export harmless unused helper reference check
export { updateDoc };
