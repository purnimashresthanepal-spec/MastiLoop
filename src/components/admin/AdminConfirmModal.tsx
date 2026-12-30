import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';

interface AdminConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'danger' | 'warning' | 'primary';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  showDurationDays?: boolean;
  defaultDurationDays?: number;
  busy?: boolean;
  dark?: boolean;
  onCancel: () => void;
  onConfirm: (payload: { reason: string; durationDays?: number }) => void | Promise<void>;
}

export const AdminConfirmModal: React.FC<AdminConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  requireReason = false,
  reasonLabel = 'Reason / moderation note',
  reasonPlaceholder = 'Provide a clear reason recorded in the audit log…',
  showDurationDays = false,
  defaultDurationDays = 7,
  busy = false,
  dark = false,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [durationDays, setDurationDays] = useState(defaultDurationDays);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setDurationDays(defaultDurationDays);
      setError(null);
    }
  }, [open, defaultDurationDays]);

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (requireReason && trimmed.length < 3) {
      setError('Please enter at least 3 characters for the audit reason.');
      return;
    }
    setError(null);
    void onConfirm({
      reason: trimmed,
      durationDays: showDurationDays ? durationDays : undefined,
    });
  };

  const surface = dark
    ? 'bg-[#17171F] border-white/10 text-white'
    : 'bg-white border-slate-200 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-600';
  const inputCls = dark
    ? 'bg-[#0F1016] border-white/15 text-white placeholder:text-slate-500 focus:border-[#8B72FF]'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#6C4CF1]';

  const confirmBtnCls =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : tone === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : 'bg-[#6C4CF1] hover:bg-[#5A3BD9] text-white';

  const iconCls =
    tone === 'danger'
      ? dark
        ? 'bg-rose-500/15 text-rose-400'
        : 'bg-rose-50 text-rose-600'
      : dark
        ? 'bg-amber-500/15 text-amber-400'
        : 'bg-amber-50 text-amber-600';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
    >
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-md rounded-2xl border shadow-2xl ${surface}`}
      >
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconCls}`}
            >
              {tone === 'danger' ? (
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div>
              <h3 id="admin-confirm-title" className="text-base font-semibold leading-snug">
                {title}
              </h3>
              <p className={`mt-1 text-sm leading-relaxed ${muted}`}>{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancel action"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
              dark ? 'text-slate-400 hover:bg-white/10' : 'text-slate-500 hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-3">
          {showDurationDays && (
            <div>
              <label htmlFor="admin-suspend-days" className="mb-1.5 block text-xs font-semibold">
                Suspension duration
              </label>
              <ThemedSelect
                id="admin-suspend-days"
                title="Suspension duration"
                dark={dark}
                value={String(durationDays)}
                onChange={(val) => setDurationDays(Number(val))}
                options={[
                  { value: '1', label: '24 hours (1 day)' },
                  { value: '3', label: '3 days' },
                  { value: '7', label: '7 days' },
                  { value: '14', label: '14 days' },
                  { value: '30', label: '30 days' },
                ]}
                className="min-h-[40px]"
              />
            </div>
          )}

          <div>
            <label htmlFor="admin-confirm-reason" className="mb-1.5 block text-xs font-semibold">
              {reasonLabel} {requireReason && <span className="text-rose-500">*</span>}
            </label>
            <textarea
              id="admin-confirm-reason"
              rows={3}
              maxLength={400}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={reasonPlaceholder}
              className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${inputCls}`}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500"
            >
              {error}
            </p>
          )}
        </div>

        <div
          className={`flex items-center justify-end gap-2.5 border-t px-5 py-4 ${
            dark ? 'border-white/10' : 'border-slate-100'
          }`}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={`min-h-[40px] rounded-xl border px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${
              dark
                ? 'border-white/15 text-slate-200 hover:bg-white/10'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${confirmBtnCls}`}
          >
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
