import { getMusicTrackById, type PhotoMusicId } from './photoEditorLogic';

let activeCtx: AudioContext | null = null;
let loopTimer: number | null = null;
let activeTrackId: PhotoMusicId | null = null;
let activeVolume = 0.85;

export function setAmbientMusicVolume(volume: number): void {
  activeVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
}

export function stopAmbientMusic(): void {
  if (loopTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  activeTrackId = null;
}

export function getActiveAmbientMusicId(): PhotoMusicId | null {
  return activeTrackId;
}

export function playAmbientMusic(musicId: PhotoMusicId, volume?: number): boolean {
  if (typeof window === 'undefined') return false;
  const track = getMusicTrackById(musicId);
  if (!track) return false;

  if (volume !== undefined && Number.isFinite(volume)) {
    activeVolume = Math.max(0, Math.min(1, volume));
  }

  stopAmbientMusic();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  if (!activeCtx || activeCtx.state === 'closed') {
    activeCtx = new AudioCtx();
  }
  if (activeCtx.state === 'suspended') {
    void activeCtx.resume().catch(() => {});
  }

  activeTrackId = musicId;
  let step = 0;
  const beatMs = Math.max(260, Math.round((60 / track.bpm) * 1000 * 0.75));

  const playNote = () => {
    if (!activeCtx || activeTrackId !== musicId) return;
    if (activeVolume <= 0.001) {
      step += 1;
      return;
    }
    try {
      const now = activeCtx.currentTime;
      const freq = track.notes[step % track.notes.length];
      step += 1;

      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = track.wave;
      osc.frequency.setValueAtTime(freq, now);

      const peak = Math.max(0.0002, 0.05 * activeVolume);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.45, beatMs / 1000));

      osc.connect(gain);
      gain.connect(activeCtx.destination);
      osc.start(now);
      osc.stop(now + Math.max(0.5, beatMs / 1000 + 0.05));
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  };

  playNote();
  loopTimer = window.setInterval(playNote, beatMs);
  return true;
}
