import React, { useMemo } from 'react';
import { Clock, Lock, Phone, PhoneMissed, ShieldCheck, Video } from 'lucide-react';
import type { AdminCallRecord, AdminOverviewCounts } from '../../services/adminService';
import {
  buildDailySeries,
  computeCallStatistics,
  formatDurationShort,
} from '../../utils/adminLogic';
import { AdminSeriesChart } from './AdminCharts';

interface AdminCommsStatsSectionProps {
  counts: AdminOverviewCounts | null;
  calls: AdminCallRecord[];
  dark: boolean;
}

export const AdminCommsStatsSection: React.FC<AdminCommsStatsSectionProps> = ({
  counts,
  calls,
  dark,
}) => {
  const stats = useMemo(() => computeCallStatistics(calls), [calls]);
  const callTrend = useMemo(
    () => buildDailySeries(calls.map((c) => c.createdAtMs), 14),
    [calls],
  );

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';

  const items = [
    {
      label: 'Total Call Sessions (DB)',
      value: counts?.totalCalls !== null && counts?.totalCalls !== undefined ? counts.totalCalls.toLocaleString() : 'N/A',
      note: 'Live Firestore aggregate count',
      Icon: ShieldCheck,
    },
    {
      label: 'Voice Call Sessions',
      value: stats.voiceSessions.toLocaleString(),
      note: `From ${calls.length} sampled sessions`,
      Icon: Phone,
    },
    {
      label: 'Video Call Sessions',
      value: stats.videoSessions.toLocaleString(),
      note: `From ${calls.length} sampled sessions`,
      Icon: Video,
    },
    {
      label: 'Declined / Missed Calls',
      value: stats.declinedSessions.toLocaleString(),
      note: 'Explicit failure codes not yet tracked',
      Icon: PhoneMissed,
    },
    {
      label: 'Est. Total Duration',
      value: formatDurationShort(stats.estimatedTotalDurationSec),
      note: 'Computed from ended call timestamps',
      Icon: Clock,
    },
    {
      label: 'Est. Avg Call Length',
      value: formatDurationShort(stats.estimatedAvgDurationSec),
      note: 'Excludes unclosed sessions >12h',
      Icon: Clock,
    },
    {
      label: 'Call Completion Rate',
      value: stats.successRatePercent !== null ? `${stats.successRatePercent}%` : 'Unavailable',
      note: 'Connected/ended ÷ resolved sessions',
      Icon: ShieldCheck,
    },
    {
      label: 'Private Message Bodies',
      value: 'Protected',
      note: 'Blocked by Firestore privacy rules',
      Icon: Lock,
    },
  ];

  return (
    <div className="space-y-5">
      <div
        className={`flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed ${
          dark
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            : 'border-emerald-200 bg-emerald-50 text-emerald-900'
        }`}
      >
        <Lock className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>Privacy Guarantee:</strong> Administrators cannot view private message contents, call audio/video streams, or WebRTC signaling SDP payloads. Only aggregate session statistics are shown here.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ label, value, note, Icon }) => (
          <div key={label} className={`rounded-2xl border p-4 ${cardCls}`}>
            <div className="flex items-center justify-between gap-2">
              <p className={`text-xs font-medium ${mutedCls}`}>{label}</p>
              <Icon className="h-4 w-4 text-[#6C4CF1]" />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
            <p className={`mt-1 text-[11px] ${mutedCls}`}>{note}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdminSeriesChart
          title="Call Activity (Last 14 Days)"
          subtitle="Aggregate voice + video call signaling sessions"
          data={callTrend}
          accentColor="#10B981"
          variant="bar"
          dark={dark}
          emptyMessage="No call sessions recorded in the last 14 days."
        />

        <div className={`rounded-2xl border p-5 ${cardCls}`}>
          <h3 className="text-sm font-semibold">Session Status Breakdown</h3>
          <p className={`mt-0.5 text-xs ${mutedCls}`}>
            Sampled from {calls.length} most accessible call documents
          </p>
          <div className="mt-5 space-y-3 text-xs">
            {[
              { label: 'Connected', count: stats.connectedSessions, color: 'bg-emerald-500' },
              { label: 'Ended normally', count: stats.endedSessions, color: 'bg-indigo-500' },
              { label: 'Ringing', count: stats.ringingSessions, color: 'bg-sky-500' },
              { label: 'Declined', count: stats.declinedSessions, color: 'bg-rose-500' },
            ].map((row) => {
              const pct = stats.totalSessions > 0 ? Math.round((row.count / stats.totalSessions) * 100) : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium">{row.label}</span>
                    <span className={`tabular-nums ${mutedCls}`}>
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className={`h-2 w-full rounded-full ${dark ? 'bg-white/10' : 'bg-slate-100'}`}>
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className={`mt-5 rounded-xl border border-dashed p-3 text-[11px] ${dark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
            Daily/total message totals are intentionally marked unavailable because reading <code>/directThreads/*/messages</code> is strictly restricted to conversation participants.
          </p>
        </div>
      </div>
    </div>
  );
};
