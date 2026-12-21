import React, { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import type {
  AdminCallRecord,
  AdminOverviewCounts,
  AdminPostRecord,
  AdminStoryRecord,
  AdminUserRecord,
} from '../../services/adminService';
import {
  buildDailySeries,
  computeActiveUserBuckets,
  computeCallStatistics,
  computeCountryDistribution,
  getRangeDays,
  type AnalyticsRange,
} from '../../utils/adminLogic';
import { AdminCountryBars, AdminSeriesChart } from './AdminCharts';

interface AdminAnalyticsSectionProps {
  counts: AdminOverviewCounts | null;
  users: AdminUserRecord[];
  posts: AdminPostRecord[];
  stories: AdminStoryRecord[];
  calls: AdminCallRecord[];
  dark: boolean;
}

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: 'daily', label: 'Daily (7d)' },
  { value: 'weekly', label: 'Weekly (28d)' },
  { value: 'monthly', label: 'Monthly (90d)' },
  { value: 'yearly', label: 'Yearly (365d)' },
];

export const AdminAnalyticsSection: React.FC<AdminAnalyticsSectionProps> = ({
  counts,
  users,
  posts,
  stories,
  calls,
  dark,
}) => {
  const [range, setRange] = useState<AnalyticsRange>('weekly');
  const days = getRangeDays(range);

  const userMetrics = useMemo(() => computeActiveUserBuckets(users), [users]);
  const callStats = useMemo(() => computeCallStatistics(calls), [calls]);
  const registrations = useMemo(
    () => buildDailySeries(users.map((u) => u.createdAtMs), days),
    [users, days],
  );
  const postSeries = useMemo(
    () => buildDailySeries(posts.map((p) => p.createdAtMs), days),
    [posts, days],
  );
  const storySeries = useMemo(
    () => buildDailySeries(stories.map((s) => s.createdAtMs), days),
    [stories, days],
  );
  const callSeries = useMemo(
    () => buildDailySeries(calls.map((c) => c.createdAtMs), days),
    [calls, days],
  );
  const countryRows = useMemo(
    () => computeCountryDistribution(users.map((u) => u.country), 8),
    [users],
  );

  const likesSum = useMemo(() => posts.reduce((s, p) => s + p.likesCount, 0), [posts]);
  const commentsSum = useMemo(() => posts.reduce((s, p) => s + p.commentsCount, 0), [posts]);
  const engagementPerPost =
    posts.length > 0 ? Math.round(((likesSum + commentsSum) / posts.length) * 10) / 10 : null;
  const activeSharePct =
    users.length > 0 ? Math.round((userMetrics.monthlyActive / users.length) * 1000) / 10 : null;

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className="space-y-5">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${cardCls}`}>
        <div>
          <h3 className="text-sm font-semibold">Real Data Analytics</h3>
          <p className={`text-xs ${mutedCls}`}>
            Computed exclusively from live Firestore documents — unavailable metrics are explicitly labeled.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRange(opt.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                range === opt.value
                  ? 'bg-[#6C4CF1] text-white'
                  : dark
                    ? 'bg-white/5 text-slate-300 hover:bg-white/10'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`rounded-2xl border p-4 ${cardCls}`}>
          <p className={`text-xs ${mutedCls}`}>Active Users (30d)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{userMetrics.monthlyActive}</p>
          <p className={`mt-1 text-[11px] ${mutedCls}`}>
            {activeSharePct !== null ? `${activeSharePct}% of loaded users` : 'Unavailable'}
          </p>
        </div>
        <div className={`rounded-2xl border p-4 ${cardCls}`}>
          <p className={`text-xs ${mutedCls}`}>Inactive Users (30d+)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{userMetrics.inactive30d}</p>
          <p className={`mt-1 text-[11px] ${mutedCls}`}>Sample of {users.length} profiles</p>
        </div>
        <div className={`rounded-2xl border p-4 ${cardCls}`}>
          <p className={`text-xs ${mutedCls}`}>Avg Engagement / Post</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {engagementPerPost !== null ? engagementPerPost : 'Unavailable'}
          </p>
          <p className={`mt-1 text-[11px] ${mutedCls}`}>
            {likesSum} likes · {commentsSum} comments
          </p>
        </div>
        <div className={`rounded-2xl border p-4 ${cardCls}`}>
          <p className={`text-xs ${mutedCls}`}>Call Success Rate</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {callStats.successRatePercent !== null ? `${callStats.successRatePercent}%` : 'Unavailable'}
          </p>
          <p className={`mt-1 text-[11px] ${mutedCls}`}>
            {callStats.totalSessions} sampled call sessions
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AdminSeriesChart
          title="New User Registrations"
          subtitle={`Range: ${range}`}
          data={registrations}
          accentColor="#6C4CF1"
          variant="area"
          dark={dark}
        />
        <AdminSeriesChart
          title="Posts & Reels Published"
          subtitle={`Total posts in Firestore: ${counts?.totalPosts ?? 'N/A'}`}
          data={postSeries}
          accentColor="#22C7B8"
          variant="bar"
          dark={dark}
        />
        <AdminSeriesChart
          title="Stories Posted"
          subtitle={`Total stories in Firestore: ${counts?.totalStories ?? 'N/A'}`}
          data={storySeries}
          accentColor="#F59E0B"
          variant="bar"
          dark={dark}
        />
        <AdminSeriesChart
          title="Voice & Video Call Sessions"
          subtitle={`Voice: ${callStats.voiceSessions} · Video: ${callStats.videoSessions}`}
          data={callSeries}
          accentColor="#10B981"
          variant="area"
          dark={dark}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdminCountryBars
          title="Country-wise Distribution"
          subtitle="Derived from loaded user profile countries"
          rows={countryRows}
          dark={dark}
        />

        <div className={`rounded-2xl border p-5 ${cardCls}`}>
          <div className="mb-3 flex items-center gap-2">
            <Info className="h-4 w-4 text-[#6C4CF1]" />
            <h3 className="text-sm font-semibold">Metric Availability Notice</h3>
          </div>
          <ul className={`space-y-2.5 text-xs leading-relaxed ${mutedCls}`}>
            <li>
              <strong className={dark ? 'text-white' : 'text-slate-900'}>Cohort retention (D1/D7/D30):</strong>{' '}
              Unavailable — daily login event history is not yet logged as a separate time-series collection.
            </li>
            <li>
              <strong className={dark ? 'text-white' : 'text-slate-900'}>Private message counts:</strong>{' '}
              Unavailable — direct message subcollections remain locked to participants only for user privacy.
            </li>
            <li>
              <strong className={dark ? 'text-white' : 'text-slate-900'}>Exact historical totals:</strong>{' '}
              Total users, posts, stories, reports, and calls use live Firestore server counts; trend curves reflect the latest loaded sample window.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
