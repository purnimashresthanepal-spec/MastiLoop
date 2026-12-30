import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  EyeOff,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type { AdminActor, AdminReportRecord } from '../../services/adminService';
import {
  issueUserWarning,
  moderatePostVisibility,
  moderateStoryVisibility,
  updateSafetyReportModeration,
  updateUserModerationStatus,
} from '../../services/adminService';
import {
  canPerformAdminAction,
  formatRelativeDateTime,
  REPORT_CATEGORIES,
  REPORT_STATUS_OPTIONS,
  type ReportStatus,
} from '../../utils/adminLogic';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminReportsSectionProps {
  actor: AdminActor;
  reports: AdminReportRecord[];
  globalSearch: string;
  loading: boolean;
  hasMore: boolean;
  dark: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

type EscalationConfirm =
  | { kind: 'suspend'; report: AdminReportRecord }
  | { kind: 'ban'; report: AdminReportRecord }
  | { kind: 'remove_content'; report: AdminReportRecord }
  | null;

export const AdminReportsSection: React.FC<AdminReportsSectionProps> = ({
  actor,
  reports,
  globalSearch,
  loading,
  hasMore,
  dark,
  onRefresh,
  onLoadMore,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Exclude<ReportStatus, 'submitted'>>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selected, setSelected] = useState<AdminReportRecord | null>(null);
  const [notes, setNotes] = useState('');
  const [decision, setDecision] = useState('');
  const [saving, setSaving] = useState(false);
  const [escalation, setEscalation] = useState<EscalationConfirm>(null);

  const canBanOrSuspend = canPerformAdminAction(actor.role, 'ban_user');
  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && r.reason.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (effectiveSearch) {
        const hay = `${r.id} ${r.reason} ${r.targetName} ${r.targetId} ${r.reporterUid} ${r.details}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [reports, statusFilter, categoryFilter, effectiveSearch]);

  const openReport = (r: AdminReportRecord) => {
    setSelected(r);
    setNotes(r.internalNotes || '');
    setDecision(r.decision || '');
  };

  const applyStatus = async (
    report: AdminReportRecord,
    status: Exclude<ReportStatus, 'submitted'>,
    nextDecision?: string,
  ) => {
    setSaving(true);
    try {
      await updateSafetyReportModeration({
        actor,
        reportId: report.id,
        status,
        decision: nextDecision ?? decision,
        internalNotes: notes,
      });
      onToast(`Report marked as ${status}.`, 'success');
      setSelected(null);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update report.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleIssueWarning = async (report: AdminReportRecord) => {
    if (!report.targetId) {
      onToast('This report does not have a target user ID.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await issueUserWarning({
        actor,
        targetUid: report.targetId,
        reason: decision || `Warning from report ${report.id}: ${report.reason}`,
      });
      await updateSafetyReportModeration({
        actor,
        reportId: report.id,
        status: 'resolved',
        decision: decision || 'Issued warning to reported user',
        internalNotes: notes,
      });
      onToast('Warning issued and report resolved.', 'success');
      setSelected(null);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not issue warning.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEscalationConfirm = async ({
    reason,
    durationDays,
  }: {
    reason: string;
    durationDays?: number;
  }) => {
    if (!escalation) return;
    setSaving(true);
    try {
      const r = escalation.report;
      if (escalation.kind === 'suspend' && r.targetId) {
        await updateUserModerationStatus({
          actor,
          targetUid: r.targetId,
          accountStatus: 'suspended',
          reason,
          suspendDays: durationDays ?? 7,
        });
        await updateSafetyReportModeration({
          actor,
          reportId: r.id,
          status: 'resolved',
          decision: `Suspended account (${durationDays ?? 7}d): ${reason}`,
          internalNotes: notes,
        });
        onToast('User suspended and report resolved.', 'success');
      } else if (escalation.kind === 'ban' && r.targetId) {
        await updateUserModerationStatus({
          actor,
          targetUid: r.targetId,
          accountStatus: 'banned',
          reason,
        });
        await updateSafetyReportModeration({
          actor,
          reportId: r.id,
          status: 'resolved',
          decision: `Banned account: ${reason}`,
          internalNotes: notes,
        });
        onToast('User banned and report resolved.', 'success');
      } else if (escalation.kind === 'remove_content' && r.targetId) {
        if (r.targetType === 'story') {
          await moderateStoryVisibility({
            actor,
            storyId: r.targetId,
            moderationStatus: 'removed',
            reason,
          });
        } else {
          await moderatePostVisibility({
            actor,
            postId: r.targetId,
            moderationStatus: 'removed',
            reason,
          });
        }
        await updateSafetyReportModeration({
          actor,
          reportId: r.id,
          status: 'resolved',
          decision: `Removed reported ${r.targetType}: ${reason}`,
          internalNotes: notes,
        });
        onToast('Reported content removed and report resolved.', 'success');
      }
      setEscalation(null);
      setSelected(null);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Moderation escalation failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = dark
    ? 'bg-[#0E0F15] border-white/12 text-white placeholder:text-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400';

  const statusBadge = (st: Exclude<ReportStatus, 'submitted'>) =>
    st === 'resolved'
      ? 'bg-emerald-500/15 text-emerald-500'
      : st === 'reviewing'
        ? 'bg-sky-500/15 text-sky-500'
        : st === 'rejected'
          ? 'bg-slate-500/15 text-slate-400'
          : 'bg-amber-500/15 text-amber-500';

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className={`rounded-2xl border p-4 ${cardCls}`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search report ID, target, reason…"
                className={`h-10 w-full rounded-xl border pl-9 pr-3 text-sm focus:border-[#6C4CF1] focus:outline-none ${inputCls}`}
              />
            </div>
            <div className="w-[145px]">
              <ThemedSelect
                title="Filter by status"
                ariaLabel="Filter by status"
                dark={dark}
                value={statusFilter}
                onChange={(val) =>
                  setStatusFilter(val as 'all' | Exclude<ReportStatus, 'submitted'>)
                }
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...REPORT_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
                ]}
                className="min-h-[40px]"
              />
            </div>
            <div className="w-[160px]">
              <ThemedSelect
                title="Filter by category"
                ariaLabel="Filter by category"
                dark={dark}
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: 'all', label: 'All categories' },
                  ...REPORT_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
                ]}
                className="min-h-[40px]"
              />
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className={`overflow-hidden rounded-2xl border ${cardCls}`}>
          {filtered.length === 0 ? (
            <p className={`p-10 text-center text-sm ${mutedCls}`}>
              {loading ? 'Loading safety reports…' : 'No reports match these filters.'}
            </p>
          ) : (
            <ul className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
              {filtered.map((r) => {
                const active = selected?.id === r.id;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => openReport(r)}
                      className={`flex w-full items-start justify-between gap-3 p-4 text-left transition-colors ${
                        active
                          ? dark
                            ? 'bg-[#6C4CF1]/15'
                            : 'bg-[#F3F0FF]'
                          : dark
                            ? 'hover:bg-white/[0.03]'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{r.reason}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${dark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                            {r.targetType}
                          </span>
                        </div>
                        <p className={`truncate text-xs ${mutedCls}`}>
                          Target: {r.targetName} · Reporter: {r.reporterUid.slice(0, 10)}…
                        </p>
                        {r.details && (
                          <p className={`line-clamp-1 text-xs ${mutedCls}`}>{r.details}</p>
                        )}
                        <p className={`text-[11px] ${mutedCls}`}>{formatRelativeDateTime(r.createdAtMs)}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusBadge(r.status)}`}>
                        {r.status}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {hasMore && (
            <div className={`border-t p-3 text-center ${dark ? 'border-white/10' : 'border-slate-100'}`}>
              <button
                type="button"
                onClick={onLoadMore}
                className="rounded-xl bg-[#6C4CF1]/10 px-4 py-2 text-xs font-semibold text-[#6C4CF1]"
              >
                Load more reports
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Report Detail Panel */}
      <div className={`rounded-2xl border p-5 ${cardCls}`}>
        {!selected ? (
          <div className={`flex h-full min-h-[240px] items-center justify-center text-center text-sm ${mutedCls}`}>
            Select a report from the queue to inspect details and take moderation action.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className={`text-[11px] font-mono ${mutedCls}`}>{selected.id}</p>
                <h3 className="mt-0.5 text-base font-semibold">{selected.reason}</h3>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusBadge(selected.status)}`}>
                {selected.status}
              </span>
            </div>

            <dl className={`space-y-2 rounded-xl border p-3 text-xs ${dark ? 'border-white/10 bg-white/5' : 'border-slate-100 bg-slate-50'}`}>
              <div>
                <dt className={mutedCls}>Target ({selected.targetType})</dt>
                <dd className="font-medium break-all">{selected.targetName} {selected.targetId ? `(${selected.targetId})` : ''}</dd>
              </div>
              <div>
                <dt className={mutedCls}>Reporter UID</dt>
                <dd className="font-mono text-[11px] break-all">{selected.reporterUid}</dd>
              </div>
              <div>
                <dt className={mutedCls}>Submitted</dt>
                <dd>{formatRelativeDateTime(selected.createdAtMs)}</dd>
              </div>
              {selected.assignedModeratorUid && (
                <div>
                  <dt className={mutedCls}>Assigned Moderator</dt>
                  <dd className="font-mono text-[11px] break-all">{selected.assignedModeratorUid}</dd>
                </div>
              )}
              <div>
                <dt className={mutedCls}>Details</dt>
                <dd className="mt-0.5 leading-relaxed">{selected.details || 'No additional description provided.'}</dd>
              </div>
            </dl>

            <div>
              <label htmlFor="rep-decision" className="mb-1 block text-xs font-semibold">
                Moderation decision
              </label>
              <input
                id="rep-decision"
                type="text"
                maxLength={200}
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                placeholder="e.g., Content removed for harassment"
                className={`h-10 w-full rounded-xl border px-3 text-sm focus:border-[#6C4CF1] focus:outline-none ${inputCls}`}
              />
            </div>

            <div>
              <label htmlFor="rep-notes" className="mb-1 block text-xs font-semibold">
                Internal moderator notes
              </label>
              <textarea
                id="rep-notes"
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Internal context visible only to moderation staff…"
                className={`w-full rounded-xl border px-3 py-2 text-sm focus:border-[#6C4CF1] focus:outline-none ${inputCls}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void applyStatus(selected, 'reviewing')}
                className="rounded-xl bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-600 hover:bg-sky-500/25 disabled:opacity-50"
              >
                Mark reviewing
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void applyStatus(selected, 'resolved')}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Resolve
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void applyStatus(selected, 'rejected', decision || 'Rejected as invalid report')}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${inputCls}`}
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject report
              </button>
              {selected.targetType === 'person' && selected.targetId && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleIssueWarning(selected)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-600 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Issue warning
                </button>
              )}
              {(selected.targetType === 'post' || selected.targetType === 'story') && selected.targetId && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEscalation({ kind: 'remove_content', report: selected })}
                  className="col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Remove reported {selected.targetType} &amp; resolve
                </button>
              )}
              {canBanOrSuspend && selected.targetType === 'person' && selected.targetId && (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEscalation({ kind: 'suspend', report: selected })}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Suspend user
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEscalation({ kind: 'ban', report: selected })}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Ban user
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <AdminConfirmModal
        open={escalation !== null}
        title={
          escalation?.kind === 'ban'
            ? `Ban ${escalation.report.targetName}?`
            : escalation?.kind === 'suspend'
              ? `Suspend ${escalation.report.targetName}?`
              : `Remove reported ${escalation?.report.targetType}?`
        }
        description="This action immediately resolves the report and logs an immutable audit entry."
        confirmLabel={
          escalation?.kind === 'ban'
            ? 'Ban & resolve'
            : escalation?.kind === 'suspend'
              ? 'Suspend & resolve'
              : 'Remove & resolve'
        }
        tone={escalation?.kind === 'ban' ? 'danger' : 'warning'}
        requireReason
        showDurationDays={escalation?.kind === 'suspend'}
        busy={saving}
        dark={dark}
        onCancel={() => setEscalation(null)}
        onConfirm={handleEscalationConfirm}
      />
    </div>
  );
};
