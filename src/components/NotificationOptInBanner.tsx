import React, { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import {
  getCallNotificationPermission,
  requestCallNotificationPermission,
  setCallAlertsEnabled,
  setMessageAlertsEnabled,
} from '../utils/callNotification';
import { subscribeDeviceToWebPush } from '../services/pushService';

const DISMISS_STORAGE_KEY = 'mastiloop_notif_banner_dismissed_v1';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function wasDismissedRecently(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

interface NotificationOptInBannerProps {
  uid: string | null | undefined;
  onEnabled?: () => void;
}

export const NotificationOptInBanner: React.FC<NotificationOptInBannerProps> = ({
  uid,
  onEnabled,
}) => {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!uid) {
      setVisible(false);
      return;
    }
    const perm = getCallNotificationPermission();
    setVisible(perm === 'default' && !wasDismissedRecently());
  }, [uid]);

  if (!visible || !uid) return null;

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleAllow = async () => {
    setBusy(true);
    try {
      const perm = await requestCallNotificationPermission();
      if (perm === 'granted') {
        setCallAlertsEnabled(true);
        setMessageAlertsEnabled(true);
        await subscribeDeviceToWebPush(uid, { explicit: true }).catch(() => {});
        setVisible(false);
        onEnabled?.();
      } else {
        handleDismiss();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Enable notifications"
      className="mb-4 flex items-center gap-3 rounded-2xl border border-[#DDD7EE] bg-white px-3.5 py-3 shadow-sm"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] text-[#6C4CF1]">
        <BellRing className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug text-[#201C2B]">
          Turn on call &amp; message alerts
        </p>
        <p className="text-xs leading-snug text-[#716D7D]">
          Receive voice, video call, and chat notifications even when the app is closed.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAllow()}
          className="min-h-[36px] rounded-xl bg-[#6C4CF1] px-3.5 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {busy ? 'Enabling…' : 'Allow'}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notification prompt"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B] transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
