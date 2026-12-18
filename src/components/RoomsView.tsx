import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  LogOut,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/seedData';
import type { ActiveCallSession, CallMode } from '../hooks/useCallSession';
import type { Room, UserProfile } from '../types';
import { filterRooms } from '../utils/appLogic';
import type { CallParticipant, CameraFacingMode } from '../utils/callLogic';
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
  onRequestGroupCall: (room: Room, mode: CallMode) => void;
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
}

const CATEGORIES = ['All', 'Culture', 'Language Exchange', 'Games', 'Hangout'] as const;
const LANGUAGES = ['All', 'English', 'Japanese', 'Nepali'] as const;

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
  onLeaveGroupCall,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onToggleHand,
  onToggleSpeaker,
  onModerateCall,
  onCopyInvite,
}) => {
  const [category, setCategory] = useState<string>('All');
  const [language, setLanguage] = useState<string>('All');
  const [draft, setDraft] = useState('');

  const filteredRooms = useMemo(
    () => filterRooms(rooms, category, language),
    [rooms, category, language],
  );

  const activeRoom = activeRoomId
    ? rooms.find((r) => r.id === activeRoomId) ?? null
    : null;

  const handleSendMessage = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeRoom || !draft.trim()) return;
    onSendRoomMessage(activeRoom.id, draft.trim());
    setDraft('');
  };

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

          <div className="flex items-center gap-2">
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

      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-[22px] border border-[#E7E3F3] bg-[#F3F0FF]">
        <div className="grid grid-cols-1 items-center lg:grid-cols-12">
          <div className="p-6 sm:p-7 lg:col-span-6 space-y-2">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
              Rooms & hangouts
            </h1>
            <p className="text-[15px] leading-relaxed text-[#524E5E]">
              Preview any room’s topic, host, and guidelines before stepping inside. Every room starts text-first and muted.
            </p>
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
        <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-10 text-center space-y-2">
          <p className="font-display text-lg font-semibold text-[#201C2B]">
            It’s quiet right now. Explore upcoming hangouts.
          </p>
          <p className="text-sm text-[#716D7D]">
            Try choosing another language or category filter.
          </p>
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
                <button
                  type="button"
                  onClick={() => onSetPreviewRoom(room)}
                  className="min-h-[42px] rounded-[14px] bg-[#F3F0FF] px-4 py-2 text-sm font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Preview room
                </button>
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

            <div className="flex items-center justify-between gap-3 pt-1">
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
              <button
                type="button"
                onClick={() => {
                  const id = previewRoom.id;
                  onSetPreviewRoom(null);
                  onJoinRoom(id);
                }}
                className="min-h-[46px] rounded-[14px] bg-[#6C4CF1] px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-[#5738DB]"
              >
                Join muted
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
