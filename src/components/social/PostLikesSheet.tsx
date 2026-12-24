import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Heart, Loader2, MessageCircle, Search, X } from 'lucide-react';
import type { Person, SocialPost, UserProfile } from '../../types';
import { fetchPostLikers } from '../../services/socialService';
import { fetchUserDocByUid } from '../../services/discoveryService';
import {
  computeDraggedSheetHeightPx,
  LIKES_SHEET_FULL_VH,
  LIKES_SHEET_HALF_VH,
  resolveNextLikesSheetSnap,
  type LikesSheetSnap,
} from '../../utils/postLikesSheetLogic';
import { Avatar } from '../Avatar';

interface PostLikesSheetProps {
  post: SocialPost;
  profile: UserProfile;
  people: Person[];
  selfUid?: string;
  isSelfLiked: boolean;
  isLiveMode?: boolean;
  onMessagePerson?: (person: Person) => void;
  onClose: () => void;
}

interface ResolvedLiker {
  uid: string;
  name: string;
  username?: string;
  initials: string;
  color: string;
  photoURL?: string;
  isSelf: boolean;
  person?: Person;
}

export const PostLikesSheet: React.FC<PostLikesSheetProps> = ({
  post,
  profile,
  people,
  selfUid,
  isSelfLiked,
  isLiveMode = false,
  onMessagePerson,
  onClose,
}) => {
  const [snap, setSnap] = useState<Exclude<LikesSheetSnap, 'closed'>>('half');
  const [closing, setClosing] = useState(false);
  const [dragHeightPx, setDragHeightPx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [likers, setLikers] = useState<ResolvedLiker[]>([]);

  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startTime: number;
    baseHeightPx: number;
    lastY: number;
    lastTime: number;
  } | null>(null);
  const listTouchRef = useRef<{
    startY: number;
    startTime: number;
    baseHeightPx: number;
    dragging: boolean;
  } | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const triggerClose = useCallback(() => {
    setClosing(true);
    setDragHeightPx(null);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 200);
  }, [onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, [triggerClose]);

  // Build quick lookup of known directory people
  const peopleByUid = useMemo(() => {
    const map = new Map<string, Person>();
    for (const p of people) {
      if (p.uid) map.set(p.uid, p);
      if (p.id) map.set(p.id, p);
    }
    return map;
  }, [people]);

  useEffect(() => {
    let cancelled = false;
    const effectiveSelfUid = selfUid || 'local-self';

    const selfEntry: ResolvedLiker = {
      uid: effectiveSelfUid,
      name: profile.displayName || 'You',
      username: profile.username,
      initials: profile.avatarInitials || 'ML',
      color: profile.avatarColor || '#6C4CF1',
      photoURL: profile.photoURL,
      isSelf: true,
    };

    if (!isLiveMode || !selfUid) {
      // Guest/local mode: show self if liked
      setLikers(isSelfLiked ? [selfEntry] : []);
      setLoading(false);
      return;
    }

    setLoading(true);
    void (async () => {
      try {
        const entries = await fetchPostLikers(post.id, 60);
        if (cancelled) return;

        const resolved: ResolvedLiker[] = [];
        const seen = new Set<string>();
        const missingUids: string[] = [];

        for (const entry of entries) {
          const uid = entry.likerUid;
          if (!uid || seen.has(uid)) continue;
          seen.add(uid);

          if (uid === selfUid) {
            resolved.push(selfEntry);
            continue;
          }
          const known = peopleByUid.get(uid);
          if (known) {
            resolved.push({
              uid,
              name: known.name,
              username: known.username,
              initials: known.initials,
              color: known.avatarColor,
              photoURL: known.photoURL,
              isSelf: false,
              person: known,
            });
          } else {
            missingUids.push(uid);
            resolved.push({
              uid,
              name: 'Member',
              initials: 'ML',
              color: '#6C4CF1',
              isSelf: false,
            });
          }
        }

        // Put self first if liked locally before server refetch completes
        if (isSelfLiked && !seen.has(selfUid)) {
          resolved.unshift(selfEntry);
        }

        setLikers(resolved);
        setLoading(false);

        // Hydrate any likers not already in directory cache (bounded to 15 lookups)
        if (missingUids.length > 0) {
          const fetched = await Promise.allSettled(
            missingUids.slice(0, 15).map((uid) => fetchUserDocByUid(uid)),
          );
          if (cancelled) return;
          const hydratedMap = new Map<string, ResolvedLiker>();
          fetched.forEach((res) => {
            if (res.status !== 'fulfilled' || !res.value) return;
            const u = res.value;
            const person: Person = {
              id: u.uid,
              uid: u.uid,
              username: u.username,
              name: u.displayName || 'Member',
              initials: u.avatarInitials || 'ML',
              avatarColor: u.avatarColor || '#6C4CF1',
              photoURL: u.photoURL,
              country: u.country,
              regionLabel: u.country || 'Worldwide',
              regionGroup: u.country === 'Nepal' ? 'Nepal' : 'Worldwide',
              language: u.language || 'English',
              interests: u.interests || [],
              intro: u.bio || '',
              isOnline: Boolean(u.isOnline),
              activityStatus: u.bio || '',
              isFriend: false,
              favoriteGame: 'emoji-decode',
            };
            hydratedMap.set(u.uid, {
              uid: u.uid,
              name: person.name,
              username: person.username,
              initials: person.initials,
              color: person.avatarColor,
              photoURL: person.photoURL,
              isSelf: false,
              person,
            });
          });
          if (hydratedMap.size > 0) {
            setLikers((prev) => prev.map((item) => hydratedMap.get(item.uid) ?? item));
          }
        }
      } catch {
        if (!cancelled) {
          setLikers(isSelfLiked ? [selfEntry] : []);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [post.id, isLiveMode, selfUid, isSelfLiked, peopleByUid, profile]);

  const getViewportHeight = () =>
    typeof window !== 'undefined' ? window.innerHeight || 720 : 720;

  const getSnapHeightPx = (s: Exclude<LikesSheetSnap, 'closed'>) => {
    const vh = getViewportHeight();
    return Math.round(((s === 'full' ? LIKES_SHEET_FULL_VH : LIKES_SHEET_HALF_VH) / 100) * vh);
  };

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const baseHeightPx = getSnapHeightPx(snap);
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
      baseHeightPx,
      lastY: e.clientY,
      lastTime: performance.now(),
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    setDragHeightPx(baseHeightPx);
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const deltaY = e.clientY - drag.startY;
    drag.lastY = e.clientY;
    drag.lastTime = performance.now();
    const maxPx = Math.round(getViewportHeight() * 0.96);
    setDragHeightPx(computeDraggedSheetHeightPx(drag.baseHeightPx, deltaY, maxPx));
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    const deltaY = e.clientY - drag.startY;
    const dt = Math.max(16, performance.now() - drag.startTime);
    const velocityY = deltaY / dt;
    setDragHeightPx(null);
    if (Math.abs(deltaY) < 8 && dt < 280) {
      setSnap((cur) => (cur === 'half' ? 'full' : 'half'));
      return;
    }
    const nextSnap = resolveNextLikesSheetSnap(snap, deltaY, velocityY);
    if (nextSnap === 'closed') {
      triggerClose();
    } else {
      setSnap(nextSnap);
    }
  };

  const handleListTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    listTouchRef.current = {
      startY: touch.clientY,
      startTime: performance.now(),
      baseHeightPx: getSnapHeightPx(snap),
      dragging: false,
    };
  };

  const handleListTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = listTouchRef.current;
    const touch = e.touches[0];
    const scroller = listScrollRef.current;
    if (!state || !touch || !scroller) return;
    const deltaY = touch.clientY - state.startY;
    // Pull UP while half-open -> expand sheet smoothly; pull DOWN at top -> shrink/dismiss
    const canDragSheet =
      (deltaY > 4 && scroller.scrollTop <= 0) ||
      (deltaY < -4 && snap === 'half');
    if (!state.dragging && !canDragSheet) return;
    state.dragging = true;
    const maxPx = Math.round(getViewportHeight() * 0.96);
    setDragHeightPx(computeDraggedSheetHeightPx(state.baseHeightPx, deltaY, maxPx));
  };

  const handleListTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = listTouchRef.current;
    listTouchRef.current = null;
    if (!state || !state.dragging) return;
    const endY = e.changedTouches[0]?.clientY ?? state.startY;
    const deltaY = endY - state.startY;
    const dt = Math.max(16, performance.now() - state.startTime);
    const velocityY = deltaY / dt;
    const nextSnap = resolveNextLikesSheetSnap(snap, deltaY, velocityY);
    setDragHeightPx(null);
    if (nextSnap === 'closed') {
      triggerClose();
    } else {
      setSnap(nextSnap);
    }
  };

  const filteredLikers = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^@/, '');
    if (!q) return likers;
    return likers.filter(
      (l) =>
        l.name.toLowerCase().includes(q) || (l.username ?? '').toLowerCase().includes(q),
    );
  }, [likers, search]);

  const sheetHeightStyle = closing
    ? { height: '0px', opacity: 0.4 }
    : dragHeightPx !== null
      ? { height: `${dragHeightPx}px`, transition: 'none' }
      : { height: `${snap === 'full' ? LIKES_SHEET_FULL_VH : LIKES_SHEET_HALF_VH}dvh` };

  const totalCount = Math.max(post.likesCount, likers.length);

  return createPortal(
    <div
      className={`fixed inset-0 z-[125] flex items-end justify-center bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${
        closing ? 'opacity-0' : 'opacity-100'
      }`}
      onClick={triggerClose}
      role="dialog"
      aria-modal="true"
      aria-label="Post likes"
      data-testid="post-likes-sheet"
    >
      <div
        style={sheetHeightStyle}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[520px] flex-col overflow-hidden rounded-t-[26px] border-t border-x border-[#E7E3F3] bg-white shadow-2xl transition-[height,opacity] duration-200 ease-out"
      >
        {/* Draggable Handle + Header (drag UP -> full, drag DOWN -> half / close) */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          data-testid="likes-sheet-drag-handle"
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing border-b border-[#E7E3F3] px-4 pt-2.5 pb-3"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[#DDD7EE]" aria-hidden="true" />
          <div className="relative flex items-center justify-center">
            <div className="inline-flex items-center gap-2">
              <h2 className="text-[16px] font-bold text-[#201C2B]">Likes</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF3040]/12 px-2 py-0.5 text-[12px] font-bold text-[#D93D43] tabular-nums">
                <Heart className="h-3 w-3 fill-[#FF3040] text-[#FF3040]" aria-hidden="true" />
                {totalCount.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={triggerClose}
              aria-label="Close likes"
              className="absolute right-0 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F8F7FC] text-[#524E5E] hover:bg-[#F3F0FF] transition cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Search input when there are multiple likes */}
        {likers.length > 3 && (
          <div className="shrink-0 px-4 pt-2.5 pb-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#716D7D]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search likes…"
                className="w-full rounded-xl border border-[#E7E3F3] bg-[#F8F7FC] py-2 pl-9 pr-3 text-[13px] text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Scrollable likers list */}
        <div
          ref={listScrollRef}
          onTouchStart={handleListTouchStart}
          onTouchMove={handleListTouchMove}
          onTouchEnd={handleListTouchEnd}
          className="flex-1 overflow-y-auto px-4 py-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-[#716D7D] gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#6C4CF1]" />
              <p className="text-[13px] font-medium">Loading likes…</p>
            </div>
          ) : filteredLikers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF3040]/12 text-[#FF3040]">
                <Heart className="h-6 w-6" />
              </div>
              <p className="text-[14px] font-semibold text-[#201C2B]">
                {search.trim() ? 'No matching people' : 'No likes yet'}
              </p>
              <p className="mt-1 text-[12px] text-[#716D7D]">
                {search.trim()
                  ? 'Try searching another name or username.'
                  : 'People who like this post will show up here.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F1EEF8]">
              {filteredLikers.map((liker) => (
                <li key={liker.uid} className="flex items-center gap-3 py-2.5">
                  <div className="relative shrink-0">
                    <Avatar
                      initials={liker.initials}
                      color={liker.color}
                      photoUrl={liker.photoURL}
                      size="md"
                      shape="circle"
                      alt={liker.name}
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#FF3040] ring-2 ring-white">
                      <Heart className="h-2.5 w-2.5 fill-white text-white" aria-hidden="true" />
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-[#201C2B] leading-tight">
                      {liker.name}
                      {liker.isSelf && (
                        <span className="ml-1.5 text-[11px] font-medium text-[#6C4CF1]">(You)</span>
                      )}
                    </p>
                    {liker.username && (
                      <p className="truncate text-[12px] text-[#716D7D]">@{liker.username}</p>
                    )}
                  </div>

                  {!liker.isSelf && liker.person && onMessagePerson && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerClose();
                        onMessagePerson(liker.person!);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#6C4CF1] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#5B3BE0] active:scale-[0.97] transition cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Message</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
