import React, { useEffect, useState } from 'react';
import { BellRing, Mic, Video, X } from 'lucide-react';
import {
  getCallNotificationPermission,
  requestCallNotificationPermission,
  setCallAlertsEnabled,
  setMessageAlertsEnabled,
} from '../utils/callNotification';
import {
  hasMediaAccessForMode,
  requestMicAndCameraAccessOnce,
} from '../utils/mediaPermissions';
import { subscribeDeviceToWebPush } from '../services/pushService';
import { unlockCallAudioContext } from '../utils/soundEffects';

const PROMPT_SEEN_STORAGE_KEY = 'mastiloop_all_perms_prompt_seen_v1';

function hasSeenPrompt(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(PROMPT_SEEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function markPromptSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROMPT_SEEN_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage errors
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
    if (hasSeenPrompt()) {
      setVisible(false);
      return;
    }
    let cancelled = false;
    const checkNeeded = async () => {
      const notifPerm = getCallNotificationPermission();
      const mediaReady = await hasMediaAccessForMode('video');
      if (cancelled) return;
      const needsNotif = notifPerm === 'default';
      setVisible(needsNotif || !mediaReady);
    };
    void checkNeeded();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (!visible || !uid) return null;

  const handleDismiss = () => {
    markPromptSeen();
    setVisible(false);
  };

  const handleAllow = async () => {
    unlockCallAudioContext();
    setBusy(true);
    try {
      const notifPerm = getCallNotificationPermission();
      let notifGranted = notifPerm === 'granted';
      if (notifPerm === 'default') {
        const requested = await requestCallNotificationPermission();
        notifGranted = requested === 'granted';
      }
      if (notifGranted) {
        setCallAlertsEnabled(true);
        setMessageAlertsEnabled(true);
        await subscribeDeviceToWebPush(uid, { explicit: true }).catch(() => {});
      }

      const media = await requestMicAndCameraAccessOnce();
      markPromptSeen();
      setVisible(false);
      if (notifGranted || media.audio || media.video) {
        onEnabled?.();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-prompt-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          handleDismiss();
        }
      }}
    >
      <div className="relative w-full max-w-sm rounded-3xl border border-[#DDD7EE] bg-white p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={handleDismiss}
          disabled={busy}
          aria-label="Close permission prompt"
          className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B] disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-auto mb-4 flex items-center justify-center gap-2.5">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#6C4CF1]">
            <BellRing className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8FAF8] text-[#118C81]">
            <Mic className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4F4] text-[#D93D43]">
            <Video className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>

        <h2
          id="notif-prompt-title"
          className="text-lg font-bold tracking-tight text-[#201C2B]"
        >
          Allow notifications &amp; calls
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#716D7D]">
          Allow alerts, background notifications, microphone, and camera once so voice and video calls start right away without asking every time.
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllow()}
            className="min-h-[44px] w-full rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 transition-colors"
          >
            {busy ? 'Setting up…' : 'Allow'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDismiss}
            className="min-h-[40px] w-full rounded-xl border border-[#E7E3F3] bg-white px-4 text-sm font-medium text-[#716D7D] hover:bg-[#F8F7FC] hover:text-[#201C2B] disabled:opacity-60 transition-colors"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
};
