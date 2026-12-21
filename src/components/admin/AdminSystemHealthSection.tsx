import React, { useEffect, useState } from 'react';
import { Activity, Bell, CheckCircle2, Database, RefreshCw, Server, XCircle } from 'lucide-react';
import {
  getRuntimeErrors,
  runSystemHealthCheck,
  type RuntimeErrorEntry,
  type SystemHealthSnapshot,
} from '../../services/adminService';
import { formatRelativeDateTime } from '../../utils/adminLogic';

interface AdminSystemHealthSectionProps {
  dark: boolean;
}

export const AdminSystemHealthSection: React.FC<AdminSystemHealthSectionProps> = ({ dark }) => {
  const [health, setHealth] = useState<SystemHealthSnapshot | null>(null);
  const [errors, setErrors] = useState<RuntimeErrorEntry[]>([]);
  const [checking, setChecking] = useState(false);

  const runProbe = async () => {
    setChecking(true);
    try {
      const snap = await runSystemHealthCheck();
      setHealth(snap);
      setErrors(getRuntimeErrors());
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void runProbe();
  }, []);

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';

  const statusRow = (label: string, ok: boolean | null, detail: string, Icon: React.ElementType) => (
    <div className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${cardCls}`}>
      <div className="flex items-center gap-3">
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${
            ok === true
              ? 'bg-emerald-500/15 text-emerald-500'
              : ok === false
                ? 'bg-rose-500/15 text-rose-500'
                : 'bg-slate-500/15 text-slate-400'
          }`}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-semibold">{label}</p>
          <p className={`text-xs ${mutedCls}`}>{detail}</p>
        </div>
      </div>
      {ok === true ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Healthy
        </span>
      ) : ok === false ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-500">
          <XCircle className="h-3.5 w-3.5" />
          Issue
        </span>
      ) : (
        <span className="rounded-full bg-slate-500/15 px-2.5 py-0.5 text-xs font-semibold text-slate-400">
          Unavailable
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${cardCls}`}>
        <div>
          <h3 className="text-sm font-semibold">Live Service &amp; Connectivity Diagnostics</h3>
          <p className={`text-xs ${mutedCls}`}>
            {health
              ? `Last checked: ${formatRelativeDateTime(health.checkedAtMs)}`
              : 'Running initial probe…'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runProbe()}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5A3BD9] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          Re-run checks
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {statusRow(
          'Firebase Firestore',
          health?.firestoreConnected ?? null,
          health?.firestoreLatencyMs !== null && health?.firestoreLatencyMs !== undefined
            ? `Read latency: ${health.firestoreLatencyMs} ms`
            : health?.firestoreError || 'Checking database connection…',
          Database,
        )}
        {statusRow(
          'Application Server & WebRTC Signaling',
          health?.apiHealthy ?? null,
          health?.activeCallChannels !== null && health?.activeCallChannels !== undefined
            ? `Active call rooms: ${health.activeCallChannels} · Relays: ${health.activeRelayChannels ?? 0}`
            : 'Checking /api/health endpoint…',
          Server,
        )}
        {statusRow(
          'Web Push Notification Service',
          health?.pushConfigured ?? null,
          health?.pushConfigured === true
            ? 'VAPID push server configured'
            : health?.pushConfigured === false
              ? 'Not configured on server environment'
              : 'Status unavailable',
          Bell,
        )}
        {statusRow(
          'Client Session Runtime Errors',
          errors.length === 0,
          `${errors.length} captured error(s) in current admin session`,
          Activity,
        )}
      </div>

      <div className={`rounded-2xl border p-5 ${cardCls}`}>
        <h3 className="text-sm font-semibold">Unavailable Server-Level Quotas</h3>
        <p className={`mt-1 text-xs leading-relaxed ${mutedCls}`}>
          Storage byte totals, Firebase Auth error streams, and historical database quota meters require Google Cloud Monitoring / Firebase Console access and are intentionally not guessed or exposed via frontend secrets.
        </p>
      </div>

      <div className={`rounded-2xl border p-5 ${cardCls}`}>
        <h3 className="mb-3 text-sm font-semibold">Session Error Buffer ({errors.length})</h3>
        {errors.length === 0 ? (
          <p className={`py-6 text-center text-xs ${mutedCls}`}>No runtime or Firestore errors captured in this session.</p>
        ) : (
          <ul className={`divide-y text-xs ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
            {errors.map((err) => (
              <li key={err.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase text-rose-500">{err.source}</span>
                  <span className={mutedCls}>{formatRelativeDateTime(err.timestampMs)}</span>
                </div>
                <p className="mt-0.5 break-all">{err.message}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
