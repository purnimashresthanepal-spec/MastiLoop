import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Globe, Trash2, Users, X } from 'lucide-react';
import type { ImageStatus, StatusGroup, StatusViewerEntry } from '../../types';
import { formatRelativeTime } from '../../utils/socialFeedLogic';
import { extractMusicTagFromCaption } from '../../utils/musicSearch';
import { Avatar } from '../Avatar';
import { PostMusicPill } from './PostMusicPill';

interface StoryViewerModalProps {
  group: StatusGroup;
  selfUid?: string;
  onClose: () => void;
  onRecordView: (status: ImageStatus) => void;
  onDeleteStatus: (status: ImageStatus) => Promise<void>;
  onLoadViewers?: (statusId: string) => Promise<StatusViewerEntry[]>;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  group,
  selfUid,
  onClose,
  onRecordView,
  onDeleteStatus,
  onLoadViewers,
}) => {
  const [index, setIndex] = useState(0);
  const [loadedStatusId, setLoadedStatusId] = useState<string | null>(null);
  const statusImgRef = useRef<HTMLImageElement | null>(null);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<StatusViewerEntry[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const safeIndex = Math.max(0, Math.min(group.statuses.length - 1, index));
  const current = group.statuses[safeIndex];
  const isOwner = Boolean(selfUid && current?.authorUid === selfUid);
  const imgLoaded = Boolean(current?.id && loadedStatusId === current.id);
  const { label: statusMusicLabel, cleanCaption: statusCleanCaption } =
    extractMusicTagFromCaption(current?.caption || '');

  useEffect(() => {
    setShowViewers(false);
    setViewers([]);
    const img = statusImgRef.current;
    if (current?.id && img && img.complete && img.naturalWidth > 0) {
      setLoadedStatusId(current.id);
    }
    if (current && (!selfUid || current.authorUid !== selfUid)) {
      onRecordView(current);
    }
  }, [current?.id, selfUid]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight' && safeIndex < group.statuses.length - 1) {
        setIndex((i) => i + 1);
      } else if (event.key === 'ArrowLeft' && safeIndex > 0) {
        setIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [group.statuses.length, onClose, safeIndex]);

  if (!current) return null;

  const handleToggleViewers = async () => {
    const next = !showViewers;
    setShowViewers(next);
    if (next && onLoadViewers) {
      setLoadingViewers(true);
      try {
        const list = await onLoadViewers(current.id);
        setViewers(list);
      } finally {
        setLoadingViewers(false);
      }
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteStatus(current);
      if (group.statuses.length <= 1) {
        onClose();
      } else if (safeIndex >= group.statuses.length - 1) {
        setIndex(Math.max(0, safeIndex - 1));
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/85 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${group.authorName} status viewer`}
      data-testid="story-viewer-modal"
    >
      <div className="relative flex w-full max-w-md flex-col overflow-hidden rounded-[24px] border border-white/15 bg-[#1B1726] text-white shadow-2xl max-h-[calc(100dvh-2rem)]">
        {/* Progress segments */}
        <div className="flex gap-1.5 px-4 pt-3">
          {group.statuses.map((st, i) => (
            <div
              key={st.id}
              className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  i <= safeIndex ? 'w-full bg-white' : 'w-0 bg-white/40'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              initials={group.authorInitials}
              color={group.avatarColor}
              photoUrl={group.authorPhotoURL}
              size="sm"
              shape="circle"
              alt={group.authorName}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {isOwner ? 'Your status' : group.authorName}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-white/75">
                <span>{formatRelativeTime(current.createdAtMs)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  {current.visibility === 'public' ? (
                    <Globe className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Users className="h-3 w-3" aria-hidden="true" />
                  )}
                  {current.visibility === 'public' ? 'Public' : 'Friends'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isOwner && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleting}
                data-testid="delete-status-button"
                aria-label="Delete status"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-[#D93D43]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close status viewer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Image viewport */}
        <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-black/55">
          {!imgLoaded && (
            <div className="absolute inset-0 animate-pulse bg-white/10" />
          )}
          <img
            ref={statusImgRef}
            src={current.imageUrl}
            alt={current.caption || `${group.authorName} status`}
            referrerPolicy="no-referrer"
            onLoad={() => setLoadedStatusId(current.id)}
            className={`max-h-[68dvh] h-auto w-auto max-w-full object-contain transition-opacity duration-200 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {safeIndex > 0 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              aria-label="Previous status"
              className="absolute left-2 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {safeIndex < group.statuses.length - 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(group.statuses.length - 1, i + 1))}
              aria-label="Next status"
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
          {statusMusicLabel && (
            <div className="absolute bottom-3 left-3 right-3 flex justify-center">
              <PostMusicPill label={statusMusicLabel} autoPlay />
            </div>
          )}
        </div>

        {/* Caption & owner viewers bar */}
        <div className="space-y-3 border-t border-white/10 bg-[#1B1726] p-4">
          {statusCleanCaption && (
            <p className="text-sm leading-relaxed text-white">{statusCleanCaption}</p>
          )}

          {isOwner && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleToggleViewers()}
                data-testid="toggle-status-viewers"
                className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Viewed by {current.viewsCount}{' '}
                  {current.viewsCount === 1 ? 'person' : 'people'}
                </span>
              </button>

              {showViewers && (
                <div className="max-h-36 space-y-2 overflow-y-auto rounded-xl bg-white/10 p-3">
                  {loadingViewers ? (
                    <p className="text-xs text-white/75">Loading viewers…</p>
                  ) : viewers.length === 0 ? (
                    <p className="text-xs text-white/75">
                      {current.viewsCount > 0
                        ? `${current.viewsCount} friend view recorded.`
                        : 'No one has viewed this status yet.'}
                    </p>
                  ) : (
                    viewers.map((viewer) => (
                      <div key={viewer.viewerUid} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar
                            initials={viewer.viewerInitials}
                            color={viewer.viewerColor}
                            photoUrl={viewer.viewerPhotoURL}
                            size="sm"
                            shape="circle"
                            alt={viewer.viewerName}
                          />
                          <span className="truncate font-semibold text-white">{viewer.viewerName}</span>
                        </div>
                        <span className="shrink-0 text-white/70">
                          {formatRelativeTime(viewer.viewedAtMs)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
