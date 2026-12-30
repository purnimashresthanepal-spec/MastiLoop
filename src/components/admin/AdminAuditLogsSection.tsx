import React, { useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type { AdminAuditLogRecord } from '../../services/adminService';
import { exportRowsToCsv, formatRelativeDateTime } from '../../utils/adminLogic';

interface AdminAuditLogsSectionProps {
  logs: AdminAuditLogRecord[];
  globalSearch: string;
  loading: boolean;
  hasMore: boolean;
  dark: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
}

export const AdminAuditLogsSection: React.FC<AdminAuditLogsSectionProps> = ({
  logs,
  globalSearch,
  loading,
  hasMore,
  dark,
  onRefresh,
  onLoadMore,
}) => {
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState<'all' | 'success' | 'warning' | 'failed'>('all');

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      if (resultFilter !== 'all' && l.result !== resultFilter) return false;
      if (effectiveSearch) {
        const hay = `${l.adminUid} ${l.adminEmail} ${l.action} ${l.targetType} ${l.targetId} ${l.details}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [logs, resultFilter, effectiveSearch]);

  const handleExport = () => {
    const csv = exportRowsToCsv(
      ['Log ID', 'Admin UID', 'Admin Email', 'Role', 'Action', 'Target Type', 'Target ID', 'Details', 'Result', 'Date'],
      filtered.map((l) => [
        l.id,
        l.adminUid,
        l.adminEmail,
        l.adminRole,
        l.action,
        l.targetType,
        l.targetId,
        l.details,
        l.result,
        formatRelativeDateTime(l.createdAtMs),
      ]),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mastiloop-audit-logs-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = dark
    ? 'bg-[#0E0F15] border-white/12 text-white placeholder:text-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400';

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 ${cardCls}`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedCls}`} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, admin email, target ID…"
              className={`h-10 w-full rounded-xl border pl-9 pr-3 text-sm ${inputCls}`}
            />
          </div>
          <div className="w-[140px]">
            <ThemedSelect
              title="Filter by result"
              ariaLabel="Filter by result"
              dark={dark}
              value={resultFilter}
              onChange={(val) => setResultFilter(val as 'all' | 'success' | 'warning' | 'failed')}
              options={[
                { value: 'all', label: 'All results' },
                { value: 'success', label: 'Success' },
                { value: 'warning', label: 'Warning' },
                { value: 'failed', label: 'Failed' },
              ]}
              className="min-h-[40px]"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
        <p className={`mt-2.5 text-xs ${mutedCls}`}>
          Audit logs are strictly append-only (immutable) — no admin can modify or delete logged entries.
        </p>
      </div>

      <div className={`overflow-hidden rounded-2xl border ${cardCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className={dark ? 'bg-white/5 text-slate-400' : 'bg-slate-50 text-slate-600'}>
              <tr className="text-xs font-semibold uppercase tracking-wide">
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`px-4 py-10 text-center text-sm ${mutedCls}`}>
                    {loading ? 'Loading audit logs…' : 'No activity logs recorded yet.'}
                  </td>
                </tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id}>
                    <td className={`whitespace-nowrap px-4 py-3 text-xs ${mutedCls}`}>
                      {formatRelativeDateTime(l.createdAtMs)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium">{l.adminEmail || l.adminUid.slice(0, 10)}</p>
                      <p className={`text-[11px] uppercase ${mutedCls}`}>{l.adminRole}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{l.action.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {l.targetType}:{l.targetId.slice(0, 16)}
                    </td>
                    <td className={`max-w-xs truncate px-4 py-3 text-xs ${mutedCls}`}>{l.details}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          l.result === 'failed'
                            ? 'bg-rose-500/15 text-rose-500'
                            : l.result === 'warning'
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {l.result}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {hasMore && (
          <div className={`border-t p-3 text-center ${dark ? 'border-white/10' : 'border-slate-100'}`}>
            <button
              type="button"
              onClick={onLoadMore}
              className="rounded-xl bg-[#6C4CF1]/10 px-4 py-2 text-xs font-semibold text-[#6C4CF1]"
            >
              Load older logs
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
