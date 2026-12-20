import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  Crop,
  Globe,
  Loader2,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { PostVisibility } from '../../types';
import type { ProcessedImageResult } from '../../services/storageMediaService';
import {
  DEFAULT_PHOTO_EDIT_STATE,
  FEATURED_BADGE_STICKERS,
  PHOTO_FILTERS,
  PHOTO_TEXT_FONTS,
  QUICK_LOOK_PRESETS,
  STICKER_CATEGORY_TABS,
  STICKER_EMOJI_CATEGORIES,
  TEXT_COLOR_SWATCHES,
  TEXT_GRADIENTS,
  buildCssFilterString,
  clampTextPosition,
  formatStickerBadgeLabel,
  getBadgeVisualTokens,
  getMusicTrackById,
  getTextFontById,
  getTextGradientById,
  isDarkHexColor,
  renderEditedPhotoToResult,
  type PhotoEditState,
  type PhotoMusicId,
  type StickerBadgePreset,
  type StickerCategoryId,
} from '../../utils/photoEditorLogic';
import { playAmbientMusic, stopAmbientMusic } from '../../utils/ambientMusicPlayer';
import {
  cacheResolvedSongPreview,
  formatSongBadgeLabel,
  playExternalSongPreview,
  stopExternalSongPreview,
  type ExternalSongTrack,
} from '../../utils/musicSearch';
import { ViralMusicPicker } from '../photo/ViralMusicPicker';
import { playPopSound, playTapSound } from '../../utils/soundEffects';

type StoryTool = 'music' | 'stickers' | 'text' | 'effects' | 'ai' | 'adjust' | 'rotate';

interface FbStoryEditorProps {
  sourceImage: ProcessedImageResult;
  visibility: PostVisibility;
  onChangeVisibility: (next: PostVisibility) => void;
  onCancel: () => void;
  onShare: (result: {
    image: ProcessedImageResult;
    suggestedCaption?: string;
    musicId?: PhotoMusicId | null;
    musicLabel?: string | null;
  }) => Promise<void> | void;
}

const STORY_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'music', label: 'Music', icon: Music },
  { id: 'stickers', label: 'Stickers', icon: Smile },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'ai', label: 'AI Edit', icon: Wand2 },
  { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
  { id: 'rotate', label: 'Rotate', icon: Crop },
];

