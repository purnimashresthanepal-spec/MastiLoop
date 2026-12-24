import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Film,
  Globe,
  ImagePlus,
  Loader2,
  Music2,
  Palette,
  Search,
  Smile,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Person, PostVisibility, UserProfile } from '../../types';
import {
  SOCIAL_LIMITS,
  TEXT_POST_BACKGROUNDS,
} from '../../utils/socialFeedLogic';
import {
  appendCustomMusicTagToCaption,
  PHOTO_MUSIC_TRACKS,
  type PhotoMusicId,
} from '../../utils/photoEditorLogic';
import { searchViralSongs, type ExternalSongTrack } from '../../utils/musicSearch';
import { extractMentionUsernames, toggleMentionInCaption } from '../../utils/notificationLogic';
import { Avatar } from '../Avatar';

const QUICK_FEELINGS = [
  '😊 Happy',
  '🥰 Loved',
  '🙏 Grateful',
  '🎉 Excited',
  '😎 Chill',
  '✈️ Travelling',
  '☕ Cozy',
  '🔥 Motivated',
] as const;

interface CreateTextPostModalProps {
  profile: UserProfile;
  friends: Person[];
  initialText?: string;
  initialVisibility: PostVisibility;
  onClose: () => void;
  onPublishTextPost: (params: {
    caption: string;
    visibility: PostVisibility;
    backgroundId: string;
  }) => Promise<void>;
  onPickPhoto: (draftCaption: string) => void;
  onPickVideo: (draftCaption: string) => void;
}

