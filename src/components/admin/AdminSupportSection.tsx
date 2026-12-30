import React, { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type { AdminActor, SupportTicketRecord } from '../../services/adminService';
import { updateSupportTicketStatus } from '../../services/adminService';
import {
  formatRelativeDateTime,
  SUPPORT_CATEGORY_OPTIONS,
  SUPPORT_STATUS_OPTIONS,
  type SupportCategory,
  type SupportStatus,
} from '../../utils/adminLogic';

interface AdminSupportSectionProps {
  actor: AdminActor;
  tickets: SupportTicketRecord[];
  globalSearch: string;
  loading: boolean;
  dark: boolean;
  onRefresh: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

export const AdminSupportSection: React.FC<AdminSupportSectionProps> = ({
  actor,
  tickets,
  globalSearch,
  loading,
  dark,
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SupportCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SupportStatus>('all');
  const [selected, setSelected] = useState<SupportTicketRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<SupportStatus>('in_progress');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (effectiveSearch) {
        const hay = `${t.subject} ${t.message} ${t.userName} ${t.userEmail} ${t.id}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [tickets, categoryFilter, statusFilter, effectiveSearch]);

  const openTicket = (t: SupportTicketRecord) => {
    setSelected(t);
    setNextStatus(t.status);
    setNote(t.resolutionNote || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await updateSupportTicketStatus({
        actor,
        ticketId: selected.id,
        status: nextStatus,
        resolutionNote: note,
      });
      onToast(`Ticket updated to ${nextStatus.replace('_', ' ')}.`, 'success');
      setSelected(null);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update ticket.', 'error');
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

  const statusPill = (st: SupportStatus) =>
    st === 'resolved'
      ? 'bg-emerald-500/15 text-emerald-500'
      : st === 'in_progress'
        ? 'bg-sky-500/15 text-sky-500'
        : st === 'closed'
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
                placeholder="Search subject, user, email, message…"
                className={`h-10 w-full rounded-xl border pl-9 pr-3 text-sm ${inputCls}`}
              />
            </div>
            <div className="w-[160px]">
              <ThemedSelect
                title="Filter by category"
                ariaLabel="Filter by category"
                dark={dark}
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val as 'all' | SupportCategory)}
                options={[
                  { value: 'all', label: 'All categories' },
                  ...SUPPORT_CATEGORY_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
                ]}
                className="min-h-[40px]"
              />
            </div>
            <div className="w-[145px]">
              <ThemedSelect
                title="Filter by status"
                ariaLabel="Filter by status"
                dark={dark}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as 'all' | SupportStatus)}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...SUPPORT_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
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
              {loading ? 'Loading support tickets…' : 'No support requests or appeals submitted yet.'}
            </p>
          ) : (
            <ul className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
              {filtered.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => openTicket(t)}
                    className={`flex w-full items-start justify-between gap-3 p-4 text-left transition-colors ${
                      selected?.id === t.id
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
                        <span className="truncate text-sm font-semibold">{t.subject}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${dark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                          {t.category.replace('_', ' ')}
                        </span>
                      </div>
                      <p className={`truncate text-xs ${mutedCls}`}>
                        {t.userName} · {t.userEmail || t.userUid.slice(0, 10)}
                      </p>
                      <p className={`text-[11px] ${mutedCls}`}>{formatRelativeDateTime(t.updatedAtMs)}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusPill(t.status)}`}>
                      {t.status.replace('_', ' ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className={`rounded-2xl border p-5 ${cardCls}`}>
        {!selected ? (
          <div className={`flex min-h-[240px] items-center justify-center text-center text-sm ${mutedCls}`}>
            Select a ticket, feedback item, recovery request, or ban appeal to respond.
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <p className={`text-[11px] font-mono ${mutedCls}`}>{selected.id}</p>
              <h3 className="mt-1 text-base font-semibold">{selected.subject}</h3>
              <p className={`mt-0.5 text-xs ${mutedCls}`}>
                {selected.userName} · {selected.userEmail || selected.userUid}
              </p>
            </div>
            <div className={`rounded-xl border p-3 text-xs leading-relaxed whitespace-pre-wrap ${dark ? 'border-white/10 bg-white/5' : 'border-slate-100 bg-slate-50'}`}>
              {selected.message}
            </div>
            <div>
              <label htmlFor="ticket-status" className="mb-1 block text-xs font-semibold">
                Status
              </label>
              <ThemedSelect
                id="ticket-status"
                title="Ticket status"
                dark={dark}
                value={nextStatus}
                onChange={(val) => setNextStatus(val as SupportStatus)}
                options={SUPPORT_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                className="min-h-[40px]"
              />
            </div>
            <div>
              <label htmlFor="ticket-note" className="mb-1 block text-xs font-semibold">
                Resolution note
              </label>
              <textarea
                id="ticket-note"
                rows={4}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Document how this request was handled…"
                className={`w-full rounded-xl border px-3 py-2 text-sm ${inputCls}`}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#6C4CF1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5A3BD9] disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Update ticket'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
