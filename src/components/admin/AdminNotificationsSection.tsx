import React, { useState } from 'react';
import { BellRing, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type { AdminActor, AdminAnnouncementRecord } from '../../services/adminService';
import {
  createAnnouncement,
  deleteAnnouncementRecord,
  updateAnnouncementStatus,
} from '../../services/adminService';
import {
  formatRelativeDateTime,
  type AnnouncementAudience,
  type AnnouncementPriority,
  type AnnouncementStatus,
} from '../../utils/adminLogic';

interface AdminNotificationsSectionProps {
  actor: AdminActor;
  announcements: AdminAnnouncementRecord[];
  loading: boolean;
  dark: boolean;
  onRefresh: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

export const AdminNotificationsSection: React.FC<AdminNotificationsSectionProps> = ({
  actor,
  announcements,
  loading,
  dark,
  onRefresh,
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [priority, setPriority] = useState<AnnouncementPriority>('info');
  const [status, setStatus] = useState<AnnouncementStatus>('published');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      onToast('Please enter both a title and message.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await createAnnouncement({ actor, title, body, audience, status, priority });
      setTitle('');
      setBody('');
      onToast('Announcement saved.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save announcement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: AnnouncementStatus) => {
    try {
      await updateAnnouncementStatus({ actor, id, status: nextStatus });
      onToast(`Announcement marked ${nextStatus}.`, 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAnnouncementRecord(actor, id);
      onToast('Announcement deleted.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = dark
    ? 'bg-[#0E0F15] border-white/12 text-white placeholder:text-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
      <form onSubmit={handleCreate} className={`space-y-4 rounded-2xl border p-5 lg:col-span-2 ${cardCls}`}>
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-[#6C4CF1]" />
          <h3 className="text-sm font-semibold">Create Platform Announcement</h3>
        </div>
        <div>
          <label htmlFor="ann-title" className="mb-1 block text-xs font-semibold">
            Title
          </label>
          <input
            id="ann-title"
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Scheduled maintenance window…"
            className={`h-10 w-full rounded-xl border px-3 text-sm ${inputCls}`}
          />
        </div>
        <div>
          <label htmlFor="ann-body" className="mb-1 block text-xs font-semibold">
            Message
          </label>
          <textarea
            id="ann-body"
            rows={4}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Clear update shown to MastiLoop members…"
            className={`w-full rounded-xl border px-3 py-2 text-sm ${inputCls}`}
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <ThemedSelect
            title="Audience"
            ariaLabel="Audience"
            dark={dark}
            value={audience}
            onChange={(val) => setAudience(val as AnnouncementAudience)}
            options={[
              { value: 'all', label: 'All users' },
              { value: 'active_today', label: 'Active today' },
              { value: 'moderators', label: 'Moderators' },
              { value: 'nepal', label: 'Nepal' },
              { value: 'worldwide', label: 'Worldwide' },
            ]}
            className="min-h-[40px] px-2.5 text-xs"
          />
          <ThemedSelect
            title="Priority"
            ariaLabel="Priority"
            dark={dark}
            value={priority}
            onChange={(val) => setPriority(val as AnnouncementPriority)}
            options={[
              { value: 'info', label: 'Info' },
              { value: 'important', label: 'Important' },
              { value: 'critical', label: 'Critical' },
            ]}
            className="min-h-[40px] px-2.5 text-xs"
          />
          <ThemedSelect
            title="Status"
            ariaLabel="Status"
            dark={dark}
            value={status}
            onChange={(val) => setStatus(val as AnnouncementStatus)}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
            className="min-h-[40px] px-2.5 text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#6C4CF1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5A3BD9] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {saving ? 'Saving…' : 'Create announcement'}
        </button>
      </form>

      <div className={`space-y-4 rounded-2xl border p-5 lg:col-span-3 ${cardCls}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Saved Announcements ({announcements.length})</h3>
          <button
            type="button"
            onClick={onRefresh}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
        {announcements.length === 0 ? (
          <p className={`py-10 text-center text-sm ${mutedCls}`}>
            No announcements created yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {announcements.map((a) => (
              <li
                key={a.id}
                className={`rounded-xl border p-4 ${dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/70'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold">{a.title}</h4>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          a.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : a.status === 'archived'
                              ? 'bg-slate-500/15 text-slate-400'
                              : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {a.status}
                      </span>
                      <span className={`text-[10px] uppercase ${mutedCls}`}>
                        {a.audience} · {a.priority}
                      </span>
                    </div>
                    <p className={`mt-1.5 text-xs leading-relaxed ${mutedCls}`}>{a.body}</p>
                    <p className={`mt-1 text-[11px] ${mutedCls}`}>
                      Updated {formatRelativeDateTime(a.updatedAtMs)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {a.status !== 'published' ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(a.id, 'published')}
                        className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-600"
                      >
                        Publish
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(a.id, 'archived')}
                        className="rounded-lg bg-slate-500/15 px-2.5 py-1 text-xs font-semibold text-slate-400"
                      >
                        Archive
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(a.id)}
                      aria-label="Delete announcement"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