export const CreateTextPostModal: React.FC<CreateTextPostModalProps> = ({
  profile,
  friends,
  initialText = '',
  initialVisibility,
  onClose,
  onPublishTextPost,
  onPickPhoto,
  onPickVideo,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState(initialText);
  const [visibility, setVisibility] = useState<PostVisibility>(initialVisibility);
  const [bgId, setBgId] = useState<string>('plain');
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [activePanel, setActivePanel] = useState<'none' | 'music' | 'tag' | 'feeling'>('none');
  const [selectedFeeling, setSelectedFeeling] = useState<string | null>(null);
  const [selectedMusic, setSelectedMusic] = useState<{ id: PhotoMusicId | null; label: string } | null>(null);
  const [songQuery, setSongQuery] = useState('');
  const [songResults, setSongResults] = useState<ExternalSongTrack[]>([]);
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [tagQuery, setTagQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => textareaRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  useEffect(() => {
    if (activePanel !== 'music') return;
    const q = songQuery.trim();
    if (q.length < 2) {
      setSongResults([]);
      setSearchingSongs(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSearchingSongs(true);
    const timer = window.setTimeout(() => {
      void searchViralSongs(q, controller.signal)
        .then((res) => {
          if (!cancelled) setSongResults(res.slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setSongResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingSongs(false);
        });
    }, 320);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [activePanel, songQuery]);

  const activeBg = useMemo(
    () => TEXT_POST_BACKGROUNDS.find((b) => b.id === bgId) ?? TEXT_POST_BACKGROUNDS[0],
    [bgId],
  );
  const isColoredBg = bgId !== 'plain' && Boolean(activeBg.gradient);
  const canPost = Boolean(text.trim() || selectedFeeling) && !busy;

  const filteredFriends = useMemo(() => {
    const q = tagQuery.trim().toLowerCase().replace(/^@/, '');
    return friends.filter((p) => {
      const u = (p.username ?? '').toLowerCase();
      if (!u || u.length < 3) return false;
      if (!q) return true;
      return u.includes(q) || p.name.toLowerCase().includes(q);
    });
  }, [friends, tagQuery]);

  const activeMentions = useMemo(() => extractMentionUsernames(text), [text]);

  const handleSubmit = async () => {
    if (!canPost) return;
    setBusy(true);
    setError(null);
    try {
      const bodyPart = text.trim();
      const baseText = selectedFeeling
        ? bodyPart
          ? `feeling ${selectedFeeling} — ${bodyPart}`
          : `feeling ${selectedFeeling}`
        : bodyPart;
      const finalCaption = appendCustomMusicTagToCaption(
        baseText.slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX),
        selectedMusic?.id ?? null,
        selectedMusic?.label ?? null,
        { maxLength: SOCIAL_LIMITS.POST_CAPTION_MAX },
      ).slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX);

      await onPublishTextPost({
        caption: finalCaption,
        visibility,
        backgroundId: bgId,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish your post right now.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create post"
      data-testid="create-text-post-modal"
    >
      <div className="flex h-dvh w-full max-w-[540px] flex-col bg-white sm:h-[82dvh] sm:max-h-[720px] sm:rounded-[24px] sm:border sm:border-[#E7E3F3] sm:shadow-2xl overflow-hidden">
        {/* Header matching clean FB "New post" layout */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#E7E3F3] px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create post"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#201C2B] hover:bg-[#F3F0FF] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <h2 className="font-display text-[17px] font-bold text-[#201C2B]">New post</h2>
          <button
            type="button"
            disabled={!canPost}
            onClick={() => void handleSubmit()}
            data-testid="publish-text-post-button"
            className={`inline-flex min-h-[36px] items-center justify-center rounded-xl px-4 text-[14px] font-bold transition ${
              canPost
                ? 'bg-[#6C4CF1] text-white hover:bg-[#5738DB] cursor-pointer'
                : 'bg-[#F1EEF8] text-[#9A95A8] cursor-not-allowed'
            }`}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Post'}
          </button>
        </header>

        {/* Scrollable writing area */}
        <div className="flex flex-1 flex-col overflow-y-auto px-4 pt-3 pb-2 space-y-3">
          {/* Author + Audience toggle */}
          <div className="flex items-center gap-3">
            <Avatar
              initials={profile.avatarInitials}
              color={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              shape="circle"
              alt={profile.displayName}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold text-[#201C2B]">
                {profile.displayName}
                {selectedFeeling && (
                  <span className="ml-1.5 text-[13px] font-medium text-[#716D7D]">
                    is feeling {selectedFeeling}
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => setVisibility((v) => (v === 'public' ? 'friends' : 'public'))}
                className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-[#DDD7EE] bg-[#F8F7FC] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#524E5E] hover:bg-[#F3F0FF] cursor-pointer"
              >
                {visibility === 'public' ? (
                  <>
                    <Globe className="h-3 w-3 text-[#6C4CF1]" />
                    <span>Public</span>
                  </>
                ) : (
                  <>
                    <Users className="h-3 w-3 text-[#6C4CF1]" />
                    <span>Friends</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* FB-style top pill chips: Music, Tag, Feeling */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setActivePanel((p) => (p === 'music' ? 'none' : 'music'))}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition cursor-pointer ${
                activePanel === 'music' || selectedMusic
                  ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                  : 'border-[#DDD7EE] bg-[#F8F7FC] text-[#201C2B] hover:bg-[#F3F0FF]'
              }`}
            >
              <Music2 className="h-3.5 w-3.5" />
              <span>{selectedMusic ? selectedMusic.label.slice(0, 18) : 'Music'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePanel((p) => (p === 'tag' ? 'none' : 'tag'))}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition cursor-pointer ${
                activePanel === 'tag' || activeMentions.length > 0
                  ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                  : 'border-[#DDD7EE] bg-[#F8F7FC] text-[#201C2B] hover:bg-[#F3F0FF]'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{activeMentions.length > 0 ? `Tagged (${activeMentions.length})` : 'Tag friends'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePanel((p) => (p === 'feeling' ? 'none' : 'feeling'))}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition cursor-pointer ${
                activePanel === 'feeling' || selectedFeeling
                  ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                  : 'border-[#DDD7EE] bg-[#F8F7FC] text-[#201C2B] hover:bg-[#F3F0FF]'
              }`}
            >
              <Smile className="h-3.5 w-3.5" />
              <span>{selectedFeeling || 'Feeling'}</span>
            </button>
          </div>

          {/* Inline picker panel */}
          {activePanel === 'music' && (
            <div className="space-y-2 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-3">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#716D7D]" />
                  <input
                    type="text"
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder="Search a song…"
                    className="w-full rounded-xl border border-[#DDD7EE] bg-white py-1.5 pl-8 pr-3 text-xs text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:outline-none"
                  />
                </div>
                {selectedMusic && (
                  <button
                    type="button"
                    onClick={() => setSelectedMusic(null)}
                    className="text-xs font-semibold text-[#D93D43] hover:underline px-1 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {searchingSongs ? (
                  <p className="text-xs text-[#716D7D] py-2 text-center">Searching songs…</p>
                ) : songQuery.trim().length >= 2 ? (
                  songResults.length === 0 ? (
                    <p className="text-xs text-[#716D7D] py-2 text-center">No songs found.</p>
                  ) : (
                    songResults.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          setSelectedMusic({ id: null, label: `${track.title} — ${track.artist}` });
                          setActivePanel('none');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl bg-white px-2.5 py-1.5 text-left hover:bg-[#F3F0FF] cursor-pointer"
                      >
                        <Music2 className="h-3.5 w-3.5 shrink-0 text-[#6C4CF1]" />
                        <span className="truncate text-xs font-semibold text-[#201C2B]">
                          {track.title} — <span className="font-normal text-[#716D7D]">{track.artist}</span>
                        </span>
                      </button>
                    ))
                  )
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {PHOTO_MUSIC_TRACKS.slice(0, 6).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedMusic({ id: t.id, label: t.title });
                          setActivePanel('none');
                        }}
                        className="rounded-full border border-[#DDD7EE] bg-white px-2.5 py-1 text-xs font-medium text-[#201C2B] hover:border-[#6C4CF1] cursor-pointer"
                      >
                        ♪ {t.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activePanel === 'tag' && (
            <div className="space-y-2 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-3">
              <input
                type="text"
                value={tagQuery}
                onChange={(e) => setTagQuery(e.target.value)}
                placeholder="Search friends to mention (@username)…"
                className="w-full rounded-xl border border-[#DDD7EE] bg-white px-3 py-1.5 text-xs text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:outline-none"
              />
              {filteredFriends.length === 0 ? (
                <p className="text-xs text-[#716D7D]">
                  {friends.length === 0 ? 'Add friends to tag them.' : 'No matching friends found.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {filteredFriends.slice(0, 20).map((person) => {
                    const uname = (person.username ?? '').toLowerCase();
                    const tagged = activeMentions.includes(uname);
                    return (
                      <button
                        key={person.uid || person.id}
                        type="button"
                        onClick={() =>
                          setText((prev) =>
                            toggleMentionInCaption(prev, uname, SOCIAL_LIMITS.POST_CAPTION_MAX),
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          tagged
                            ? 'bg-[#6C4CF1] text-white'
                            : 'bg-white border border-[#DDD7EE] text-[#201C2B] hover:border-[#6C4CF1]'
                        }`}
                      >
                        <span>{person.name}</span>
                        <span className={tagged ? 'text-white/80 text-[10.5px]' : 'text-[#716D7D] text-[10.5px]'}>
                          @{uname}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activePanel === 'feeling' && (
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-3">
              {QUICK_FEELINGS.map((feeling) => {
                const selected = selectedFeeling === feeling;
                return (
                  <button
                    key={feeling}
                    type="button"
                    onClick={() => {
                      setSelectedFeeling(selected ? null : feeling);
                      setActivePanel('none');
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'bg-[#6C4CF1] text-white'
                        : 'bg-white border border-[#DDD7EE] text-[#201C2B] hover:border-[#6C4CF1]'
                    }`}
                  >
                    {feeling}
                  </button>
                );
              })}
            </div>
          )}

          {/* Main FB-style writing canvas */}
          <div
            style={isColoredBg ? { background: activeBg.gradient } : undefined}
            className={`relative flex flex-1 min-h-[210px] rounded-2xl transition-all ${
              isColoredBg
                ? 'items-center justify-center p-6 shadow-inner'
                : 'items-start bg-transparent pt-2'
            }`}
          >
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 380))}
              maxLength={380}
              placeholder="What's on your mind?"
              data-testid="text-post-textarea"
              className={`w-full resize-none bg-transparent focus:outline-none ${
                isColoredBg
                  ? 'min-h-[140px] text-center text-[24px] font-bold leading-snug text-white placeholder:text-white/75'
                  : 'min-h-[190px] text-[20px] font-normal leading-relaxed text-[#201C2B] placeholder:text-[#716D7D]'
              }`}
            />
            <span
              className={`pointer-events-none absolute bottom-2 right-3 text-[11px] tabular-nums ${
                isColoredBg ? 'text-white/75' : 'text-[#716D7D]'
              }`}
            >
              {text.length}/380
            </span>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
            >
              {error}
            </p>
          )}
        </div>

        {/* Optional background colour swatch strip */}
        {showBgPicker && (
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-t border-[#E7E3F3] bg-[#F8F7FC] px-4 py-2.5">
            {TEXT_POST_BACKGROUNDS.map((preset) => {
              const selected = bgId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setBgId(preset.id)}
                  aria-label={`${preset.label} background`}
                  title={preset.label}
                  style={{ background: preset.swatch }}
                  className={`h-9 w-9 shrink-0 rounded-xl border-2 transition cursor-pointer ${
                    selected
                      ? 'border-[#6C4CF1] scale-110 shadow-md'
                      : 'border-white/80 hover:scale-105'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Bottom quick action cards matching FB screenshot */}
        <footer className="shrink-0 border-t border-[#E7E3F3] bg-white px-4 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setShowBgPicker((v) => !v)}
              data-testid="toggle-text-post-bg"
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2.5 text-[11.5px] font-semibold transition cursor-pointer ${
                showBgPicker || isColoredBg
                  ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                  : 'border-[#E7E3F3] bg-[#F8F7FC] text-[#201C2B] hover:bg-[#F3F0FF]'
              }`}
            >
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-extrabold text-white shadow-xs"
                style={{
                  background: 'linear-gradient(135deg, #6C4CF1 0%, #EC4899 50%, #F59E0B 100%)',
                }}
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Background</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onPickPhoto(text.trim());
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] py-2.5 text-[11.5px] font-semibold text-[#201C2B] hover:bg-[#F3F0FF] transition cursor-pointer"
            >
              <ImagePlus className="h-5 w-5 text-[#6C4CF1]" aria-hidden="true" />
              <span>Gallery</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onPickVideo(text.trim());
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] py-2.5 text-[11.5px] font-semibold text-[#201C2B] hover:bg-[#FFF0F0] transition cursor-pointer"
            >
              <Film className="h-5 w-5 text-[#D94A4F]" aria-hidden="true" />
              <span>Video</span>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
};
