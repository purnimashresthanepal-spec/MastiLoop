import React, { useEffect, useState } from 'react';
import { Save, Settings } from 'lucide-react';
import type { AdminActor, SystemSettingsRecord } from '../../services/adminService';
import { DEFAULT_SYSTEM_SETTINGS, saveSystemSettings } from '../../services/adminService';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminSettingsSectionProps {
  actor: AdminActor;
  settings: SystemSettingsRecord | null;
  dark: boolean;
  onRefresh: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  actor,
  settings,
  dark,
  onRefresh,
  onToast,
}) => {
  const [form, setForm] = useState(settings ?? DEFAULT_SYSTEM_SETTINGS);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings ?? DEFAULT_SYSTEM_SETTINGS);
  }, [settings]);

  const handleConfirmSave = async () => {
    setSaving(true);
    try {
      await saveSystemSettings(
        actor,
        {
          maintenanceMode: form.maintenanceMode,
          allowNewRegistrations: form.allowNewRegistrations,
          allowPublicPosts: form.allowPublicPosts,
          allowStories: form.allowStories,
          allowVoiceVideoCalls: form.allowVoiceVideoCalls,
          reportAutoReviewThreshold: form.reportAutoReviewThreshold,
          supportEmail: form.supportEmail,
          announcementBanner: form.announcementBanner,
        },
        settings !== null,
      );
      setConfirmOpen(false);
      onToast('Platform settings saved and logged.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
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

  const toggles: Array<{
    key:
      | 'maintenanceMode'
      | 'allowNewRegistrations'
      | 'allowPublicPosts'
      | 'allowStories'
      | 'allowVoiceVideoCalls';
    title: string;
    desc: string;
  }> = [
    { key: 'maintenanceMode', title: 'Maintenance Mode', desc: 'Display a platform maintenance banner to users.' },
    { key: 'allowNewRegistrations', title: 'Allow New Registrations', desc: 'Enable onboarding for newly signed-up accounts.' },
    { key: 'allowPublicPosts', title: 'Allow Public Posts & Reels', desc: 'Permit publishing new public feed posts and Reels.' },
    { key: 'allowStories', title: 'Allow 24-Hour Stories', desc: 'Permit uploading new image statuses.' },
    { key: 'allowVoiceVideoCalls', title: 'Allow Voice & Video Calls', desc: 'Global toggle for real-time call availability.' },
  ];

  return (
    <div className="max-w-3xl space-y-5">
      <div className={`rounded-2xl border p-6 space-y-5 ${cardCls}`}>
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-[#6C4CF1]" />
          <h3 className="text-sm font-semibold">Global Platform Configuration (Super Admin Only)</h3>
        </div>

        <div className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
          {toggles.map((t) => (
            <label key={t.key} className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
              <div>
                <p className="text-sm font-semibold">{t.title}</p>
                <p className={`text-xs ${mutedCls}`}>{t.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={form[t.key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [t.key]: e.target.checked }))}
                className="h-5 w-5 shrink-0 accent-[#6C4CF1]"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cfg-threshold" className="mb-1 block text-xs font-semibold">
              Report auto-review threshold
            </label>
            <input
              id="cfg-threshold"
              type="number"
              min={1}
              max={100}
              value={form.reportAutoReviewThreshold}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  reportAutoReviewThreshold: Number(e.target.value) || 1,
                }))
              }
              className={`h-10 w-full rounded-xl border px-3 text-sm tabular-nums ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cfg-support-email" className="mb-1 block text-xs font-semibold">
              Public support contact email
            </label>
            <input
              id="cfg-support-email"
              type="email"
              maxLength={254}
              value={form.supportEmail}
              onChange={(e) => setForm((prev) => ({ ...prev, supportEmail: e.target.value }))}
              placeholder="support@mastiloop.app"
              className={`h-10 w-full rounded-xl border px-3 text-sm ${inputCls}`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="cfg-banner" className="mb-1 block text-xs font-semibold">
            Global announcement banner (optional)
          </label>
          <input
            id="cfg-banner"
            type="text"
            maxLength={240}
            value={form.announcementBanner}
            onChange={(e) => setForm((prev) => ({ ...prev, announcementBanner: e.target.value }))}
            placeholder="Shown at the top of MastiLoop when non-empty…"
            className={`h-10 w-full rounded-xl border px-3 text-sm ${inputCls}`}
          />
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6C4CF1] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5A3BD9]"
          >
            <Save className="h-4 w-4" />
            Save platform settings
          </button>
        </div>
      </div>

      <AdminConfirmModal
        open={confirmOpen}
        title="Save global platform settings?"
        description="These configuration flags apply across MastiLoop and are recorded permanently in the admin audit log."
        confirmLabel="Save changes"
        tone="warning"
        busy={saving}
        dark={dark}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmSave()}
      />
    </div>
  );
};
