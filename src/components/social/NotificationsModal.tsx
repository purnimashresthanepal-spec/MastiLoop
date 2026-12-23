import React, { useMemo, useState } from 'react';
import {
  AtSign,
  Bell,
  CheckCheck,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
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
  }
}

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

  const unreadCount = useMemo(() => countUnreadNotifications(notifications), [notifications]);
  const visibleItems = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [filter, notifications],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <div
        className="w-full sm:max-w-[460px] max-h-[88vh] flex flex-col rounded-t-[26px] sm:rounded-[26px] bg-white border border-black/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2.5 border-b border-black/8">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-[#6C4CF1]/12 text-[#6C4CF1] flex items-center justify-center">
              <Bell className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#201C2B] leading-tight">Notifications</h2>
              {unreadCount > 0 && (
                <p className="text-[11.5px] font-semibold text-[#6C4CF1] leading-tight">
                  {unreadCount} unread
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 rounded-full bg-[#6C4CF1]/12 px-3 py-1.5 text-[11.5px] font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1]/20 transition cursor-pointer"
                title="Mark all notifications as read"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="h-8 w-8 rounded-full bg-black/5 text-[#5D576B] hover:bg-black/10 flex items-center justify-center transition cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Filter tabs — high contrast in both light & dark modes */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-black/6">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition cursor-pointer ${
              filter === 'all'
                ? 'bg-[#6C4CF1] text-white shadow-sm'
                : 'bg-black/5 text-[#4B4659] hover:bg-black/10'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition cursor-pointer ${
              filter === 'unread'
                ? 'bg-[#6C4CF1] text-white shadow-sm'
                : 'bg-black/5 text-[#4B4659] hover:bg-black/10'
            }`}
          >
            Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-black/5">
          {visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="h-14 w-14 rounded-2xl bg-[#6C4CF1]/10 text-[#6C4CF1] flex items-center justify-center mb-3">
                <Bell className="h-6 w-6" />
              </div>
              <p className="text-[14.5px] font-semibold text-[#201C2B]">
                {filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
              </p>
              <p className="mt-1 text-[12.5px] text-[#6B6578] max-w-[260px]">
                Likes, comments, friend requests, new posts from friends, and post or story tags will appear here.
              </p>
            </div>
          ) : (
            visibleItems.map((notif) => {
              const badge = renderBadge(notif.type);
              const copy = formatNotificationCopy(notif);
              const pendingRequestId =
                notif.type === 'friend_request'
                  ? incomingRequestByFromUid?.[notif.actorUid]
                  : undefined;

              return (
                <div
                  key={notif.id}
                  onClick={() => onOpenNotification(notif)}
                  className={`group flex items-start gap-3 px-4 py-3 cursor-pointer transition ${
                    notif.read
                      ? 'hover:bg-black/[0.03]'
                      : 'bg-[#6C4CF1]/[0.06] hover:bg-[#6C4CF1]/[0.10]'
                  }`}
                >
                  {/* Avatar + type badge */}
                  <div className="relative shrink-0 mt-0.5">
                    <Avatar
                      initials={notif.actorInitials}
                      color={notif.actorColor}
                      photoUrl={notif.actorPhotoURL}
                      size="md"
                      shape="circle"
                      alt={notif.actorName}
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full ${badge.bg} ring-2 ring-white flex items-center justify-center shadow-sm`}
                    >
                      {badge.icon}
                    </span>
                  </div>

                  {/* Text body */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] leading-snug text-[#201C2B]">
                      <span className="font-bold">{notif.actorName}</span>{' '}
                      <span className="font-normal text-[#4A4458]">{copy.actionText}</span>
                    </p>
                    {copy.detail && (
                      <p className="mt-0.5 text-[12px] text-[#6A6476] line-clamp-2">{copy.detail}</p>
                    )}
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        notif.read ? 'text-[#8A8496]' : 'text-[#6C4CF1]'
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
                          className="px-3.5 py-1.5 rounded-lg bg-[#6C4CF1] text-white text-[12px] font-semibold hover:opacity-95 active:scale-[0.98] transition cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectFriendRequest(pendingRequestId, notif)}
                          className="px-3.5 py-1.5 rounded-lg bg-black/8 text-[#3A3547] text-[12px] font-semibold hover:bg-black/14 active:scale-[0.98] transition cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Optional preview thumbnail + unread dot + delete */}
                  <div className="shrink-0 flex items-center gap-2">
                    {notif.targetPreviewUrl && (
                      <img
                        src={notif.targetPreviewUrl}
                        alt=""
                        className="h-11 w-11 rounded-lg object-cover border border-black/10"
                        loading="lazy"
                      />
                    )}
                    <div className="flex flex-col items-center justify-center gap-2">
                      {!notif.read ? (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1877F2]" aria-label="Unread" />
                      ) : (
                        <span className="h-2.5 w-2.5" />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNotification(notif.id);
                        }}
                        aria-label="Remove notification"
                        className="h-6 w-6 rounded-full text-[#8A8496] hover:text-[#E5484D] hover:bg-black/6 flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
