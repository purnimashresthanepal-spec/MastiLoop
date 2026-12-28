import React, { useCallback, useEffect, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  BellRing,
  Clock,
  FileText,
  Flag,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  MessageSquare,
  Moon,
  PhoneCall,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { AuthAccountInfo } from '../../types';
import {
  fetchAdminRoles,
  fetchAnnouncements,
  fetchAuditLogsPage,
  fetchCallSessionsSample,
  fetchOverviewCounts,
  fetchPostsPage,
  fetchRecentCommentsFromPosts,
  fetchReportsPage,
  fetchStoriesPage,
  fetchSupportTickets,
  fetchSystemSettings,
  fetchUsersPage,
  logAdminEvent,
  recordRuntimeError,
  resolveAdminActor,
  type AdminActor,
  type AdminAnnouncementRecord,
  type AdminAuditLogRecord,
  type AdminCallRecord,
  type AdminCommentRecord,
  type AdminOverviewCounts,
  type AdminPostRecord,
  type AdminReportRecord,
  type AdminRoleEntry,
  type AdminStoryRecord,
  type AdminUserRecord,
  type SupportTicketRecord,
  type SystemSettingsRecord,
} from '../../services/adminService';
import {
  ADMIN_ROLE_LABELS,
  canAccessSection,
  getAccessibleNavItems,
  type AdminSectionId,
} from '../../utils/adminLogic';
import { AdminOverviewSection } from './AdminOverviewSection';
import { AdminUsersSection } from './AdminUsersSection';
import { AdminContentSection } from './AdminContentSection';
import { AdminReportsSection } from './AdminReportsSection';
import { AdminAnalyticsSection } from './AdminAnalyticsSection';
import { AdminCommsStatsSection } from './AdminCommsStatsSection';
import { AdminSupportSection } from './AdminSupportSection';
import { AdminNotificationsSection } from './AdminNotificationsSection';
import { AdminRolesSection } from './AdminRolesSection';
import { AdminAuditLogsSection } from './AdminAuditLogsSection';
import { AdminSystemHealthSection } from './AdminSystemHealthSection';
import { AdminSettingsSection } from './AdminSettingsSection';

const SECTION_ICONS: Record<AdminSectionId, React.ElementType> = {
  overview: LayoutDashboard,
  users: Users,
  content: FileText,
  reports: Flag,
  comments: MessageSquare,
  stories: Clock,
  analytics: BarChart3,
  comms: PhoneCall,
  support: LifeBuoy,
  notifications: BellRing,
  admins: Shield,
  logs: ScrollText,
  health: Activity,
  settings: Settings,
};

interface AdminDashboardProps {
  authUser: AuthAccountInfo | null;
  authReady: boolean;
  onExit: () => void;
  onGoogleSignIn?: () => Promise<void>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  authUser,
  authReady,
  onExit,
  onGoogleSignIn,
}) => {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('mastiloop_admin_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [actor, setActor] = useState<AdminActor | null>(null);
  const [checkingRole, setCheckingRole] = useState(true);
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'warning' | 'error' } | null>(null);

  // Real Firestore state
  const [counts, setCounts] = useState<AdminOverviewCounts | null>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [usersCursor, setUsersCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [usersHasMore, setUsersHasMore] = useState(false);

  const [posts, setPosts] = useState<AdminPostRecord[]>([]);
  const [postsCursor, setPostsCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [postsHasMore, setPostsHasMore] = useState(false);

  const [stories, setStories] = useState<AdminStoryRecord[]>([]);
  const [storiesCursor, setStoriesCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [storiesHasMore, setStoriesHasMore] = useState(false);

  const [comments, setComments] = useState<AdminCommentRecord[]>([]);

  const [reports, setReports] = useState<AdminReportRecord[]>([]);
  const [reportsCursor, setReportsCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [reportsHasMore, setReportsHasMore] = useState(false);

  const [calls, setCalls] = useState<AdminCallRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncementRecord[]>([]);
  const [admins, setAdmins] = useState<AdminRoleEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [logsCursor, setLogsCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [logsHasMore, setLogsHasMore] = useState(false);
  const [systemSettings, setSystemSettings] = useState<SystemSettingsRecord | null>(null);

  const [loading, setLoading] = useState(false);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'warning' | 'error' = 'success') => {
      setToast({ message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 3600);
    },
    [],
  );

  // Capture session errors for System Health
  useEffect(() => {
    const onError = (e: ErrorEvent) => recordRuntimeError('window', e.message);
    const onRejection = (e: PromiseRejectionEvent) => recordRuntimeError('promise', e.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('mastiloop_admin_theme', dark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [dark]);

  // Verify RBAC role from Firestore
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    setCheckingRole(true);
    void resolveAdminActor(authUser)
      .then((resolved) => {
        if (!active) return;
        setActor(resolved);
        if (resolved) {
          void logAdminEvent(resolved, {
            action: 'admin_dashboard_opened',
            targetType: 'session',
            targetId: resolved.uid,
            details: `Opened Admin Dashboard as ${resolved.role}`,
          });
        }
      })
      .finally(() => {
        if (active) setCheckingRole(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, authUser]);

  const loadAll = useCallback(async (currentActor: AdminActor) => {
    setLoading(true);
    const r = currentActor.role;
    const isMod = r === 'super_admin' || r === 'admin' || r === 'moderator';
    const isAdmin = r === 'super_admin' || r === 'admin';
    const isSupport = r === 'super_admin' || r === 'admin' || r === 'support_agent';
    const isSuper = r === 'super_admin';

    try {
      const [
        countsRes,
        usersRes,
        postsRes,
        storiesRes,
        commentsRes,
        reportsRes,
        callsRes,
        ticketsRes,
        annRes,
        adminsRes,
        logsRes,
        settingsRes,
      ] = await Promise.all([
        fetchOverviewCounts(r),
        isMod ? fetchUsersPage({ pageSize: 30 }) : Promise.resolve({ items: [], cursor: null, hasMore: false }),
        isMod ? fetchPostsPage({ pageSize: 25 }) : Promise.resolve({ items: [], cursor: null, hasMore: false }),
        isMod ? fetchStoriesPage({ pageSize: 25 }) : Promise.resolve({ items: [], cursor: null, hasMore: false }),
        isMod ? fetchRecentCommentsFromPosts(15) : Promise.resolve([]),
        isMod ? fetchReportsPage({ pageSize: 25 }) : Promise.resolve({ items: [], cursor: null, hasMore: false }),
        isAdmin ? fetchCallSessionsSample(200) : Promise.resolve([]),
        isSupport ? fetchSupportTickets(60) : Promise.resolve([]),
        isAdmin ? fetchAnnouncements(50) : Promise.resolve([]),
        isSuper ? fetchAdminRoles() : Promise.resolve([]),
        isAdmin ? fetchAuditLogsPage({ pageSize: 40 }) : Promise.resolve({ items: [], cursor: null, hasMore: false }),
        fetchSystemSettings(),
      ]);

      setCounts(countsRes);
      setUsers(usersRes.items);
      setUsersCursor(usersRes.cursor);
      setUsersHasMore(usersRes.hasMore);
      setPosts(postsRes.items);
      setPostsCursor(postsRes.cursor);
      setPostsHasMore(postsRes.hasMore);
      setStories(storiesRes.items);
      setStoriesCursor(storiesRes.cursor);
      setStoriesHasMore(storiesRes.hasMore);
      setComments(commentsRes);
      setReports(reportsRes.items);
      setReportsCursor(reportsRes.cursor);
      setReportsHasMore(reportsRes.hasMore);
      setCalls(callsRes);
      setTickets(ticketsRes);
      setAnnouncements(annRes);
      setAdmins(adminsRes);
      setAuditLogs(logsRes.items);
      setLogsCursor(logsRes.cursor);
      setLogsHasMore(logsRes.hasMore);
      setSystemSettings(settingsRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (actor) {
      void loadAll(actor);
    }
  }, [actor, loadAll]);

  // Pagination handlers
  const handleLoadMoreUsers = async () => {
    if (!usersCursor) return;
    const next = await fetchUsersPage({ cursor: usersCursor, pageSize: 25 });
    setUsers((prev) => [...prev, ...next.items]);
    setUsersCursor(next.cursor);
    setUsersHasMore(next.hasMore);
  };

  const handleLoadMorePosts = async () => {
    if (!postsCursor) return;
    const next = await fetchPostsPage({ cursor: postsCursor, pageSize: 25 });
    setPosts((prev) => [...prev, ...next.items]);
    setPostsCursor(next.cursor);
    setPostsHasMore(next.hasMore);
  };

  const handleLoadMoreStories = async () => {
    if (!storiesCursor) return;
    const next = await fetchStoriesPage({ cursor: storiesCursor, pageSize: 25 });
    setStories((prev) => [...prev, ...next.items]);
    setStoriesCursor(next.cursor);
    setStoriesHasMore(next.hasMore);
  };

  const handleLoadMoreReports = async () => {
    if (!reportsCursor) return;
    const next = await fetchReportsPage({ cursor: reportsCursor, pageSize: 25 });
    setReports((prev) => [...prev, ...next.items]);
    setReportsCursor(next.cursor);
    setReportsHasMore(next.hasMore);
  };

  const handleLoadMoreLogs = async () => {
    if (!logsCursor) return;
    const next = await fetchAuditLogsPage({ cursor: logsCursor, pageSize: 40 });
    setAuditLogs((prev) => [...prev, ...next.items]);
    setLogsCursor(next.cursor);
    setLogsHasMore(next.hasMore);
  };

  const bgCls = dark ? 'bg-[#0B0C11] text-white' : 'bg-[#F4F6FB] text-slate-900';
  const railCls = dark
    ? 'border-white/10 bg-[#11121A] text-white'
    : 'keep-light-surface border-slate-200 bg-white text-slate-900';
  const topCls = dark
    ? 'border-white/10 bg-[#11121A]/95 text-white'
    : 'keep-light-surface border-slate-200 bg-white/95 text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-600';

  if (!authReady || checkingRole) {
    return (
      <div
        data-admin-theme={dark ? 'dark' : 'light'}
        className={`flex min-h-dvh items-center justify-center p-6 ${bgCls}`}
      >
        <div className="text-center space-y-3">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-3 border-[#6C4CF1]/25 border-t-[#6C4CF1]" />
          <p className={`text-sm font-medium ${mutedCls}`}>Verifying staff permissions…</p>
        </div>
      </div>
    );
  }

  if (!authUser || !actor) {
    return (
      <div
        data-admin-theme={dark ? 'dark' : 'light'}
        className={`flex min-h-dvh items-center justify-center p-6 ${bgCls}`}
      >
        <div
          className={`w-full max-w-md rounded-3xl border p-8 text-center shadow-xl ${
            dark ? 'border-white/10 bg-[#14151D]' : 'border-slate-200 bg-white'
          }`}
        >
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
            <ShieldAlert className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-semibold">Admin Access Restricted</h1>
          <p className={`mt-2 text-sm leading-relaxed ${mutedCls}`}>
            {authUser
              ? `Your account (${authUser.email || authUser.uid}) does not have verified staff privileges in MastiLoop.`
              : 'Sign in with a verified staff Google account to access the MastiLoop Admin Dashboard.'}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {!authUser && onGoogleSignIn && (
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                className="rounded-xl bg-[#6C4CF1] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5A3BD9]"
              >
                Sign in with Google
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-5 py-2.5 text-sm font-semibold ${
                dark ? 'border-white/15 hover:bg-white/10' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to MastiLoop
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = getAccessibleNavItems(actor.role);
  const currentSectionAllowed = canAccessSection(actor.role, activeSection);
  const resolvedSection: AdminSectionId = currentSectionAllowed ? activeSection : 'overview';
  const activeNavMeta = navItems.find((i) => i.id === resolvedSection) ?? navItems[0];

  const groupedNav = navItems.reduce<Record<string, typeof navItems>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  const notifBadgeCount = (counts?.pendingReports ?? 0) + (counts?.openTickets ?? 0);

  const navigateTo = (id: AdminSectionId) => {
    if (canAccessSection(actor.role, id)) {
      setActiveSection(id);
      setMobileNavOpen(false);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-5 py-4">
        <div>
          <p className="font-display text-base font-bold tracking-tight">MastiLoop</p>
          <p className={`text-[11px] font-medium ${mutedCls}`}>Admin Console</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {Object.entries(groupedNav).map(([group, items]) => (
          <div key={group}>
            <p className={`mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider ${mutedCls}`}>
              {group}
            </p>
            <ul className="space-y-0.5">
              {items.map((item) => {
                const Icon = SECTION_ICONS[item.id];
                const isActive = resolvedSection === item.id;
                const badge =
                  item.id === 'reports' && (counts?.pendingReports ?? 0) > 0
                    ? counts?.pendingReports
                    : item.id === 'support' && (counts?.openTickets ?? 0) > 0
                      ? counts?.openTickets
                      : null;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#6C4CF1] text-white shadow-sm'
                          : dark
                            ? 'text-slate-300 hover:bg-white/5 hover:text-white'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge ? (
                        <span
                          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums ${
                            isActive ? 'bg-white/25 text-white' : 'bg-amber-500/20 text-amber-500'
                          }`}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={`border-t p-3 ${dark ? 'border-white/10' : 'border-slate-200'}`}>
        <button
          type="button"
          onClick={onExit}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            dark
              ? 'border-white/12 text-slate-200 hover:bg-white/5'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to MastiLoop
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-admin-theme={dark ? 'dark' : 'light'}
      className={`flex min-h-dvh w-full ${bgCls}`}
      data-testid="admin-dashboard-root"
    >
      {/* Desktop Sidebar */}
      <aside className={`sticky top-0 hidden h-dvh w-64 shrink-0 border-r lg:block ${railCls}`}>
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[70] flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className={`relative z-10 h-dvh w-68 border-r shadow-2xl ${railCls}`}>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={`sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b px-4 backdrop-blur-md sm:px-6 ${topCls}`}>
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl lg:hidden ${
                dark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold sm:text-lg">
                {activeNavMeta?.label || 'Overview'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden md:block">
              <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Global search…"
                className={`h-9 w-56 rounded-xl border pl-9 pr-3 text-xs focus:border-[#6C4CF1] focus:outline-none ${
                  dark
                    ? 'border-white/12 bg-[#0E0F15] text-white placeholder:text-slate-500'
                    : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400'
                }`}
              />
            </div>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle light or dark mode"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                dark ? 'border-white/12 hover:bg-white/10' : 'border-slate-200 hover:bg-slate-100'
              }`}
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>

            <button
              type="button"
              onClick={() =>
                navigateTo(
                  (counts?.pendingReports ?? 0) > 0 && canAccessSection(actor.role, 'reports')
                    ? 'reports'
                    : canAccessSection(actor.role, 'support')
                      ? 'support'
                      : 'overview',
                )
              }
              aria-label="Notifications"
              className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                dark ? 'border-white/12 hover:bg-white/10' : 'border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Bell className="h-4 w-4" />
              {notifBadgeCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                  {notifBadgeCount > 99 ? '99+' : notifBadgeCount}
                </span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors ${
                  dark ? 'border-white/12 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#6C4CF1] text-[10px] font-bold text-white">
                  {actor.displayName.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden sm:block">
                  <span className="block max-w-[110px] truncate font-semibold">{actor.displayName}</span>
                  <span className={`block text-[10px] ${mutedCls}`}>{ADMIN_ROLE_LABELS[actor.role]}</span>
                </span>
              </button>
              {profileMenuOpen && (
                <div
                  className={`absolute right-0 mt-2 w-56 rounded-2xl border p-3 text-xs shadow-xl ${
                    dark ? 'border-white/10 bg-[#171822]' : 'border-slate-200 bg-white'
                  }`}
                >
                  <p className="font-semibold">{actor.displayName}</p>
                  <p className={`truncate ${mutedCls}`}>{actor.email}</p>
                  <p className="mt-1 inline-flex rounded-full bg-[#6C4CF1]/15 px-2 py-0.5 text-[10px] font-semibold text-[#6C4CF1]">
                    {ADMIN_ROLE_LABELS[actor.role]}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onExit();
                    }}
                    className={`mt-3 flex w-full items-center gap-1.5 rounded-xl border px-3 py-2 font-semibold ${
                      dark ? 'border-white/10 hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Return to app
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {resolvedSection === 'overview' && (
            <AdminOverviewSection
              counts={counts}
              usersSample={users}
              postsSample={posts}
              reportsSample={reports}
              callsSample={calls}
              auditLogsSample={auditLogs}
              loading={loading}
              dark={dark}
              onNavigate={navigateTo}
            />
          )}

          {resolvedSection === 'users' && (
            <AdminUsersSection
              actor={actor}
              users={users}
              reports={reports}
              globalSearch={globalSearch}
              hasMore={usersHasMore}
              loading={loading}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onLoadMore={() => void handleLoadMoreUsers()}
              onUserChanged={() => void loadAll(actor)}
              onToast={showToast}
            />
          )}

          {(resolvedSection === 'content' ||
            resolvedSection === 'stories' ||
            resolvedSection === 'comments') && (
            <AdminContentSection
              actor={actor}
              mode={
                resolvedSection === 'stories'
                  ? 'stories'
                  : resolvedSection === 'comments'
                    ? 'comments'
                    : 'posts'
              }
              posts={posts}
              stories={stories}
              comments={comments}
              globalSearch={globalSearch}
              loading={loading}
              hasMorePosts={postsHasMore}
              hasMoreStories={storiesHasMore}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onLoadMorePosts={() => void handleLoadMorePosts()}
              onLoadMoreStories={() => void handleLoadMoreStories()}
              onToast={showToast}
            />
          )}

          {resolvedSection === 'reports' && (
            <AdminReportsSection
              actor={actor}
              reports={reports}
              globalSearch={globalSearch}
              loading={loading}
              hasMore={reportsHasMore}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onLoadMore={() => void handleLoadMoreReports()}
              onToast={showToast}
            />
          )}

          {resolvedSection === 'analytics' && (
            <AdminAnalyticsSection
              counts={counts}
              users={users}
              posts={posts}
              stories={stories}
              calls={calls}
              dark={dark}
            />
          )}

          {resolvedSection === 'comms' && (
            <AdminCommsStatsSection counts={counts} calls={calls} dark={dark} />
          )}

          {resolvedSection === 'support' && (
            <AdminSupportSection
              actor={actor}
              tickets={tickets}
              globalSearch={globalSearch}
              loading={loading}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onToast={showToast}
            />
          )}

          {resolvedSection === 'notifications' && (
            <AdminNotificationsSection
              actor={actor}
              announcements={announcements}
              loading={loading}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onToast={showToast}
            />
          )}

          {resolvedSection === 'admins' && (
            <AdminRolesSection
              actor={actor}
              admins={admins}
              loading={loading}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onToast={showToast}
            />
          )}

          {resolvedSection === 'logs' && (
            <AdminAuditLogsSection
              logs={auditLogs}
              globalSearch={globalSearch}
              loading={loading}
              hasMore={logsHasMore}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onLoadMore={() => void handleLoadMoreLogs()}
            />
          )}

          {resolvedSection === 'health' && <AdminSystemHealthSection dark={dark} />}

          {resolvedSection === 'settings' && (
            <AdminSettingsSection
              actor={actor}
              settings={systemSettings}
              dark={dark}
              onRefresh={() => void loadAll(actor)}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[100] rounded-xl px-4 py-3 text-xs font-semibold text-white shadow-xl ${
            toast.tone === 'error'
              ? 'bg-rose-600'
              : toast.tone === 'warning'
                ? 'bg-amber-600'
                : 'bg-emerald-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
