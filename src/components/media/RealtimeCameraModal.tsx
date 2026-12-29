import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  SwitchCamera,
  Video,
  X,
} from 'lucide-react';
import { getNextCameraFacing, shouldMirrorLocalVideo, type CameraFacingMode } from '../../utils/callLogic';
import { pickSupportedVideoRecorderMime } from '../../utils/mediaUploadLogic';

export type CameraCaptureMode = 'photo' | 'video';

export interface RealtimeCameraCaptureResult {
  file: File;
  kind: 'image' | 'video';
}

interface RealtimeCameraModalProps {
  initialMode?: CameraCaptureMode;
  allowPhoto?: boolean;
  allowVideo?: boolean;
  maxDurationSec?: number;
  confirmLabel?: string;
  onCapture: (result: RealtimeCameraCaptureResult) => void;
  onClose: () => void;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function pickCameraConstraints(facing: CameraFacingMode, withAudio: boolean): MediaStreamConstraints {
  return {
    video: {
      facingMode: { ideal: facing },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: withAudio
      ? {
          echoCancellation: true,
          noiseSuppression: true,
        }
      : false,
  };
}

export const RealtimeCameraModal: React.FC<RealtimeCameraModalProps> = ({
  initialMode = 'photo',
  allowPhoto = true,
  allowVideo = true,
  maxDurationSec = 60,
  confirmLabel,
  onCapture,
  onClose,
}) => {
  const resolvedInitialMode: CameraCaptureMode =
    initialMode === 'video' && allowVideo
      ? 'video'
      : initialMode === 'photo' && allowPhoto
        ? 'photo'
        : allowVideo
          ? 'video'
          : 'photo';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const nativePhotoFallbackRef = useRef<HTMLInputElement | null>(null);
  const nativeVideoFallbackRef = useRef<HTMLInputElement | null>(null);
  const activePreviewUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<CameraCaptureMode>(resolvedInitialMode);
  const [facing, setFacing] = useState<CameraFacingMode>('environment');
  const [micEnabled, setMicEnabled] = useState(true);
  const [starting, setStarting] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [noAudioNotice, setNoAudioNotice] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [captured, setCaptured] = useState<{
    file: File;
    kind: 'image' | 'video';
    previewUrl: string;
  } | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    const active = streamRef.current;
    if (active) {
      active.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.srcObject = null;
      } catch {
        // Ignore teardown issues
      }
    }
  }, []);

  const revokePreview = useCallback(() => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    }
  }, []);

  const startCamera = useCallback(
    async (targetFacing: CameraFacingMode, targetMode: CameraCaptureMode, wantMic: boolean) => {
      stopStream();
      setStarting(true);
      setCameraError(null);
      setNoAudioNotice(false);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStarting(false);
        setCameraError('Live camera is not available in this browser. Tap below to use your phone camera.');
        return;
      }

      const needsAudio = targetMode === 'video' && wantMic;
      let acquired: MediaStream | null = null;
      let fellBackWithoutAudio = false;

      try {
        acquired = await navigator.mediaDevices.getUserMedia(
          pickCameraConstraints(targetFacing, needsAudio),
        );
      } catch (err) {
        if (needsAudio) {
          try {
            acquired = await navigator.mediaDevices.getUserMedia(
              pickCameraConstraints(targetFacing, false),
            );
            fellBackWithoutAudio = true;
          } catch {
            acquired = null;
          }
        }
        if (!acquired) {
          try {
            // Final relaxed fallback for older mobile WebViews / single-camera laptops
            acquired = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            if (needsAudio) fellBackWithoutAudio = true;
          } catch (finalErr) {
            const name =
              finalErr && typeof finalErr === 'object' && 'name' in finalErr
                ? String((finalErr as { name?: unknown }).name)
                : err && typeof err === 'object' && 'name' in err
                  ? String((err as { name?: unknown }).name)
                  : '';
            setStarting(false);
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
              setCameraError(
                'Camera permission was denied. Allow camera access in your browser/app settings, or use your phone camera below.',
              );
            } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
              setCameraError('No camera was found on this device. Use your phone camera or gallery instead.');
            } else {
              setCameraError('Could not start the live camera right now. Try again or use your phone camera.');
            }
            return;
          }
        }
      }

      streamRef.current = acquired;
      setNoAudioNotice(fellBackWithoutAudio);

      const video = videoRef.current;
      if (video) {
        video.srcObject = acquired;
        try {
          await video.play();
        } catch {
          // Autoplay promise may reject transiently until metadata arrives
        }
      }
      setStarting(false);
    },
    [stopStream],
  );

  // Start / restart stream whenever facing, mode, mic, or review state changes
  useEffect(() => {
    if (captured) return;
    void startCamera(facing, mode, micEnabled);
    return () => {
      stopStream();
    };
  }, [captured, facing, micEnabled, mode, startCamera, stopStream]);

  // Global cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimer();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore teardown errors
        }
      }
      stopStream();
      revokePreview();
    };
  }, [clearTimer, revokePreview, stopStream]);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleFlipCamera = () => {
    if (isRecording || starting) return;
    setFacing((prev) => getNextCameraFacing(prev));
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current || starting) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    if (width <= 0 || height <= 0) return;

    setShutterFlash(true);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setShutterFlash(false), 160);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Could not capture photo on this device. Use your phone camera instead.');
      return;
    }

    if (shouldMirrorLocalVideo(facing)) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          setCameraError('Could not save the captured photo. Please try again.');
          return;
        }
        const file = new File([blob], `camera_${Date.now()}.jpg`, {
          type: blob.type || 'image/jpeg',
          lastModified: Date.now(),
        });
        revokePreview();
        const previewUrl = URL.createObjectURL(file);
        activePreviewUrlRef.current = previewUrl;
        stopStream();
        setCaptured({ file, kind: 'image', previewUrl });
      },
      'image/jpeg',
      0.92,
    );
  };

  const stopRecording = useCallback(() => {
    clearTimer();
    setIsRecording(false);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }, [clearTimer]);

  const handleStartRecording = () => {
    const stream = streamRef.current;
    if (!stream || starting || isRecording) return;

    if (typeof MediaRecorder === 'undefined') {
      setCameraError('In-app video recording is not supported on this browser. Tap below to use your phone camera.');
      return;
    }

    const mimeType =
      typeof MediaRecorder.isTypeSupported === 'function'
        ? pickSupportedVideoRecorderMime((m) => MediaRecorder.isTypeSupported(m))
        : null;

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        setCameraError('Could not start video recording here. Tap below to use your phone camera.');
        return;
      }
    }

    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onerror = () => {
      clearTimer();
      setIsRecording(false);
      setCameraError('Video recording stopped unexpectedly. Please try again.');
    };
    recorder.onstop = () => {
      clearTimer();
      setIsRecording(false);
      recorderRef.current = null;
      const chunks = chunksRef.current;
      chunksRef.current = [];
      if (chunks.length === 0) {
        setCameraError('Recorded clip was empty. Please hold/record for at least a second.');
        return;
      }
      const chosenMime = (recorder.mimeType || mimeType || 'video/mp4').split(';')[0].trim();
      const ext = chosenMime.includes('webm') ? '.webm' : '.mp4';
      const blob = new Blob(chunks, { type: chosenMime || 'video/mp4' });
      const file = new File([blob], `camera_${Date.now()}${ext}`, {
        type: chosenMime || 'video/mp4',
        lastModified: Date.now(),
      });
      revokePreview();
      const previewUrl = URL.createObjectURL(file);
      activePreviewUrlRef.current = previewUrl;
      stopStream();
      setCaptured({ file, kind: 'video', previewUrl });
    };

    recorderRef.current = recorder;
    setElapsedSec(0);
    setCameraError(null);
    setIsRecording(true);
    try {
      recorder.start(250);
    } catch {
      setIsRecording(false);
      recorderRef.current = null;
      setCameraError('Could not start video recording. Use your phone camera below.');
      return;
    }

    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const nextSec = (Date.now() - startedAt) / 1000;
      if (nextSec >= maxDurationSec) {
        setElapsedSec(maxDurationSec);
        stopRecording();
      } else {
        setElapsedSec(nextSec);
      }
    }, 200);
  };

  const handleRetake = () => {
    revokePreview();
    setCaptured(null);
    setElapsedSec(0);
    setCameraError(null);
  };

  const handleConfirm = () => {
    if (!captured) return;
    const result: RealtimeCameraCaptureResult = {
      file: captured.file,
      kind: captured.kind,
    };
    revokePreview();
    stopStream();
    onCapture(result);
    onClose();
  };

  const handleNativeFallbackFile = (
    event: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video',
  ) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    stopStream();
    onCapture({ file, kind });
    onClose();
  };

  const isMirrored = shouldMirrorLocalVideo(facing);
  const progressRatio = Math.min(1, maxDurationSec > 0 ? elapsedSec / maxDurationSec : 0);
  const ringCircumference = 2 * Math.PI * 36;
  const resolvedConfirmLabel =
    confirmLabel || (captured?.kind === 'video' ? 'Use video' : 'Use photo');

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Realtime camera"
      data-testid="realtime-camera-modal"
      className="fixed inset-0 z-[100] flex flex-col bg-black text-white select-none"
    >
      {/* Native device camera fallbacks */}
      <input
        ref={nativePhotoFallbackRef}
        type="file"
        accept="image/*"
        capture={facing}
        onChange={(e) => handleNativeFallbackFile(e, 'image')}
        className="hidden"
      />
      <input
        ref={nativeVideoFallbackRef}
        type="file"
        accept="video/*"
        capture={facing}
        onChange={(e) => handleNativeFallbackFile(e, 'video')}
        className="hidden"
      />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-4 pt-[max(0.9rem,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-black/65 to-transparent">
        <button
          type="button"
          onClick={() => {
            stopRecording();
            onClose();
          }}
          aria-label="Close camera"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 active:scale-95 transition cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {isRecording ? (
          <div className="inline-flex items-center gap-2 rounded-full bg-black/60 px-3.5 py-1.5 text-xs font-semibold tabular-nums backdrop-blur-md">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF3B45] animate-pulse" aria-hidden="true" />
            <span>
              {formatDuration(elapsedSec)} / {formatDuration(maxDurationSec)}
            </span>
          </div>
        ) : (
          <div className="text-xs font-semibold tracking-wide text-white/85">
            {captured ? (captured.kind === 'video' ? 'Review video' : 'Review photo') : mode === 'video' ? 'Video' : 'Photo'}
          </div>
        )}

        <div className="flex items-center gap-2">
          {!captured && mode === 'video' && (
            <button
              type="button"
              disabled={isRecording}
              onClick={() => setMicEnabled((prev) => !prev)}
              aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 disabled:opacity-45 transition cursor-pointer"
            >
              {micEnabled ? (
                <Mic className="h-4.5 w-4.5" aria-hidden="true" />
              ) : (
                <MicOff className="h-4.5 w-4.5 text-[#FF8A90]" aria-hidden="true" />
              )}
            </button>
          )}
          {!captured && !cameraError && (
            <button
              type="button"
              disabled={isRecording || starting}
              onClick={handleFlipCamera}
              aria-label="Switch front and back camera"
              data-testid="camera-flip-button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 disabled:opacity-45 active:scale-95 transition cursor-pointer"
            >
              <SwitchCamera className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main viewfinder or review preview */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center">
        {captured ? (
          captured.kind === 'video' ? (
            <video
              src={captured.previewUrl}
              controls
              autoPlay
              playsInline
              loop
              className="h-full w-full object-contain bg-black"
            />
          ) : (
            <img
              src={captured.previewUrl}
              alt="Captured preview"
              className="h-full w-full object-contain bg-black"
            />
          )
        ) : cameraError ? (
          <div className="max-w-xs px-6 text-center space-y-4">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white/10 text-white/80">
              <Camera className="h-8 w-8" aria-hidden="true" />
            </span>
            <p className="text-sm leading-relaxed text-white/85">{cameraError}</p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void startCamera(facing, mode, micEnabled)}
                className="min-h-[44px] rounded-full bg-white/15 px-5 text-sm font-semibold text-white hover:bg-white/25 cursor-pointer"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() =>
                  mode === 'video'
                    ? nativeVideoFallbackRef.current?.click()
                    : nativePhotoFallbackRef.current?.click()
                }
                className="min-h-[44px] rounded-full bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB] cursor-pointer"
              >
                {mode === 'video' ? 'Open phone video camera' : 'Open phone camera'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${isMirrored ? '-scale-x-100' : ''}`}
            />
            {starting && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                <Loader2 className="h-8 w-8 animate-spin text-white" aria-hidden="true" />
              </div>
            )}
            {shutterFlash && (
              <div className="pointer-events-none absolute inset-0 bg-white/85 transition-opacity" />
            )}
            {noAudioNotice && mode === 'video' && !isRecording && (
              <div className="absolute top-20 inset-x-0 flex justify-center px-4">
                <span className="rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-white/85 backdrop-blur-md">
                  Microphone unavailable — recording video without audio
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom controls */}
      <div className="relative z-20 flex flex-col items-center gap-4 px-5 pt-4 pb-[max(1.4rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/80 via-black/55 to-transparent">
        {captured ? (
          <div className="flex w-full max-w-sm items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRetake}
              data-testid="camera-retake-button"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-white/15 px-5 text-sm font-semibold text-white backdrop-blur-md hover:bg-white/25 active:scale-95 transition cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retake
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              data-testid="camera-confirm-button"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6C4CF1] px-5 text-sm font-semibold text-white shadow-lg hover:bg-[#5738DB] active:scale-95 transition cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {resolvedConfirmLabel}
            </button>
          </div>
        ) : (
          <>
            {allowPhoto && allowVideo && !isRecording && (
              <div className="inline-flex items-center gap-1 rounded-full bg-black/50 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMode('photo')}
                  data-testid="camera-mode-photo"
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition cursor-pointer ${
                    mode === 'photo'
                      ? 'bg-white text-[#201C2B]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Photo
                </button>
                <button
                  type="button"
                  onClick={() => setMode('video')}
                  data-testid="camera-mode-video"
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition cursor-pointer ${
                    mode === 'video'
                      ? 'bg-[#FF3B45] text-white'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  Video
                </button>
              </div>
            )}

            {!cameraError && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => {
                    if (mode === 'photo') {
                      handleSnapPhoto();
                    } else if (isRecording) {
                      stopRecording();
                    } else {
                      handleStartRecording();
                    }
                  }}
                  aria-label={
                    mode === 'photo'
                      ? 'Take photo'
                      : isRecording
                        ? 'Stop recording video'
                        : 'Start recording video'
                  }
                  data-testid="camera-shutter-button"
                  className="relative inline-flex h-[80px] w-[80px] items-center justify-center rounded-full disabled:opacity-45 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    className="absolute inset-0 h-full w-full -rotate-90"
                    viewBox="0 0 80 80"
                    aria-hidden="true"
                  >
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="none"
                      stroke="rgba(255,255,255,0.85)"
                      strokeWidth="4"
                    />
                    {isRecording && (
                      <circle
                        cx="40"
                        cy="40"
                        r="36"
                        fill="none"
                        stroke="#FF3B45"
                        strokeWidth="4.5"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringCircumference * (1 - progressRatio)}
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                  {mode === 'photo' ? (
                    <span className="h-[62px] w-[62px] rounded-full bg-white shadow-inner" />
                  ) : isRecording ? (
                    <span className="h-[28px] w-[28px] rounded-lg bg-[#FF3B45] shadow-md transition-all" />
                  ) : (
                    <span className="h-[62px] w-[62px] rounded-full bg-[#FF3B45] shadow-inner transition-all" />
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
