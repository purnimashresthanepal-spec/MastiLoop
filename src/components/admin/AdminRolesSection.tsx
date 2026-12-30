import React, { useState } from 'react';
import { Shield, Trash2, UserPlus } from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type { AdminActor, AdminRoleEntry } from '../../services/adminService';
import { removeAdminRole, upsertAdminRole } from '../../services/adminService';
import {
  ADMIN_ROLE_LABELS,
  canModifyAdminTarget,
  formatRelativeDateTime,
  type AdminRole,
} from '../../utils/adminLogic';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminRolesSectionProps {
  actor: AdminActor;
  admins: AdminRoleEntry[];
  loading: boolean;
  dark: boolean;
  onRefresh: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

export const AdminRolesSection: React.FC<AdminRolesSectionProps> = ({
  actor,
  admins,
  loading,
  dark,
  onRefresh,
  onToast,
}) => {
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<AdminRole>('moderator');
  const [saving, setSaving] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<AdminRoleEntry | null>(null);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = uid.trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanUid)) {
      onToast('Enter a valid Firebase User ID (UID).', 'warning');
      return;
    }
    const existing = admins.find((a) => a.uid === cleanUid) ?? null;
    const guard = canModifyAdminTarget({
      actorRole: actor.role,
      actorIsBootstrap: actor.isBootstrap,
      actorUid: actor.uid,
      targetUid: cleanUid,
      targetCurrentRole: existing?.role ?? null,
      nextRole: role,
    });
    if (!guard.allowed) {
      onToast(guard.reason || 'Action denied by role rules.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertAdminRole({
        actor,
        uid: cleanUid,
        email: email.trim(),
        displayName: displayName.trim() || 'Staff Member',
        role,
        active: true,
        isNew: !existing,
      });
      setUid('');
      setEmail('');
      setDisplayName('');
      setRole('moderator');
      onToast('Staff role updated and verified in Firestore.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to assign role.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (entry: AdminRoleEntry) => {
    const guard = canModifyAdminTarget({
      actorRole: actor.role,
      actorIsBootstrap: actor.isBootstrap,
      actorUid: actor.uid,
      targetUid: entry.uid,
      targetCurrentRole: entry.role,
      nextRole: entry.role,
    });
    if (!guard.allowed) {
      onToast(guard.reason || 'Action denied.', 'error');
      return;
    }
    try {
      await upsertAdminRole({
        actor,
        uid: entry.uid,
        email: entry.email,
        displayName: entry.displayName,
        role: entry.role,
        active: !entry.active,
        isNew: false,
      });
      onToast(`${entry.displayName} marked ${!entry.active ? 'active' : 'inactive'}.`, 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemove) return;
    setSaving(true);
    try {
      await removeAdminRole(actor, pendingRemove.uid, pendingRemove.email);
      setPendingRemove(null);
      onToast('Staff privileges removed.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Remove failed.', 'error');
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

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
      <form onSubmit={handleAssign} className={`space-y-4 rounded-2xl border p-5 lg:col-span-2 ${cardCls}`}>
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#6C4CF1]" />
          <h3 className="text-sm font-semibold">Assign Staff Role</h3>
        </div>
        <p className={`text-xs leading-relaxed ${mutedCls}`}>
          Roles are enforced strictly by Firestore security rules. Non-primary admins cannot promote themselves to Super Admin.
        </p>
        <div>
          <label htmlFor="adm-uid" className="mb-1 block text-xs font-semibold">
            Firebase User ID (UID)
          </label>
          <input
            id="adm-uid"
            type="text"
            required
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="Paste user UID from User Management"
            className={`h-10 w-full rounded-xl border px-3 font-mono text-xs ${inputCls}`}
          />
        </div>
        <div>
          <label htmlFor="adm-name" className="mb-1 block text-xs font-semibold">
            Display Name
          </label>
          <input
            id="adm-name"
            type="text"
            required
            maxLength={64}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Staff member name"
            className={`h-10 w-full rounded-xl border px-3 text-sm ${inputCls}`}
          />
        </div>
        <div>
          <label htmlFor="adm-email" className="mb-1 block text-xs font-semibold">
            Verified Email
          </label>
          <input
            id="adm-email"
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@example.com"
            className={`h-10 w-full rounded-xl border px-3 text-sm ${inputCls}`}
          />
        </div>
        <div>
          <label htmlFor="adm-role" className="mb-1 block text-xs font-semibold">
            Role
          </label>
          <ThemedSelect
            id="adm-role"
            title="Staff role"
            dark={dark}
            value={role}
            onChange={(val) => setRole(val as AdminRole)}
            options={[
              { value: 'moderator', label: 'Moderator (Reports & Content only)' },
              { value: 'support_agent', label: 'Support Agent (Tickets only)' },
              { value: 'admin', label: 'Admin (Users, Content, Reports, Analytics)' },
              ...(actor.isBootstrap
                ? [{ value: 'super_admin', label: 'Super Admin (Full access)' }]
                : []),
            ]}
            className="min-h-[40px]"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#6C4CF1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5A3BD9] disabled:opacity-50"
        >
          {saving ? 'Saving role…' : 'Save role assignment'}
        </button>
      </form>

      <div className={`space-y-4 rounded-2xl border p-5 lg:col-span-3 ${cardCls}`}>
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#6C4CF1]" />
          <h3 className="text-sm font-semibold">Active &amp; Configured Staff ({admins.length})</h3>
        </div>
        <div className={`rounded-xl border p-3 text-xs ${dark ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200' : 'border-indigo-200 bg-indigo-50 text-indigo-900'}`}>
          <strong>Primary Bootstrap Super Admin:</strong> Verified email locked in Firestore security rules ({actor.isBootstrap ? actor.email : 'Protected'}).
        </div>
        {loading && admins.length === 0 ? (
          <p className={`py-8 text-center text-sm ${mutedCls}`}>Loading staff records…</p>
        ) : admins.length === 0 ? (
          <p className={`py-8 text-center text-sm ${mutedCls}`}>
            No additional admin or moderator records have been added yet.
          </p>
        ) : (
          <ul className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
            {admins.map((entry) => {
              const canEdit = canModifyAdminTarget({
                actorRole: actor.role,
                actorIsBootstrap: actor.isBootstrap,
                actorUid: actor.uid,
                targetUid: entry.uid,
                targetCurrentRole: entry.role,
                nextRole: entry.role,
              }).allowed;
              return (
                <li key={entry.uid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{entry.displayName}</p>
                    <p className={`truncate text-xs ${mutedCls}`}>
                      {entry.email} · <span className="font-mono">{entry.uid.slice(0, 12)}…</span>
                    </p>
                    <p className={`text-[11px] ${mutedCls}`}>
                      {ADMIN_ROLE_LABELS[entry.role]} · Updated {formatRelativeDateTime(entry.updatedAtMs)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        entry.active
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-slate-500/15 text-slate-400'
                      }`}
                    >
                      {entry.active ? 'Active' : 'Disabled'}
                    </span>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(entry)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${inputCls}`}
                        >
                          {entry.active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingRemove(entry)}
                          aria-label="Remove staff role"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <AdminConfirmModal
        open={pendingRemove !== null}
        title={`Remove staff access for ${pendingRemove?.displayName}?`}
        description="They will immediately lose access to the Admin Dashboard and moderation rules."
        confirmLabel="Remove access"
        tone="danger"
        busy={saving}
        dark={dark}
        onCancel={() => setPendingRemove(null)}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
};
