const MEDIA_ACCESS_STORAGE_KEY = 'mastiloop_media_access_v1';

export type StoredMediaAccess = 'none' | 'audio' | 'both';

function readStoredMediaAccess(): StoredMediaAccess {
  if (typeof window === 'undefined') return 'none';
  try {
    const raw = window.localStorage.getItem(MEDIA_ACCESS_STORAGE_KEY);
    if (raw === 'both' || raw === 'audio') return raw;
    return 'none';
  } catch {
    return 'none';
  }
}

export function markMediaAccessGranted(mode: 'voice' | 'video'): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readStoredMediaAccess();
    const next: StoredMediaAccess =
      mode === 'video' || current === 'both' ? 'both' : 'audio';
    window.localStorage.setItem(MEDIA_ACCESS_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
}

async function queryBrowserPermission(
  name: 'microphone' | 'camera',
): Promise<PermissionState | 'unsupported'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unsupported';
  }
  try {
    const result = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return result.state;
  } catch {
    return 'unsupported';
  }
}

function stopMediaStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  });
}

/**
 * Checks whether microphone (and camera for video calls) has already been granted
 * either by the browser Permissions API or by our one-time setup flow.
 */
export async function hasMediaAccessForMode(mode: 'voice' | 'video'): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return false;
  }
  const stored = readStoredMediaAccess();
  const micState = await queryBrowserPermission('microphone');
  if (micState === 'denied') return false;

  if (mode === 'voice') {
    return micState === 'granted' || (micState === 'unsupported' && (stored === 'audio' || stored === 'both'));
  }

  const camState = await queryBrowserPermission('camera');
  if (camState === 'denied') return false;

  const micOk =
    micState === 'granted' || (micState === 'unsupported' && (stored === 'audio' || stored === 'both'));
  const camOk = camState === 'granted' || (camState === 'unsupported' && stored === 'both');
  return micOk && camOk;
}

/**
 * Requests microphone and camera access once upfront during first-open setup,
 * then immediately stops the preview tracks so hardware lights turn off.
 */
export async function requestMicAndCameraAccessOnce(): Promise<{
  audio: boolean;
  video: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { audio: false, video: false };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    stopMediaStreamTracks(stream);
    markMediaAccessGranted('video');
    return { audio: true, video: true };
  } catch {
    // Device may lack a camera or user only allowed mic — try audio-only fallback.
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stopMediaStreamTracks(audioStream);
      markMediaAccessGranted('voice');
      return { audio: true, video: false };
    } catch {
      return { audio: false, video: false };
    }
  }
}
