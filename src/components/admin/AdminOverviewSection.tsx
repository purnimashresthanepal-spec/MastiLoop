import React, { useMemo } from 'react';
import {
  Activity,
  Ban,
  Clock,
  FileText,
  Flag,
  Heart,
  LifeBuoy,
  MessageSquare,
  Phone,
  ShieldAlert,
  Sparkles,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import type {
  AdminAuditLogRecord,
  AdminCallRecord,
  AdminOverviewCounts,
  AdminPostRecord,
  AdminReportRecord,
  AdminUserRecord,
} from '../../services/adminService';
import {
  buildDailySeries,
  computeActiveUserBuckets,
  computeCallStatistics,
  computeCountryDistribution,
  formatRelativeDateTime,
  type AdminSectionId,
} from '../../utils/adminLogic';
import { AdminCountryBars, AdminSeriesChart } from './AdminCharts';

interface AdminOverviewSectionProps {
  counts: AdminOverviewCounts | null;
  usersSample: AdminUserRecord[];
  postsSample: AdminPostRecord[];
  reportsSample: AdminReportRecord[];
  callsSample: AdminCallRecord[];
  auditLogsSample: AdminAuditLogRecord[];
  loading: boolean;
  dark: boolean;
  onNavigate: (section: AdminSectionId) => void;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  counts,
  usersSample,
  postsSample,
  reportsSample,
  callsSample,
  auditLogsSample,
  loading,
  dark,
  onNavigate,
}) => {
  const userMetrics = useMemo(() => computeActiveUserBuckets(usersSample), [usersSample]);
  const callStats = useMemo(() => computeCallStatistics(callsSample), [callsSample]);
  const growthSeries = useMemo(
    () => buildDailySeries(usersSample.map((u) => u.createdAtMs), 14),
    [usersSample],
  );
  const activitySeries = useMemo(
    () => buildDailySeries(postsSample.map((p) => p.createdAtMs), 14),
    [postsSample],
  );
  const countryRows = useMemo(
    () => computeCountryDistribution(usersSample.map((u) => u.country), 6),
    [usersSample],
  );

  const likesSampleSum = useMemo(
    () => postsSample.reduce((sum, p) => sum + p.likesCount, 0),
    [postsSample],
  );
  const commentsSampleSum = useMemo(
    () => postsSample.reduce((sum, p) => sum + p.commentsCount, 0),
    [postsSample],
  );

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const rowBorder = dark ? 'border-white/8' : 'border-slate-100';

  const fmt = (val: number | null | undefined) =>
    loading ? '…' : val === null || val === undefined ? 'N/A' : val.toLocaleString();

  const kpis = [
    { label: 'Total Users', value: fmt(counts?.totalUsers), note: 'Live Firestore count', Icon: Users, accent: 'text-indigo-500 bg-indigo-500/10' },
    { label: 'New Users Today', value: fmt(userMetrics.newToday), note: `From latest ${usersSample.length} users`, Icon: UserPlus, accent: 'text-emerald-500 bg-emerald-500/10' },
    { label: 'Active Today (DAU)', value: fmt(userMetrics.activeToday), note: 'Last 24 hours', Icon: Activity, accent: 'text-sky-500 bg-sky-500/10' },
    { label: 'Weekly Active (WAU)', value: fmt(userMetrics.weeklyActive), note: 'Last 7 days', Icon: Clock, accent: 'text-violet-500 bg-violet-500/10' },
    { label: 'Monthly Active (MAU)', value: fmt(userMetrics.monthlyActive), note: 'Last 30 days', Icon: Sparkles, accent: 'text-teal-500 bg-teal-500/10' },
    { label: 'Total Posts', value: fmt(counts?.totalPosts), note: 'Live Firestore count', Icon: FileText, accent: 'text-fuchsia-500 bg-fuchsia-500/10' },
    { label: 'Total Stories', value: fmt(counts?.totalStories), note: 'Includes expired records', Icon: Clock, accent: 'text-cyan-500 bg-cyan-500/10' },
    { label: 'Likes (Sample)', value: fmt(likesSampleSum), note: `Across ${postsSample.length} recent posts`, Icon: Heart, accent: 'text-rose-500 bg-rose-500/10' },
    { label: 'Comments (Sample)', value: fmt(commentsSampleSum), note: `Across ${postsSample.length} recent posts`, Icon: MessageSquare, accent: 'text-orange-500 bg-orange-500/10' },
    { label: 'Voice Calls', value: fmt(callStats.voiceSessions), note: 'From sampled call logs', Icon: Phone, accent: 'text-emerald-600 bg-emerald-500/10' },
    { label: 'Video Calls', value: fmt(callStats.videoSessions), note: 'From sampled call logs', Icon: Video, accent: 'text-blue-500 bg-blue-500/10' },
    { label: 'Pending Reports', value: fmt(counts?.pendingReports), note: 'Awaiting review', Icon: Flag, accent: 'text-amber-500 bg-amber-500/10' },
    { label: 'Suspended Users', value: fmt(userMetrics.suspendedCount), note: 'From loaded sample', Icon: ShieldAlert, accent: 'text-amber-600 bg-amber-500/10' },
    { label: 'Banned Users', value: fmt(userMetrics.bannedCount), note: 'From loaded sample', Icon: Ban, accent: 'text-rose-600 bg-rose-500/10' },
    { label: 'Open Support Tickets', value: fmt(counts?.openTickets), note: 'Live Firestore count', Icon: LifeBuoy, accent: 'text-purple-500 bg-purple-500/10' },
    { label: 'Private Messages', value: 'Protected', note: 'Locked by privacy rules', Icon: MessageSquare, accent: 'text-slate-500 bg-slate-500/10' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(({ label, value, note, Icon, accent }) => (
          <div key={label} className={`rounded-2xl border p-4 transition-shadow hover:shadow-sm ${cardCls}`}>
            <div className="flex items-center justify-between gap-2">
              <p className={`text-xs font-medium ${mutedCls}`}>{label}</p>
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${accent}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className={`mt-1 text-[11px] ${mutedCls}`}>{note}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <AdminSeriesChart
          title="User Growth (Last 14 Days)"
          subtitle="Real registrations from Firestore createdAt timestamps"
          data={growthSeries}
          accentColor="#6C4CF1"
          variant="area"
          dark={dark}
        />
        <AdminSeriesChart
          title="Daily Post Activity (Last 14 Days)"
          subtitle="Posts & Reels published per UTC day"
          data={activitySeries}
          accentColor="#22C7B8"
          variant="bar"
          dark={dark}
        />
        <AdminCountryBars
          title="Country-wise Users"
          subtitle={`Based on ${usersSample.length} loaded user profiles`}
          rows={countryRows}
          dark={dark}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Recent Registrations */}
        <div className={`rounded-2xl border p-5 ${cardCls}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Recent Registrations</h3>
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="text-xs font-semibold text-[#6C4CF1] hover:underline"
            >
              View all
            </button>
          </div>
          {usersSample.length === 0 ? (
            <p className={`py-6 text-center text-xs ${mutedCls}`}>No users loaded yet.</p>
          ) : (
            <ul className={`divide-y ${rowBorder}`}>
              {usersSample.slice(0, 5).map((u) => (
                <li key={u.uid} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.displayName}</p>
                    <p className={`truncate text-xs ${mutedCls}`}>
                      @{u.username || 'user'} · {u.country}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                      u.accountStatus === 'banned'
                        ? 'bg-rose-500/15 text-rose-500'
                        : u.accountStatus === 'suspended'
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-emerald-500/15 text-emerald-500'
                    }`}
                  >
                    {u.accountStatus.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Reports */}
        <div className={`rounded-2xl border p-5 ${cardCls}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Recent Reports</h3>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#6C4CF1] hover:underline"
            >
              Open queue
            </button>
          </div>
          {reportsSample.length === 0 ? (
            <p className={`py-6 text-center text-xs ${mutedCls}`}>No reports submitted yet.</p>
          ) : (
            <ul className={`divide-y ${rowBorder}`}>
              {reportsSample.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{r.reason}</p>
                    <p className={`truncate text-xs ${mutedCls}`}>
                      {r.targetType} · {r.targetName}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                      r.status === 'resolved'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : r.status === 'reviewing'
                          ? 'bg-sky-500/15 text-sky-500'
                          : r.status === 'rejected'
                            ? 'bg-slate-500/15 text-slate-400'
                            : 'bg-amber-500/15 text-amber-500'
                    }`}
                  >
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Admin Activities */}
        <div className={`rounded-2xl border p-5 ${cardCls}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Recent Admin Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-semibold text-[#6C4CF1] hover:underline"
            >
              Audit log
            </button>
          </div>
          {auditLogsSample.length === 0 ? (
            <p className={`py-6 text-center text-xs ${mutedCls}`}>
              No moderation actions logged yet (or restricted to Admin/Super Admin).
            </p>
          ) : (
            <ul className={`divide-y ${rowBorder}`}>
              {auditLogsSample.slice(0, 5).map((log) => (
                <li key={log.id} className="py-2.5">
                  <p className="truncate text-sm font-medium">{log.action.replace(/_/g, ' ')}</p>
                  <p className={`mt-0.5 truncate text-xs ${mutedCls}`}>
                    {log.adminEmail || log.adminUid} · {formatRelativeDateTime(log.createdAtMs)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
