import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  Eye,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type {
  AdminActor,
  AdminPostRecord,
  AdminReportRecord,
  AdminUserRecord,
} from '../../services/adminService';
import {
  deleteUserAccountRecord,
  fetchUserPostsForAdmin,
  fetchUserPrivateEmail,
  issueUserWarning,
  updateUserModerationStatus,
} from '../../services/adminService';
import {
  ACCOUNT_STATUS_OPTIONS,
  canPerformAdminAction,
  exportRowsToCsv,
  formatShortDate,
  type AccountStatus,
} from '../../utils/adminLogic';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminUsersSectionProps {
  actor: AdminActor;
  users: AdminUserRecord[];
  reports: AdminReportRecord[];
  globalSearch: string;
  hasMore: boolean;
  loading: boolean;
  dark: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onUserChanged: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

type ConfirmState =
  | { kind: 'suspend'; user: AdminUserRecord }
  | { kind: 'ban'; user: AdminUserRecord }
  | { kind: 'restore'; user: AdminUserRecord }
  | { kind: 'warn'; user: AdminUserRecord }
  | { kind: 'delete'; user: AdminUserRecord }
  | null;

export const AdminUsersSection: React.FC<AdminUsersSectionProps> = ({
  actor,
  users,
  reports,
  globalSearch,
  hasMore,
  loading,
  dark,
  onRefresh,
  onLoadMore,
  onUserChanged,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | 'all'>('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [selectedPosts, setSelectedPosts] = useState<AdminPostRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const canSuspendOrBan = canPerformAdminAction(actor.role, 'ban_user');
  const canWarn = canPerformAdminAction(actor.role, 'warn_user');
  const canDelete = canPerformAdminAction(actor.role, 'delete_user');
  const canViewEmail = canPerformAdminAction(actor.role, 'view_private_email');

  const countries = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.country) set.add(u.country);
    }
    return Array.from(set).sort();
  }, [users]);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.accountStatus !== statusFilter) return false;
      if (countryFilter !== 'all' && u.country !== countryFilter) return false;
      if (effectiveSearch) {
        const hay = `${u.displayName} ${u.username} ${u.uid} ${u.country}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [users, statusFilter, countryFilter, effectiveSearch]);

  const openUserDetail = async (user: AdminUserRecord) => {
    setSelectedUser(user);
    setSelectedEmail(null);
    setSelectedPosts([]);
    setDetailLoading(true);
    try {
      const [emailRes, postsRes] = await Promise.all([
        canViewEmail ? fetchUserPrivateEmail(user.uid) : Promise.resolve(null),
        fetchUserPostsForAdmin(user.uid),
      ]);
      setSelectedEmail(emailRes);
      setSelectedPosts(postsRes);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirm = async ({ reason, durationDays }: { reason: string; durationDays?: number }) => {
    if (!confirmState) return;
    setActionBusy(true);
    try {
      if (confirmState.kind === 'suspend') {
        await updateUserModerationStatus({
          actor,
          targetUid: confirmState.user.uid,
          accountStatus: 'suspended',
          reason,
          suspendDays: durationDays ?? 7,
        });
        onToast(`${confirmState.user.displayName} suspended for ${durationDays ?? 7} days.`, 'success');
      } else if (confirmState.kind === 'ban') {
        await updateUserModerationStatus({
          actor,
          targetUid: confirmState.user.uid,
          accountStatus: 'banned',
          reason,
        });
        onToast(`${confirmState.user.displayName} permanently banned.`, 'success');
      } else if (confirmState.kind === 'restore') {
        await updateUserModerationStatus({
          actor,
          targetUid: confirmState.user.uid,
          accountStatus: 'active',
          reason: reason || 'Account restored to active',
        });
        onToast(`${confirmState.user.displayName} restored to active.`, 'success');
      } else if (confirmState.kind === 'warn') {
        await issueUserWarning({
          actor,
          targetUid: confirmState.user.uid,
          reason,
        });
        onToast(`Warning issued to ${confirmState.user.displayName}.`, 'warning');
      } else if (confirmState.kind === 'delete') {
        await deleteUserAccountRecord({
          actor,
          targetUid: confirmState.user.uid,
          reason,
        });
        setSelectedUser(null);
        onToast(`Account record deleted for ${confirmState.user.displayName}.`, 'success');
      }
      setConfirmState(null);
      onUserChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportRowsToCsv(
      ['UID', 'Display Name', 'Username', 'Country', 'Status', 'Warnings', 'Friends', 'Posts', 'Joined'],
      filteredUsers.map((u) => [
        u.uid,
        u.displayName,
        u.username,
        u.country,
        u.accountStatus,
        u.warningCount,
        u.friendsCount,
        u.postsCount,
        formatShortDate(u.createdAtMs),
      ]),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mastiloop-users-${Date.now()}.csv`;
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

  const statusPill = (st: AccountStatus) =>
    st === 'banned'
      ? 'bg-rose-500/15 text-rose-500'
      : st === 'suspended'
        ? 'bg-amber-500/15 text-amber-500'
        : st === 'pending_review'
          ? 'bg-sky-500/15 text-sky-500'
          : 'bg-emerald-500/15 text-emerald-500';

  const userReports = selectedUser
    ? reports.filter((r) => r.targetId === selectedUser.uid || r.reporterUid === selectedUser.uid)
    : [];

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedCls}`} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, username, country, or UID…"
              className={`h-10 w-full rounded-xl border pl-9 pr-3 text-sm focus:border-[#6C4CF1] focus:outline-none ${inputCls}`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-[150px]">
              <ThemedSelect
                title="Filter by status"
                ariaLabel="Filter by status"
                dark={dark}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as AccountStatus | 'all')}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...ACCOUNT_STATUS_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label })),
                ]}
                className="min-h-[40px]"
              />
            </div>
            <div className="w-[150px]">
              <ThemedSelect
                title="Filter by country"
                ariaLabel="Filter by country"
                dark={dark}
                value={countryFilter}
                onChange={setCountryFilter}
                options={[
                  { value: 'all', label: 'All countries' },
                  ...countries.map((c) => ({ value: c, label: c })),
                ]}
                className="min-h-[40px]"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${inputCls}`}
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${inputCls}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className={`overflow-hidden rounded-2xl border ${cardCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className={dark ? 'bg-white/5 text-slate-400' : 'bg-slate-50 text-slate-600'}>
              <tr className="text-xs font-semibold uppercase tracking-wide">
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Posts</th>
                <th className="px-4 py-3 text-right">Friends</th>
                <th className="px-4 py-3 text-right">Warnings</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={8} className={`px-4 py-10 text-center text-sm ${mutedCls}`}>
                    Loading users from Firestore…
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className={`px-4 py-10 text-center text-sm ${mutedCls}`}>
                    No users match your current filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.uid} className={dark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50/80'}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt={u.displayName}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span
                            style={{ backgroundColor: u.avatarColor }}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                          >
                            {u.avatarInitials}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{u.displayName}</p>
                          <p className={`truncate text-xs ${mutedCls}`}>
                            @{u.username || 'user'} · {u.uid.slice(0, 10)}…
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">{u.country}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusPill(u.accountStatus)}`}
                      >
                        {u.accountStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">{u.postsCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">{u.friendsCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">{u.warningCount}</td>
                    <td className={`px-4 py-3 text-xs ${mutedCls}`}>{formatShortDate(u.createdAtMs)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openUserDetail(u)}
                          title="Inspect profile"
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                            dark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                          }`}
                        >
                          <Eye className="h-4 w-4 text-[#6C4CF1]" />
                        </button>
                        {canWarn && (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'warn', user: u })}
                            title="Issue warning"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                              dark ? 'hover:bg-white/10' : 'hover:bg-amber-50'
                            }`}
                          >
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                          </button>
                        )}
                        {canSuspendOrBan && u.accountStatus === 'active' && (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'suspend', user: u })}
                            title="Suspend temporarily"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                              dark ? 'hover:bg-white/10' : 'hover:bg-amber-50'
                            }`}
                          >
                            <ShieldAlert className="h-4 w-4 text-amber-600" />
                          </button>
                        )}
                        {canSuspendOrBan && u.accountStatus !== 'banned' && (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'ban', user: u })}
                            title="Ban permanently"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                              dark ? 'hover:bg-white/10' : 'hover:bg-rose-50'
                            }`}
                          >
                            <Ban className="h-4 w-4 text-rose-500" />
                          </button>
                        )}
                        {canSuspendOrBan && u.accountStatus !== 'active' && (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'restore', user: u })}
                            title="Restore active account"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                              dark ? 'hover:bg-white/10' : 'hover:bg-emerald-50'
                            }`}
                          >
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className={`border-t px-4 py-3 text-center ${dark ? 'border-white/10' : 'border-slate-100'}`}>
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loading}
              className="rounded-xl bg-[#6C4CF1]/10 px-4 py-2 text-xs font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1]/20 disabled:opacity-50"
            >
              {loading ? 'Loading more…' : 'Load more users'}
            </button>
          </div>
        )}
      </div>

      {/* User Detail Slide-over */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-[80] flex justify-end bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`flex h-dvh w-full max-w-lg flex-col overflow-y-auto border-l shadow-2xl ${
              dark ? 'border-white/10 bg-[#12131B] text-white' : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div className="relative h-32 w-full shrink-0 bg-gradient-to-r from-[#6C4CF1] to-[#22C7B8]">
              {selectedUser.coverPhotoURL && (
                <img
                  src={selectedUser.coverPhotoURL}
                  alt={`${selectedUser.displayName} cover`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close user inspector"
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="-mt-12 flex items-end gap-3">
                {selectedUser.photoURL ? (
                  <img
                    src={selectedUser.photoURL}
                    alt={selectedUser.displayName}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full border-4 border-white object-cover shadow-md"
                  />
                ) : (
                  <span
                    style={{ backgroundColor: selectedUser.avatarColor }}
                    className="inline-flex h-16 w-16 items-center justify-center rounded-full border-4 border-white text-lg font-bold text-white shadow-md"
                  >
                    {selectedUser.avatarInitials}
                  </span>
                )}
                <div className="min-w-0 pb-1">
                  <h3 className="truncate text-lg font-semibold">{selectedUser.displayName}</h3>
                  <p className={`truncate text-xs ${mutedCls}`}>@{selectedUser.username || 'user'}</p>
                </div>
              </div>

              <div className={`grid grid-cols-2 gap-3 rounded-xl border p-3.5 text-xs ${dark ? 'border-white/10 bg-white/5' : 'border-slate-100 bg-slate-50'}`}>
                <div>
                  <span className={mutedCls}>User ID</span>
                  <p className="mt-0.5 break-all font-mono text-[11px]">{selectedUser.uid}</p>
                </div>
                <div>
                  <span className={mutedCls}>Account Status</span>
                  <p className="mt-0.5 font-semibold capitalize">{selectedUser.accountStatus.replace('_', ' ')}</p>
                </div>
                <div>
                  <span className={mutedCls}>Country / Language</span>
                  <p className="mt-0.5 font-medium">{selectedUser.country} · {selectedUser.language}</p>
                </div>
                <div>
                  <span className={mutedCls}>Joined</span>
                  <p className="mt-0.5 font-medium">{formatShortDate(selectedUser.createdAtMs)}</p>
                </div>
                <div>
                  <span className={mutedCls}>Warnings / Games</span>
                  <p className="mt-0.5 font-medium tabular-nums">{selectedUser.warningCount} warnings · {selectedUser.gamesPlayed} games</p>
                </div>
                <div>
                  <span className={mutedCls}>Email (Super Admin only)</span>
                  <p className="mt-0.5 flex items-center gap-1 break-all font-medium">
                    <Mail className="h-3 w-3 shrink-0" />
                    {canViewEmail ? (detailLoading ? 'Loading…' : selectedEmail || 'Not recorded') : 'Restricted'}
                  </p>
                </div>
              </div>

              {selectedUser.moderationReason && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300">
                  <strong>Moderation note:</strong> {selectedUser.moderationReason}
                </div>
              )}

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6C4CF1]">
                  Recent Posts ({selectedPosts.length})
                </h4>
                {detailLoading ? (
                  <p className={`text-xs ${mutedCls}`}>Loading posts…</p>
                ) : selectedPosts.length === 0 ? (
                  <p className={`text-xs ${mutedCls}`}>No posts found for this user.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {selectedPosts.slice(0, 6).map((p) => (
                      <div key={p.id} className="relative overflow-hidden rounded-lg bg-slate-200 aspect-square">
                        {p.imageUrl && (
                          <img src={p.imageUrl} alt={p.caption || 'Post'} className="h-full w-full object-cover" />
                        )}
                        {p.moderationStatus === 'removed' && (
                          <span className="absolute inset-0 flex items-center justify-center bg-rose-950/75 text-[10px] font-bold text-white">
                            Removed
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6C4CF1]">
                  Linked Safety Reports ({userReports.length})
                </h4>
                {userReports.length === 0 ? (
                  <p className={`text-xs ${mutedCls}`}>No loaded reports linked to this account.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {userReports.slice(0, 5).map((r) => (
                      <li key={r.id} className={`rounded-xl border p-2.5 ${dark ? 'border-white/10' : 'border-slate-200'}`}>
                        <span className="font-semibold">{r.reason}</span> · <span className="capitalize">{r.status}</span>
                        {r.details && <p className={`mt-1 ${mutedCls}`}>{r.details}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {canWarn && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'warn', user: selectedUser })}
                    className="rounded-xl bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-600 hover:bg-amber-500/25"
                  >
                    Issue warning
                  </button>
                )}
                {canSuspendOrBan && selectedUser.accountStatus === 'active' && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'suspend', user: selectedUser })}
                    className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Suspend
                  </button>
                )}
                {canSuspendOrBan && selectedUser.accountStatus !== 'banned' && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'ban', user: selectedUser })}
                    className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Ban permanently
                  </button>
                )}
                {canSuspendOrBan && selectedUser.accountStatus !== 'active' && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'restore', user: selectedUser })}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Restore account
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'delete', user: selectedUser })}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete profile
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <AdminConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.kind === 'ban'
            ? `Permanently ban ${confirmState.user.displayName}?`
            : confirmState?.kind === 'suspend'
              ? `Suspend ${confirmState.user.displayName}?`
              : confirmState?.kind === 'restore'
                ? `Restore ${confirmState.user.displayName}?`
                : confirmState?.kind === 'warn'
                  ? `Issue warning to ${confirmState.user.displayName}?`
                  : confirmState?.kind === 'delete'
                    ? `Delete ${confirmState.user.displayName}'s profile record?`
                    : ''
        }
        description={
          confirmState?.kind === 'delete'
            ? 'This removes the public Firestore user profile document. This cannot be undone and is recorded in the immutable audit log.'
            : 'This action is logged permanently in the moderation audit trail.'
        }
        confirmLabel={
          confirmState?.kind === 'ban'
            ? 'Ban user'
            : confirmState?.kind === 'suspend'
              ? 'Suspend user'
              : confirmState?.kind === 'restore'
                ? 'Restore account'
                : confirmState?.kind === 'warn'
                  ? 'Send warning'
                  : 'Delete record'
        }
        tone={confirmState?.kind === 'restore' ? 'primary' : confirmState?.kind === 'warn' || confirmState?.kind === 'suspend' ? 'warning' : 'danger'}
        requireReason={confirmState?.kind !== 'restore'}
        showDurationDays={confirmState?.kind === 'suspend'}
        busy={actionBusy}
        dark={dark}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
};
