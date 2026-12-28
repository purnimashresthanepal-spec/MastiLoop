import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Check,
  Copy,
  LogOut,
  Mic,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/seedData';
import type { ActiveCallSession, CallMode } from '../hooks/useCallSession';
import type { Person, Room, UserProfile } from '../types';
import { filterRooms } from '../utils/appLogic';
import type { CallParticipant, CameraFacingMode } from '../utils/callLogic';
import { COMMUNITY_LIMITS, type CreateRoomInput } from '../utils/communityLogic';
import { Avatar } from './Avatar';
import { GroupCallPanel } from './calls/GroupCallPanel';

interface RoomsViewProps {
  rooms: Room[];
  profile: UserProfile;
  activeRoomId: string | null;
  previewRoom: Room | null;
  activeCall: ActiveCallSession | null;
  callParticipants: CallParticipant[];
  selfId: string | null;
  callPaused: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  handRaised: boolean;
  speakerOn: boolean;
  cameraFacing?: CameraFacingMode;
  switchingCamera?: boolean;
  elapsedSeconds: number;
  mediaNotice: string | null;
  canRetryConnection?: boolean;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  remoteRelayVideoFrames?: Record<string, string>;
  relayAudioBlocked?: boolean;
  onUnlockAudio?: () => void;
  onRetryConnection?: () => void;
  onSetPreviewRoom: (room: Room | null) => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onSendRoomMessage: (roomId: string, text: string) => void;
  onReportRoom: (room: Room) => void;
  onRequestGroupCall: (room: Room, mode: CallMode, options?: { startMuted?: boolean }) => void;
  onCreateRoom: (input: CreateRoomInput, startVoiceCall: boolean) => Promise<void> | void;
  onDeleteRoom?: (roomId: string) => Promise<void> | void;
  currentUid?: string;
  onLeaveGroupCall: () => void;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onSwitchCamera?: () => void;
  onToggleHand: () => void;
  onToggleSpeaker: () => void;
  onModerateCall: (
    action: 'mute-participant' | 'remove-participant' | 'toggle-pause',
    targetId?: string,
  ) => void;
  onCopyInvite: (link: string) => void;
  friends?: Person[];
  onInviteFriendsToRoom?: (
    room: Room,
    friendUids: string[],
    withCallRing: boolean,
  ) => Promise<void> | void;
}

const CATEGORIES = ['All', 'Culture', 'Language Exchange', 'Games', 'Hangout'] as const;
const LANGUAGES = ['All', 'English', 'Japanese', 'Nepali'] as const;
const CREATE_LANGUAGES = ['Nepali', 'English', 'Japanese', 'Hindi'] as const;