export const FbStoryEditor: React.FC<FbStoryEditorProps> = ({
  sourceImage,
  visibility,
  onChangeVisibility,
  onCancel,
  onShare,
}) => {
  const [edit, setEdit] = useState<PhotoEditState>(DEFAULT_PHOTO_EDIT_STATE);
  const [activeTool, setActiveTool] = useState<StoryTool | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Music state
  const [playingMusicId, setPlayingMusicId] = useState<PhotoMusicId | null>(null);
  const [selectedExternalSong, setSelectedExternalSong] = useState<ExternalSongTrack | null>(null);
  const [playingExternalId, setPlayingExternalId] = useState<string | null>(null);

  // Sticker state
  const [stickerCategory, setStickerCategory] = useState<StickerCategoryId>('featured');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  // AI state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiCaption, setAiCaption] = useState<string | null>(null);

  // Drag refs
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingTextRef = useRef(false);
  const draggingStickerRef = useRef<{ id: string } | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      stopAmbientMusic();
      stopExternalSongPreview();
    };
  }, []);

  const stopAllMusic = () => {
    stopAmbientMusic();
    stopExternalSongPreview();
    setPlayingMusicId(null);
    setPlayingExternalId(null);
  };

  const handleToggleBuiltIn = (musicId: PhotoMusicId) => {
    if (playingMusicId === musicId) {
      stopAllMusic();
      return;
    }
    stopExternalSongPreview();
    setPlayingExternalId(null);
    setSelectedExternalSong(null);
    const ok = playAmbientMusic(musicId);
    setPlayingMusicId(ok ? musicId : null);
    setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
  };

  const handleToggleExternal = (track: ExternalSongTrack) => {
    if (playingExternalId === track.id) {
      stopAllMusic();
      return;
    }
    stopAmbientMusic();
    setPlayingMusicId(null);
    const label = formatSongBadgeLabel(track.title, track.artist);
    cacheResolvedSongPreview(label, track);
    setSelectedExternalSong(track);
    setEdit((prev) => ({ ...prev, musicId: null, musicLabel: label }));
    const started = playExternalSongPreview(track.previewUrl, {
      loop: true,
      onEnded: () => setPlayingExternalId(null),
      onError: () => setPlayingExternalId(null),
    });
    setPlayingExternalId(started ? track.id : null);
  };

  const handleAddEmojiSticker = (emoji: string) => {
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setEdit((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        { id, kind: 'emoji', emoji, x: 0.5, y: 0.45, size: 62, rotation: 0 },
      ],
    }));
    setSelectedStickerId(id);
    playPopSound();
  };

  const handleAddBadgeSticker = (badge: StickerBadgePreset) => {
    const id = `bdg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setEdit((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        {
          id,
          kind: 'badge',
          emoji: badge.emoji || '✨',
          label: formatStickerBadgeLabel(badge),
          badgeStyle: badge.style,
          x: 0.5,
          y: 0.42,
          size: 24,
          rotation: badge.defaultRotation ?? 0,
        },
      ],
    }));
    setSelectedStickerId(id);
    playPopSound();
  };

  const handleRunAi = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const response = await fetch('/api/photo-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: sourceImage.previewDataUrl,
          prompt: aiPrompt.trim() || undefined,
        }),
      });
      const payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        setAiError(typeof payload.error === 'string' ? payload.error : 'AI enhance failed.');
        return;
      }
      if (typeof payload.suggestedCaption === 'string') setAiCaption(payload.suggestedCaption);
      setEdit((prev) => ({
        ...prev,
        filterId:
          typeof payload.filterId === 'string'
            ? (payload.filterId as PhotoEditState['filterId'])
            : prev.filterId,
        brightness: typeof payload.brightness === 'number' ? payload.brightness : prev.brightness,
        contrast: typeof payload.contrast === 'number' ? payload.contrast : prev.contrast,
        saturation: typeof payload.saturation === 'number' ? payload.saturation : prev.saturation,
        warmth: typeof payload.warmth === 'number' ? payload.warmth : prev.warmth,
        vignette: typeof payload.vignette === 'number' ? payload.vignette : prev.vignette,
      }));
      playPopSound();
    } catch {
      setAiError('Could not reach AI editor right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePointerToNormalized = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return clampTextPosition((clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height);
  };

  const handleShareClick = async () => {
    if (sharing) return;
    setSharing(true);
    stopAllMusic();
    const resolvedMusicLabel = selectedExternalSong
      ? formatSongBadgeLabel(selectedExternalSong.title, selectedExternalSong.artist)
      : null;
    try {
      const rendered = await renderEditedPhotoToResult({
        sourceDataUrl: sourceImage.previewDataUrl,
        editState: { ...edit, musicLabel: resolvedMusicLabel },
        maxDimension: 1280,
      });
      await onShare({
        image: rendered,
        suggestedCaption: aiCaption || edit.overlayText || undefined,
        musicId: resolvedMusicLabel ? null : edit.musicId,
        musicLabel: resolvedMusicLabel,
      });
    } catch {
      await onShare({
        image: sourceImage,
        suggestedCaption: aiCaption || edit.overlayText || undefined,
        musicId: resolvedMusicLabel ? null : edit.musicId,
        musicLabel: resolvedMusicLabel,
      });
    } finally {
      setSharing(false);
    }
  };

  const attachedTrack = getMusicTrackById(edit.musicId);
  const cssFilter = buildCssFilterString(edit);
  const activeTextFont = getTextFontById(edit.textFont);
  const activeTextGradient = getTextGradientById(edit.textGradient);
  const isPlayingCurrent = selectedExternalSong
    ? playingExternalId === selectedExternalSong.id
    : Boolean(attachedTrack && playingMusicId === attachedTrack.id);

  const node = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create story"
      data-testid="fb-story-editor"
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col overflow-hidden bg-black text-white"
    >
      {/* Full-bleed Photo Canvas with rounded bottom corners like Facebook Story */}
      <div
        ref={stageRef}
        onClick={() => {
          setMenuOpen(false);
          setSelectedStickerId(null);
        }}
        className="relative flex-1 overflow-hidden rounded-b-[26px] bg-black"
      >
        <img
          src={sourceImage.previewDataUrl}
          alt="Story preview"
          draggable={false}
          style={{
            filter: cssFilter,
            transform: `rotate(${edit.rotationDeg}deg) scaleX(${edit.flipX ? -1 : 1})`,
          }}
          className="h-full w-full object-cover object-center select-none transition-[filter] duration-150"
        />

        {/* Warmth & Vignette subtle live overlays */}
        {edit.warmth !== 0 && (
          <div
            aria-hidden="true"
            style={{
              backgroundColor:
                edit.warmth > 0
                  ? `rgba(255, 168, 76, ${Math.min(0.28, edit.warmth / 160)})`
                  : `rgba(88, 166, 255, ${Math.min(0.24, Math.abs(edit.warmth) / 160)})`,
              mixBlendMode: 'soft-light',
            }}
            className="pointer-events-none absolute inset-0"
          />
        )}
        {edit.vignette > 0 && (
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,${Math.min(
                0.7,
                edit.vignette / 95,
              )}) 100%)`,
            }}
            className="pointer-events-none absolute inset-0"
          />
        )}

        {/* Placed stickers */}
        {edit.stickers.map((s) => {
          const isSelected = selectedStickerId === s.id;
          return (
            <div
              key={s.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedStickerId(s.id);
                draggingStickerRef.current = { id: s.id };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (draggingStickerRef.current?.id !== s.id) return;
                const pos = handlePointerToNormalized(e.clientX, e.clientY);
                if (!pos) return;
                setEdit((prev) => ({
                  ...prev,
                  stickers: prev.stickers.map((item) =>
                    item.id === s.id ? { ...item, x: pos.x, y: pos.y } : item,
                  ),
                }));
              }}
              onPointerUp={() => {
                draggingStickerRef.current = null;
              }}
              onClick={(e) => e.stopPropagation()}
              style={{
                left: `${s.x * 100}%`,
                top: `${s.y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${s.rotation || 0}deg)`,
              }}
              className={`absolute z-10 cursor-grab touch-none select-none active:cursor-grabbing ${
                isSelected ? 'ring-2 ring-[#22C7B8] rounded-xl' : ''
              }`}
            >
              {s.kind === 'badge' ? (() => {
                const tokens = getBadgeVisualTokens(s.badgeStyle);
                return (
                  <span
                    style={{
                      background: tokens.cssBackground,
                      color: tokens.textColor,
                      border: `1px solid ${tokens.borderColor}`,
                      fontSize: `${s.size}px`,
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 font-bold shadow-lg"
                  >
                    {s.emoji && <span aria-hidden="true">{s.emoji}</span>}
                    <span>{s.label || s.emoji}</span>
                  </span>
                );
              })() : (
                <span style={{ fontSize: `${s.size}px`, lineHeight: 1 }} className="drop-shadow-lg">
                  {s.emoji}
                </span>
              )}
              {isSelected && (
                <button
                  type="button"
                  aria-label="Remove sticker"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEdit((prev) => ({
                      ...prev,
                      stickers: prev.stickers.filter((item) => item.id !== s.id),
                    }));
                    setSelectedStickerId(null);
                  }}
                  className="absolute -right-2.5 -top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#D93D43] text-white shadow"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {/* Draggable overlay text */}
        {edit.overlayText.trim() && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingTextRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!draggingTextRef.current) return;
              const pos = handlePointerToNormalized(e.clientX, e.clientY);
              if (!pos) return;
              setEdit((prev) => ({ ...prev, textX: pos.x, textY: pos.y }));
            }}
            onPointerUp={() => {
              draggingTextRef.current = false;
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${edit.textX * 100}%`,
              top: `${edit.textY * 100}%`,
              transform: 'translate(-50%, -50%)',
              fontFamily: activeTextFont.cssFamily,
              fontSize: `${edit.textSize}px`,
              fontWeight: activeTextFont.weight,
              ...(activeTextGradient
                ? {
                    backgroundImage: `linear-gradient(135deg, ${activeTextGradient.stops[0]}, ${activeTextGradient.stops[1]})`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }
                : { color: edit.textColor }),
              textShadow: isDarkHexColor(edit.textColor)
                ? '0 2px 10px rgba(255,255,255,0.45)'
                : '0 2px 12px rgba(0,0,0,0.65)',
            }}
            className="absolute z-10 max-w-[88%] cursor-grab touch-none select-none whitespace-nowrap text-center leading-tight active:cursor-grabbing"
          >
            {edit.overlayText}
          </div>
        )}

        {/* Subtle top & bottom gradients for ultra-clean floating controls */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/20 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/70 via-black/30 to-transparent"
        />

        {/* Floating Top Bar: < back | Music Pill | ... menu */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={() => {
              stopAllMusic();
              onCancel();
            }}
            aria-label="Back"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-black/50"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          {/* Center FB-style Song Pill (only shown when a song is selected!) */}
          {(selectedExternalSong || attachedTrack) && (
            <div className="flex min-w-0 max-w-[70%] items-center gap-2 rounded-full bg-[#1C2733]/85 py-1.5 pl-1.5 pr-1.5 text-white shadow-lg backdrop-blur-md">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (selectedExternalSong) handleToggleExternal(selectedExternalSong);
                  else if (attachedTrack) handleToggleBuiltIn(attachedTrack.id);
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-[#6C4CF1]">
                  {selectedExternalSong?.artworkUrl ? (
                    <img
                      src={selectedExternalSong.artworkUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <Music className="h-4 w-4 text-white" />
                    </span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                    {isPlayingCurrent ? (
                      <Pause className="h-3.5 w-3.5 fill-white text-white" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-white text-white" />
                    )}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold leading-tight text-white">
                    {selectedExternalSong ? selectedExternalSong.title : attachedTrack?.title}
                  </span>
                  <span className="block truncate text-[10px] leading-tight text-white/75">
                    {selectedExternalSong ? selectedExternalSong.artist : attachedTrack?.mood}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stopAllMusic();
                  setSelectedExternalSong(null);
                  setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
                }}
                aria-label="Remove song"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/50 text-white hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((o) => !o);
              }}
              aria-label="Story options"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-black/50"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-11 w-40 overflow-hidden rounded-2xl border border-white/15 bg-[#1B1726]/95 p-1 shadow-xl backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => {
                    stopAllMusic();
                    setSelectedExternalSong(null);
                    setEdit(DEFAULT_PHOTO_EDIT_STATE);
                    setAiCaption(null);
                    setMenuOpen(false);
                    playTapSound();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset edits
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Floating Bottom Circular Icon Row (FB exact style!) */}
        {!activeTool && (
          <div className="absolute inset-x-0 bottom-3 z-20 flex items-center gap-3 overflow-x-auto px-3.5 pb-1">
            {STORY_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTool(tool.id);
                    playTapSound();
                  }}
                  className="flex min-w-[54px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-md backdrop-blur-sm hover:bg-black/65">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-white drop-shadow-sm whitespace-nowrap">
                    {tool.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Pop-up Tool Drawer Sheet (only visible when a tool button is tapped!) */}
        {activeTool && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-30 flex max-h-[54%] flex-col rounded-t-[24px] border-t border-white/15 bg-[#151122]/95 px-4 pt-3 pb-4 shadow-2xl backdrop-blur-xl"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-white capitalize">
                {STORY_TOOLS.find((t) => t.id === activeTool)?.label}
              </span>
              <button
                type="button"
                onClick={() => setActiveTool(null)}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25"
              >
                <Check className="h-3.5 w-3.5" />
                Done
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-0.5">
              {activeTool === 'music' && (
                <ViralMusicPicker
                  selectedMusicId={edit.musicId}
                  selectedExternalSong={selectedExternalSong}
                  playingKey={playingExternalId || playingMusicId}
                  onSelectBuiltIn={(musicId) => {
                    setSelectedExternalSong(null);
                    setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
                    if (!musicId) stopAllMusic();
                    else {
                      stopExternalSongPreview();
                      setPlayingExternalId(null);
                      playPopSound();
                    }
                  }}
                  onToggleBuiltInPreview={handleToggleBuiltIn}
                  onSelectExternal={(track) => {
                    if (!track) {
                      setSelectedExternalSong(null);
                      setEdit((prev) => ({ ...prev, musicLabel: null }));
                      stopAllMusic();
                      return;
                    }
                    stopAmbientMusic();
                    setPlayingMusicId(null);
                    const label = formatSongBadgeLabel(track.title, track.artist);
                    cacheResolvedSongPreview(label, track);
                    setSelectedExternalSong(track);
                    setEdit((prev) => ({ ...prev, musicId: null, musicLabel: label }));
                    playPopSound();
                  }}
                  onToggleExternalPreview={handleToggleExternal}
                  onClearAll={() => {
                    stopAllMusic();
                    setSelectedExternalSong(null);
                    setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
                  }}
                />
              )}

              {activeTool === 'stickers' && (
                <div className="space-y-2.5">
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {STICKER_CATEGORY_TABS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setStickerCategory(cat.id)}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                          stickerCategory === cat.id
                            ? 'bg-[#6C4CF1] text-white'
                            : 'bg-white/10 text-white/75'
                        }`}
                      >
                        {cat.emoji} {cat.label}
                      </button>
                    ))}
                  </div>
                  {stickerCategory === 'featured' ? (
                    <div className="flex flex-wrap gap-2">
                      {FEATURED_BADGE_STICKERS.map((badge) => {
                        const tokens = getBadgeVisualTokens(badge.style);
                        return (
                          <button
                            key={badge.id}
                            type="button"
                            onClick={() => {
                              handleAddBadgeSticker(badge);
                              setActiveTool(null);
                            }}
                            style={{
                              background: tokens.cssBackground,
                              color: tokens.textColor,
                              border: `1px solid ${tokens.borderColor}`,
                            }}
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold shadow"
                          >
                            {badge.emoji && <span aria-hidden="true">{badge.emoji}</span>}
                            <span>{formatStickerBadgeLabel(badge)}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-6 gap-2">
                      {STICKER_EMOJI_CATEGORIES[stickerCategory].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            handleAddEmojiSticker(emoji);
                            setActiveTool(null);
                          }}
                          className="flex h-11 items-center justify-center rounded-xl bg-white/10 text-2xl hover:bg-white/20"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                  {selectedStickerId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEdit((prev) => ({
                          ...prev,
                          stickers: prev.stickers.filter((item) => item.id !== selectedStickerId),
                        }));
                        setSelectedStickerId(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF9A9E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove selected sticker
                    </button>
                  )}
                </div>
              )}

              {activeTool === 'text' && (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={edit.overlayText}
                    onChange={(e) => setEdit((prev) => ({ ...prev, overlayText: e.target.value }))}
                    placeholder="Type story text… (drag it on photo)"
                    maxLength={80}
                    className="w-full rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-white/50 focus:border-[#22C7B8] focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {PHOTO_TEXT_FONTS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEdit((prev) => ({ ...prev, textFont: f.id }))}
                        style={{ fontFamily: f.cssFamily }}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                          edit.textFont === f.id
                            ? 'bg-white text-[#151122]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {TEXT_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          setEdit((prev) => ({ ...prev, textGradient: g.id, textColor: '#FFFFFF' }))
                        }
                        aria-label={g.label}
                        style={{ background: `linear-gradient(135deg, ${g.stops[0]}, ${g.stops[1]})` }}
                        className={`h-7 w-7 shrink-0 rounded-full ring-2 ${
                          edit.textGradient === g.id ? 'ring-white scale-110' : 'ring-transparent'
                        }`}
                      />
                    ))}
                    {TEXT_COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          setEdit((prev) => ({ ...prev, textColor: hex, textGradient: null }))
                        }
                        aria-label={`Text color ${hex}`}
                        style={{ backgroundColor: hex }}
                        className={`h-7 w-7 shrink-0 rounded-full ring-2 ${
                          !edit.textGradient && edit.textColor === hex
                            ? 'ring-[#22C7B8] scale-110'
                            : 'ring-white/25'
                        }`}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-3 text-xs text-white/75">
                    <span>Size</span>
                    <input
                      type="range"
                      min={16}
                      max={64}
                      value={edit.textSize}
                      onChange={(e) =>
                        setEdit((prev) => ({ ...prev, textSize: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#22C7B8]"
                    />
                  </label>
                </div>
              )}

              {activeTool === 'effects' && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {PHOTO_FILTERS.map((preset) => {
                    const active = edit.filterId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setEdit((prev) => ({ ...prev, filterId: preset.id }));
                          playTapSound();
                        }}
                        className={`flex shrink-0 flex-col items-center gap-1 rounded-xl border p-1 ${
                          active ? 'border-[#22C7B8] bg-[#22C7B8]/20' : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <img
                          src={sourceImage.previewDataUrl}
                          alt={preset.label}
                          style={{ filter: preset.cssFilter || 'none' }}
                          className="h-16 w-16 rounded-lg object-cover"
                        />
                        <span className="text-[11px] font-semibold text-white/90">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTool === 'ai' && (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="e.g. warm golden hour glow"
                      className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/50 focus:border-[#22C7B8] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => void handleRunAi()}
                      className="shrink-0 rounded-xl bg-[#6C4CF1] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {aiLoading ? 'Editing…' : 'Enhance'}
                    </button>
                  </div>
                  {aiError && <p className="text-xs text-[#FF9A9E]">{aiError}</p>}
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {QUICK_LOOK_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setEdit((prev) => ({ ...prev, ...p.patch }));
                          playPopSound();
                        }}
                        className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                      >
                        {p.emoji} {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'adjust' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { key: 'brightness' as const, label: 'Brightness', min: 60, max: 145 },
                    { key: 'contrast' as const, label: 'Contrast', min: 60, max: 150 },
                    { key: 'saturation' as const, label: 'Saturation', min: 0, max: 180 },
                    { key: 'warmth' as const, label: 'Warmth', min: -35, max: 45 },
                    { key: 'vignette' as const, label: 'Vignette', min: 0, max: 70 },
                  ].map((slider) => (
                    <label key={slider.key} className="flex items-center gap-3 text-xs text-white/80">
                      <span className="w-20 shrink-0">{slider.label}</span>
                      <input
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        value={edit[slider.key]}
                        onChange={(e) =>
                          setEdit((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                        }
                        className="flex-1 accent-[#22C7B8]"
                      />
                    </label>
                  ))}
                </div>
              )}

              {activeTool === 'rotate' && (
                <div className="flex items-center gap-2 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEdit((prev) => ({ ...prev, rotationDeg: (prev.rotationDeg + 90) % 360 }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25"
                  >
                    <RotateCw className="h-4 w-4" /> Rotate 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setEdit((prev) => ({ ...prev, flipX: !prev.flipX }))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25"
                  >
                    Flip Horizontal
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Pure Black Bottom Bar matching exact Facebook Story UI */}
      <footer className="flex shrink-0 items-center justify-between gap-3 bg-black px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => onChangeVisibility(visibility === 'public' ? 'friends' : 'public')}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap"
        >
          {visibility === 'public' ? (
            <Globe className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Users className="h-4 w-4" aria-hidden="true" />
          )}
          {visibility === 'public' ? 'Public' : 'Friends'}
        </button>

        <button
          type="button"
          disabled={sharing}
          onClick={() => void handleShareClick()}
          data-testid="photo-editor-done"
          className="inline-flex min-h-[42px] min-w-[116px] items-center justify-center gap-1.5 rounded-xl bg-[#1877F2] px-6 text-sm font-bold text-white shadow-lg hover:bg-[#1567D3] disabled:opacity-60 whitespace-nowrap"
        >
          {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {sharing ? 'Sharing…' : 'Share'}
        </button>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};
