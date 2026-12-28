import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Bell,
  CheckCheck,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Mic,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { UserNotification, UserNotificationType } from '../../types';
import { Avatar } from '../Avatar';
import { countUnreadNotifications, formatNotificationCopy } from '../../utils/notificationLogic';
import { formatRelativeTime } from '../../utils/socialFeedLogic';

interface NotificationsModalProps {
  open: boolean;
  notifications: UserNotification[];
  incomingRequestByFromUid?: Record<string, string>;
  onClose: () => void;
  onOpenNotification: (notif: UserNotification) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (notificationId: string) => void;
  onAcceptFriendRequest?: (requestId: string, notif: UserNotification) => void;
  onRejectFriendRequest?: (requestId: string, notif: UserNotification) => void;
}

type FilterTab = 'all' | 'unread';

function renderBadge(type: UserNotificationType) {
  switch (type) {
    case 'post_like':
      return {
        bg: 'bg-[#FF4F6D]',
        icon: <Heart className="h-3 w-3 text-white fill-white" />,
      };
    case 'post_comment':
      return {
        bg: 'bg-[#1EA76D]',
        icon: <MessageCircle className="h-3 w-3 text-white fill-white" />,
      };
    case 'friend_request':
      return {
        bg: 'bg-[#1877F2]',
        icon: <UserPlus className="h-3 w-3 text-white" />,
      };
    case 'friend_accept':
      return {
        bg: 'bg-[#2BB7A8]',
        icon: <UserCheck className="h-3 w-3 text-white" />,
      };
    case 'friend_post':
      return {
        bg: 'bg-[#6C4CF1]',
        icon: <ImageIcon className="h-3 w-3 text-white" />,
      };
    case 'post_mention':
      return {
        bg: 'bg-[#F59E0B]',
        icon: <AtSign className="h-3 w-3 text-white" />,
      };
    case 'story_mention':
      return {
        bg: 'bg-gradient-to-tr from-[#FF6B6B] via-[#E1306C] to-[#833AB4]',
        icon: <Sparkles className="h-3 w-3 text-white" />,
      };
    case 'room_invite':
      return {
        bg: 'bg-[#22C7B8]',
        icon: <Mic className="h-3 w-3 text-white" />,
      };
  }
}

function getNotificationGroupLabel(createdAtMs: number, nowMs: number): string {
  const diffMs = Math.max(0, nowMs - createdAtMs);
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = startOfToday.getTime() - 24 * 60 * 60 * 1000;
  if (createdAtMs >= startOfToday.getTime()) return 'Today';
  if (createdAtMs >= startOfYesterday) return 'Yesterday';
  if (diffMs < 7 * 24 * 60 * 60 * 1000) return 'This week';
  return 'Earlier';
}