export const RoomsView: React.FC<RoomsViewProps> = ({
  rooms,
  profile,
  activeRoomId,
  previewRoom,
  activeCall,
  callParticipants,
  selfId,
  callPaused,
  audioEnabled,
  videoEnabled,
  handRaised,
  speakerOn,
  cameraFacing = 'user',
  switchingCamera = false,
  elapsedSeconds,
  mediaNotice,
  canRetryConnection = false,
  localStream,
  remoteStreams,
  remoteRelayVideoFrames,
  relayAudioBlocked = false,
  onUnlockAudio,
  onRetryConnection,
  onSetPreviewRoom,
  onJoinRoom,
  onLeaveRoom,
  onSendRoomMessage,
  onReportRoom,
  onRequestGroupCall,
  onCreateRoom,
  onDeleteRoom,
  currentUid,
  onLeaveGroupCall,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onToggleHand,
  onToggleSpeaker,
  onModerateCall,
  onCopyInvite,
  friends = [],
  onInviteFriendsToRoom,
}) => {
  const [category, setCategory] = useState<string>('All');
  const [language, setLanguage] = useState<string>('All');
  const [draft, setDraft] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newCategory, setNewCategory] = useState<Room['category']>('Hangout');
  const [newLanguage, setNewLanguage] = useState<string>('Nepali');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [selectedInviteUids, setSelectedInviteUids] = useState<string[]>([]);
  const [ringOnInvite, setRingOnInvite] = useState(true);
  const [inviting, setInviting] = useState(false);

  const filteredRooms = useMemo(
    () => filterRooms(rooms, category, language),
    [rooms, category, language],
  );

  const activeRoom = activeRoomId
    ? rooms.find((r) => r.id === activeRoomId) ?? null
    : null;

  const canDeleteActiveRoom = Boolean(
    activeRoom &&
      onDeleteRoom &&
      COMMUNITY_LIMITS.CUSTOM_ROOM_ID_PATTERN.test(activeRoom.id) &&
      ((currentUid && activeRoom.hostUid === currentUid) ||
        (!activeRoom.hostUid && activeRoom.hostName === profile.displayName)),
  );

  const handleCreateSubmit = async (startVoiceCall: boolean) => {
    const trimmedTitle = newTitle.trim();
    if (trimmedTitle.length < COMMUNITY_LIMITS.ROOM_TITLE_MIN) {
      setCreateError('Please enter a room name (at least 3 characters).');
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      await onCreateRoom(
        {
          title: trimmedTitle,
          topic: newTopic.trim(),
          category: newCategory,
          language: newLanguage,
        },
        startVoiceCall,
      );
      setCreateOpen(false);
      setNewTitle('');
      setNewTopic('');
      setNewCategory('Hangout');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create room right now.');
    } finally {
      setCreating(false);
    }
  };

  const handleSendMessage = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeRoom || !draft.trim()) return;
    onSendRoomMessage(activeRoom.id, draft.trim());
    setDraft('');
  };

  const filteredInviteFriends = useMemo(() => {
    const q = inviteSearch.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => {
      const name = (f.name ?? '').toLowerCase();
      const username = (f.username ?? '').toLowerCase();
      const country = (f.country ?? '').toLowerCase();
      return name.includes(q) || username.includes(q) || country.includes(q);
    });
  }, [friends, inviteSearch]);

  const toggleInviteFriend = (uid: string) => {
    setSelectedInviteUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= 10) return prev;
      return [...prev, uid];
    });
  };

  const handleOpenInviteModal = () => {
    setInviteSearch('');
    setSelectedInviteUids([]);
    setRingOnInvite(true);
    setInviteOpen(true);
  };

  const handleSendRoomInvites = async () => {
    if (!activeRoom || !onInviteFriendsToRoom || selectedInviteUids.length === 0) return;
    setInviting(true);
    try {
      await onInviteFriendsToRoom(activeRoom, selectedInviteUids, ringOnInvite);
      setInviteOpen(false);
      setSelectedInviteUids([]);
    } finally {
      setInviting(false);
    }
  };

  const activeRoomShareUrl =
    activeRoom && typeof window !== 'undefined'
      ? `${window.location.origin}/?call=room:${encodeURIComponent(activeRoom.id)}`
      : '';

  if (activeRoom) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (activeCall?.channelId === `room:${activeRoom.id}`) {
                onLeaveGroupCall();
              }
              onLeaveRoom();
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All rooms
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onInviteFriendsToRoom && (
              <button
                type="button"
                onClick={handleOpenInviteModal}
                data-testid="room-invite-friends-button"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#6C4CF1]/40 bg-[#F3F0FF] px-3.5 py-2 text-sm font-semibold text-[#5738DB] hover:bg-[#E7E0FF]"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Invite friends
              </button>
            )}
            {canDeleteActiveRoom && activeRoom && (
              <button
                type="button"
                onClick={() => {
                  if (activeCall?.channelId === `room:${activeRoom.id}`) {
                    onLeaveGroupCall();
                  }
                  void onDeleteRoom?.(activeRoom.id);
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5C5C7] bg-white px-3.5 py-2 text-sm font-semibold text-[#B4232A] hover:bg-[#FFF4F4]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete room
              </button>
            )}
            <button
              type="button"
              onClick={() => onReportRoom(activeRoom)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E7E3F3] bg-white px-3.5 py-2 text-sm font-semibold text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Report room
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeCall?.channelId === `room:${activeRoom.id}`) {
                  onLeaveGroupCall();
                }
                onLeaveRoom();
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3.5 py-2 text-sm font-semibold text-[#D93D43] hover:bg-[#FFE6E7]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Leave room
            </button>
          </div>
        </div>

        <GroupCallPanel
          roomId={activeRoom.id}
          roomTitle={activeRoom.title}
          activeCall={activeCall}
          participants={callParticipants}
          selfId={selfId}
          paused={callPaused}
          audioEnabled={audioEnabled}
          videoEnabled={videoEnabled}
          handRaised={handRaised}
          speakerOn={speakerOn}
          cameraFacing={cameraFacing}
          switchingCamera={switchingCamera}
          elapsedSeconds={elapsedSeconds}
          mediaNotice={mediaNotice}
          canRetryConnection={canRetryConnection}
          localStream={localStream}
          remoteStreams={remoteStreams}
          remoteRelayVideoFrames={remoteRelayVideoFrames}
          relayAudioBlocked={relayAudioBlocked}
          onUnlockAudio={onUnlockAudio}
          onRetryConnection={onRetryConnection}
          onRequestJoinCall={(mode) => onRequestGroupCall(activeRoom, mode)}
          onLeaveCall={onLeaveGroupCall}
          onToggleAudio={onToggleAudio}
          onToggleVideo={onToggleVideo}
          onSwitchCamera={onSwitchCamera}
          onToggleHand={onToggleHand}
          onToggleSpeaker={onToggleSpeaker}
          onModerate={onModerateCall}
          onCopyInvite={onCopyInvite}
          onOpenInvite={onInviteFriendsToRoom ? handleOpenInviteModal : undefined}
          onReportRoom={() => onReportRoom(activeRoom)}
        />

        <section className="rounded-[22px] border border-[#E7E3F3] bg-white overflow-hidden">
          <div className="border-b border-[#EFEBF9] bg-[#F3F0FF]/70 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm text-[#716D7D] tabular-nums">
                  {activeRoom.category} · {activeRoom.language} · {activeRoom.participantsCount} listening & chatting
                </p>
                <h1 className="mt-1 font-display text-2xl font-semibold text-[#201C2B]">
                  {activeRoom.title}
                </h1>
                <p className="mt-1 text-[15px] text-[#524E5E]">{activeRoom.topic}</p>
              </div>
              <div className="flex items-center gap-2.5 text-sm text-[#524E5E]">
                <Avatar
                  initials={activeRoom.hostInitials}
                  color={activeRoom.hostColor}
                  size="sm"
                />
                <span>Hosted by {activeRoom.hostName}</span>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div className="max-h-[340px] space-y-3 overflow-y-auto pr-1">
              {activeRoom.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${msg.isSelf ? 'flex-row-reverse' : ''}`}
                >
                  <Avatar
                    initials={msg.senderInitials}
                    color={msg.avatarColor}
                    size="sm"
                    alt={msg.senderName}
                  />
                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-[15px] ${
                      msg.isSelf
                        ? 'bg-[#6C4CF1] text-white'
                        : 'bg-[#F8F7FC] text-[#201C2B]'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold mb-0.5 ${
                        msg.isSelf ? 'text-white/80' : 'text-[#716D7D]'
                      }`}
                    >
                      {msg.senderName} · {msg.timestamp}
                    </p>
                    <p className="leading-snug">{msg.text}</p>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendMessage} className="flex items-center gap-2 pt-2 border-t border-[#F1EEF8]">
              <label htmlFor="room-chat-input" className="sr-only">
                Send a message in {activeRoom.title}
              </label>
              <input
                id="room-chat-input"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Say hello as ${profile.displayName}…`}
                className="min-h-[46px] flex-1 rounded-[14px] border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-[15px] text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-[#6C4CF1] text-white hover:bg-[#5738DB]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>

        {inviteOpen && onInviteFriendsToRoom && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#201C2B]/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-friends-title"
          >
            <div className="flex max-h-[88vh] w-full max-w-md flex-col rounded-[22px] border border-[#E7E3F3] bg-white p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="invite-friends-title" className="font-display text-xl font-semibold text-[#201C2B]">
                    Invite friends
                  </h2>
                  <p className="mt-0.5 text-sm text-[#716D7D]">
                    {activeRoom.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  aria-label="Close invite modal"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8798]" aria-hidden="true" />
                <input
                  type="text"
                  value={inviteSearch}
                  onChange={(e) => setInviteSearch(e.target.value)}
                  placeholder="Search friends…"
                  className="min-h-[42px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] pl-9 pr-3 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E7E3F3] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#201C2B]">
                <input
                  type="checkbox"
                  checked={ringOnInvite}
                  onChange={(e) => setRingOnInvite(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6C4CF1]"
                />
                <BellRing className="h-4 w-4 shrink-0 text-[#6C4CF1]" aria-hidden="true" />
                <span className="leading-snug">
                  Ring their phone for voice call
                  <span className="block text-xs text-[#716D7D]">
                    Sends a high-priority call alert when they are away.
                  </span>
                </span>
              </label>

              <div className="min-h-[120px] flex-1 space-y-1.5 overflow-y-auto pr-1">
                {friends.length === 0 ? (
                  <p className="rounded-xl bg-[#F8F7FC] px-4 py-6 text-center text-sm text-[#716D7D]">
                    Add friends first to invite them directly, or share the room link below.
                  </p>
                ) : filteredInviteFriends.length === 0 ? (
                  <p className="rounded-xl bg-[#F8F7FC] px-4 py-6 text-center text-sm text-[#716D7D]">
                    No friends match “{inviteSearch}”.
                  </p>
                ) : (
                  filteredInviteFriends.map((friend) => {
                    const uid = friend.uid ?? friend.id;
                    const selected = selectedInviteUids.includes(uid);
                    return (
                      <button
                        key={uid}
                        type="button"
                        onClick={() => toggleInviteFriend(uid)}
                        aria-pressed={selected}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? 'border-[#6C4CF1] bg-[#F3F0FF]'
                            : 'border-[#EFEBF9] bg-white hover:bg-[#F8F7FC]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            initials={friend.initials}
                            color={friend.avatarColor}
                            photoUrl={friend.photoURL}
                            size="sm"
                            alt={friend.name}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#201C2B]">
                              {friend.name}
                            </p>
                            <p className="truncate text-xs text-[#716D7D]">
                              {friend.username ? `@${friend.username}` : friend.country}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                              : 'border-[#CCC5DF] bg-white'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EEF8] pt-3">
                <button
                  type="button"
                  onClick={() => onCopyInvite(activeRoomShareUrl)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                >
                  <Copy className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  Copy link
                </button>
                <button
                  type="button"
                  disabled={inviting || selectedInviteUids.length === 0}
                  onClick={() => void handleSendRoomInvites()}
                  data-testid="send-room-invite-button"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {inviting
                    ? 'Sending…'
                    : selectedInviteUids.length > 0
                      ? `Invite (${selectedInviteUids.length})`
                      : 'Send invite'}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-[22px] border border-[#E7E3F3] bg-[#F3F0FF]">
        <div className="grid grid-cols-1 items-center lg:grid-cols-12">
          <div className="p-6 sm:p-7 lg:col-span-6 space-y-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
              Rooms & hangouts
            </h1>
            <p className="text-[15px] leading-relaxed text-[#524E5E]">
              Create your own room for group voice calls or join an existing hangout anytime.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setCreateOpen(true);
                }}
                data-testid="create-room-button"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5738DB] transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create room
              </button>
            </div>
          </div>
          <div className="lg:col-span-6">
            <img
              src={ASSETS.roomHangoutBanner}
              alt="Cozy tea mugs, headphones, and gentle purple sound waves"
              referrerPolicy="no-referrer"
              className="h-44 w-full object-cover lg:h-48"
            />
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Room categories">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                  : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-[#716D7D]">
          <span>Language</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#DDD7EE] bg-white px-3 text-sm font-medium text-[#201C2B]"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filteredRooms.length === 0 ? (
        <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#201C2B]">
            It’s quiet right now. Explore upcoming hangouts.
          </p>
          <p className="text-sm text-[#716D7D]">
            Try choosing another language or category filter, or start your own voice room.
          </p>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[14px] bg-[#6C4CF1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5738DB]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create room
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRooms.map((room) => (
            <article
              key={room.id}
              className="flex flex-col rounded-[20px] border border-[#E7E3F3] bg-white p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-[#716D7D] tabular-nums">
                    {room.category} · {room.language}
                    {room.scheduledTime ? ` · ${room.scheduledTime}` : ''}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#201C2B]">
                    {room.title}
                  </h2>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#524E5E] tabular-nums">
                  <Users className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  {room.participantsCount}
                </span>
              </div>

              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#524E5E]">
                {room.topic}
              </p>

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#F1EEF8] pt-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar initials={room.hostInitials} color={room.hostColor} size="sm" alt={room.hostName} />
                  <span className="truncate text-sm text-[#716D7D]">
                    Host: <span className="font-medium text-[#201C2B]">{room.hostName}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onJoinRoom(room.id);
                      onRequestGroupCall(room, 'voice', { startMuted: false });
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] transition-colors whitespace-nowrap"
                  >
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPreviewRoom(room)}
                    className="min-h-[42px] rounded-[14px] bg-[#F3F0FF] px-3.5 py-2 text-sm font-semibold text-[#6C4CF1] hover:bg-[#E7E0FF] transition-colors whitespace-nowrap"
                  >
                    Preview
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Room preview modal before joining */}
      {previewRoom && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-preview-title"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-[#716D7D] tabular-nums">
                  {previewRoom.category} · {previewRoom.language} · {previewRoom.participantsCount} inside
                </p>
                <h2 id="room-preview-title" className="mt-1 font-display text-xl font-semibold text-[#201C2B]">
                  {previewRoom.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSetPreviewRoom(null)}
                aria-label="Close room preview"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-[15px] leading-relaxed text-[#524E5E]">
              {previewRoom.description}
            </p>

            <div className="rounded-2xl bg-[#F8F7FC] p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-[#201C2B]">
                <ShieldCheck className="h-4 w-4 text-[#2BAE7B]" aria-hidden="true" />
                Room guidelines
              </p>
              <ul className="space-y-1.5 text-sm text-[#524E5E] list-disc pl-5">
                {previewRoom.rules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onReportRoom(previewRoom);
                  onSetPreviewRoom(null);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                Report
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = previewRoom.id;
                    onSetPreviewRoom(null);
                    onJoinRoom(id);
                  }}
                  className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                >
                  Join muted
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const room = previewRoom;
                    onSetPreviewRoom(null);
                    onJoinRoom(room.id);
                    onRequestGroupCall(room, 'voice', { startMuted: false });
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5738DB]"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Voice call
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Room modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-room-title"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="create-room-title" className="font-display text-xl font-semibold text-[#201C2B]">
                  Create a room
                </h2>
                <p className="mt-0.5 text-sm text-[#716D7D]">
                  Host a hangout room with live chat and group voice calls.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create room modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="new-room-title" className="mb-1 block text-xs font-semibold text-[#524E5E]">
                  Room name
                </label>
                <input
                  id="new-room-title"
                  type="text"
                  maxLength={COMMUNITY_LIMITS.ROOM_TITLE_MAX}
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    setCreateError(null);
                  }}
                  placeholder="e.g. Friday Evening Chiya & Chat"
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-room-topic" className="mb-1 block text-xs font-semibold text-[#524E5E]">
                  Topic (optional)
                </label>
                <textarea
                  id="new-room-topic"
                  rows={2}
                  maxLength={COMMUNITY_LIMITS.ROOM_TOPIC_MAX}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="What are we talking about today?"
                  className="w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-room-category" className="mb-1 block text-xs font-semibold text-[#524E5E]">
                    Category
                  </label>
                  <select
                    id="new-room-category"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as Room['category'])}
                    className="min-h-[42px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                  >
                    {COMMUNITY_LIMITS.ROOM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-room-language" className="mb-1 block text-xs font-semibold text-[#524E5E]">
                    Language
                  </label>
                  <select
                    id="new-room-language"
                    value={newLanguage}
                    onChange={(e) => setNewLanguage(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3 text-sm text-[#201C2B]"
                  >
                    {CREATE_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {createError && (
                <p className="rounded-xl border border-[#F5C2C4] bg-[#FFF5F5] px-3 py-2 text-xs font-medium text-[#B4232A]" role="alert">
                  {createError}
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateSubmit(false)}
                className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-60"
              >
                Create room
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateSubmit(true)}
                data-testid="create-and-voice-call-button"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                {creating ? 'Creating…' : 'Create & voice call'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