const GROUP_ORDER = ['Today', 'Yesterday', 'This week', 'Earlier'] as const;

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  open,
  notifications,
  incomingRequestByFromUid,
  onClose,
  onOpenNotification,
  onMarkAllRead,
  onDeleteNotification,
  onAcceptFriendRequest,
  onRejectFriendRequest,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const unreadCount = useMemo(() => countUnreadNotifications(notifications), [notifications]);
  const visibleItems = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [filter, notifications],
  );

  const groupedSections = useMemo(() => {
    const nowMs = Date.now();
    const buckets: Record<string, UserNotification[]> = {};
    for (const item of visibleItems) {
      const label = getNotificationGroupLabel(item.createdAtMs, nowMs);
      if (!buckets[label]) buckets[label] = [];
      buckets[label].push(item);
    }
    return GROUP_ORDER.filter((label) => (buckets[label]?.length ?? 0) > 0).map((label) => ({
      label,
      items: buckets[label],
    }));
  }, [visibleItems]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#F8F7FC]"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      data-testid="notifications-full-page"
    >
      {/* Full-page Sticky Header */}
      <header className="sticky top-0 z-10 bg-[#F8F7FC] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back from notifications"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#201C2B] hover:bg-[#F3F0FF] transition cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate font-display text-[18px] font-bold leading-tight text-[#201C2B]">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <p className="text-[11.5px] font-semibold leading-tight text-[#6C4CF1]">
                  {unreadCount} unread
                </p>
              )}
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#6C4CF1]/12 px-3.5 py-1.5 text-[12px] font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1]/20 transition cursor-pointer"
              title="Mark all notifications as read"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        {/* Filter tabs */}
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 pb-3 pt-1 sm:px-5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
            className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
              filter === 'all'
                ? 'bg-[#6C4CF1] text-white shadow-sm'
                : 'bg-[#F1EEF8] text-[#524E5E] hover:bg-[#E8E2FF]'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            aria-pressed={filter === 'unread'}
            className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
              filter === 'unread'
                ? 'bg-[#6C4CF1] text-white shadow-sm'
                : 'bg-[#F1EEF8] text-[#524E5E] hover:bg-[#E8E2FF]'
            }`}
          >
            Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>
      </header>

      {/* Full-page Scrollable Content */}
      <div className="flex-1 overflow-y-auto pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl">
          {visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-[#6C4CF1]/10 text-[#6C4CF1]">
                <Bell className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="font-display text-[17px] font-semibold text-[#201C2B]">
                {filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
              </p>
              <p className="mt-1.5 max-w-[290px] text-[13.5px] leading-relaxed text-[#716D7D]">
                Likes, comments, friend requests, new posts from friends, and story or post mentions will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3 py-1 sm:py-2">
              {groupedSections.map((section) => (
                <section key={section.label} aria-label={section.label} className="space-y-0.5">
                  <h3 className="px-4 pb-1 pt-2 text-[12.5px] font-semibold text-[#524E5E] sm:px-5">
                    {section.label}
                  </h3>
                  <div className="space-y-0.5 px-2 sm:px-3">
                    {section.items.map((notif) => {
                      const badge = renderBadge(notif.type);
                      const copy = formatNotificationCopy(notif);
                      const pendingRequestId =
                        notif.type === 'friend_request'
                          ? incomingRequestByFromUid?.[notif.actorUid]
                          : undefined;

                      return (
                        <div
                          key={notif.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onOpenNotification(notif)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onOpenNotification(notif);
                            }
                          }}
                          className={`group flex min-h-[60px] items-start gap-3 rounded-2xl px-2.5 py-2.5 cursor-pointer transition sm:px-3 ${
                            notif.read
                              ? 'hover:bg-[#FAF9FE]'
                              : 'bg-[#F3F0FF]/60 hover:bg-[#F3F0FF]/80'
                          }`}
                        >
                          {/* Avatar + type badge */}
                          <div className="relative mt-0.5 shrink-0">
                            <Avatar
                              initials={notif.actorInitials}
                              color={notif.actorColor}
                              photoUrl={notif.actorPhotoURL}
                              size="md"
                              shape="circle"
                              alt={notif.actorName}
                            />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full ${badge.bg} shadow-sm`}
                            >
                              {badge.icon}
                            </span>
                          </div>

                          {/* Text body */}
                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] leading-snug text-[#201C2B]">
                              <span className="font-semibold">{notif.actorName}</span>{' '}
                              <span className="font-normal text-[#524E5E]">{copy.actionText}</span>
                            </p>
                            {copy.detail && (
                              <p className="mt-0.5 line-clamp-2 text-[12px] text-[#716D7D]">
                                {copy.detail}
                              </p>
                            )}
                            <p
                              className={`mt-0.5 text-[11px] font-medium ${
                                notif.read ? 'text-[#716D7D]' : 'text-[#6C4CF1]'
                              }`}
                            >
                              {formatRelativeTime(notif.createdAtMs)}
                            </p>

                            {/* Inline Friend Request actions */}
                            {pendingRequestId && onAcceptFriendRequest && onRejectFriendRequest && (
                              <div
                                className="mt-2 flex items-center gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => onAcceptFriendRequest(pendingRequestId, notif)}
                                  className="min-h-[34px] rounded-full bg-[#6C4CF1] px-4 py-1 text-[12px] font-semibold text-white hover:bg-[#5738DB] active:scale-[0.98] transition cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRejectFriendRequest(pendingRequestId, notif)}
                                  className="min-h-[34px] rounded-full bg-[#F1EEF8] px-4 py-1 text-[12px] font-semibold text-[#524E5E] hover:bg-[#E8E2FF] active:scale-[0.98] transition cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Preview thumbnail + unread dot + delete */}
                          <div className="flex shrink-0 items-center gap-2">
                            {notif.targetPreviewUrl && (
                              <img
                                src={notif.targetPreviewUrl}
                                alt=""
                                className="h-11 w-11 rounded-xl object-cover"
                                loading="lazy"
                              />
                            )}
                            <div className="flex flex-col items-center justify-center gap-1.5">
                              {!notif.read ? (
                                <span
                                  className="h-2 w-2 rounded-full bg-[#6C4CF1]"
                                  aria-label="Unread"
                                />
                              ) : (
                                <span className="h-2 w-2" />
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteNotification(notif.id);
                                }}
                                aria-label="Remove notification"
                                className="flex h-7 w-7 items-center justify-center rounded-full text-[#716D7D] opacity-70 hover:bg-[#FFF0F0] hover:text-[#D93D43] sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
