import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Languages,
  Lightbulb,
  MessageSquarePlus,
  Mic,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  Video,
  Ban,
  Check,
  Smile,
  X,
} from 'lucide-react';
import type { CallMode } from '../hooks/useCallSession';
import type { Conversation, Person, PrivacyLevel, UserProfile } from '../types';
import {
  formatRelativeMinutes,
  getIcebreakerSuggestions,
  getLoopTranslateText,
} from '../utils/appLogic';
import { canStartDirectCall } from '../utils/callLogic';
import { Avatar } from './Avatar';

interface InboxViewProps {
  conversations: Conversation[];
  people: Person[];
  profile: UserProfile;
  activeConversationId: string | null;
  blockedIds: string[];
  callsAllowedFrom: PrivacyLevel;
  onSelectConversation: (id: string | null) => void;
  onStartConversationWithPerson: (person: Person) => void;
  onSendMessage: (conversationId: string, text: string, isVoiceNote?: boolean) => void;
  onReactMessage: (conversationId: string, messageId: string, emoji: string) => void;
  onAcceptRequest: (conversationId: string) => void;
  onIgnoreRequest: (conversationId: string) => void;
  onRequestDirectCall: (conversation: Conversation, mode: CallMode) => void;
  onBlockPersonById: (personId: string, personName: string) => void;
  onReportPersonById: (personId: string, personName: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  conversations,
  people,
  profile,
  activeConversationId,
  blockedIds,
  callsAllowedFrom,
  onSelectConversation,
  onStartConversationWithPerson,
  onSendMessage,
  onReactMessage,
  onAcceptRequest,
  onIgnoreRequest,
  onRequestDirectCall,
  onBlockPersonById,
  onReportPersonById,
}) => {
  const [filterTab, setFilterTab] = useState<'chats' | 'requests'>('chats');
  const [draft, setDraft] = useState('');
  const [translatedIds, setTranslatedIds] = useState<Record<string, boolean>>({});
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [icebreakerOffset, setIcebreakerOffset] = useState(0);
  const [showIcebreakersDrawer, setShowIcebreakersDrawer] = useState(false);
  const replyInputRef = useRef<HTMLInputElement | null>(null);

  const blockedSet = new Set(blockedIds);
  const visibleAll = conversations.filter((c) => !blockedSet.has(c.personId));
  const chats = visibleAll.filter((c) => !c.isRequest);
  const requests = visibleAll.filter((c) => c.isRequest);
  const list = filterTab === 'chats' ? chats : requests;

  const activeConversation = activeConversationId
    ? visibleAll.find((c) => c.id === activeConversationId) ?? null
    : null;

  const activePerson = useMemo(
    () =>
      activeConversation
        ? people.find((p) => p.id === activeConversation.personId) ?? null
        : null,
    [activeConversation, people],
  );

  const isNewConversation = Boolean(
    activeConversation && !activeConversation.isRequest && activeConversation.messages.length === 0,
  );

  const icebreakers = useMemo(
    () => getIcebreakerSuggestions(activePerson, profile, icebreakerOffset, 3),
    [activePerson, profile, icebreakerOffset],
  );

  const availablePeopleForNewChat = useMemo(() => {
    const blocked = new Set(blockedIds);
    const existingByPerson = new Map(visibleAll.map((c) => [c.personId, c]));
    return people
      .filter((p) => !blocked.has(p.id))
      .sort((a, b) => {
        const aHas = existingByPerson.has(a.id) ? 1 : 0;
        const bHas = existingByPerson.has(b.id) ? 1 : 0;
        return aHas - bHas;
      })
      .map((person) => ({
        person,
        existingConversation: existingByPerson.get(person.id) ?? null,
      }));
  }, [people, visibleAll, blockedIds]);

  useEffect(() => {
    setIcebreakerOffset(0);
    setShowIcebreakersDrawer(false);
    setDraft('');
  }, [activeConversationId]);

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeConversation || !draft.trim()) return;
    onSendMessage(activeConversation.id, draft.trim());
    setDraft('');
    setShowIcebreakersDrawer(false);
  };

  const handleUseIcebreaker = (prompt: string) => {
    setDraft(prompt);
    window.setTimeout(() => {
      replyInputRef.current?.focus();
    }, 0);
  };

  const handleSendIcebreaker = (prompt: string) => {
    if (!activeConversation) return;
    onSendMessage(activeConversation.id, prompt);
    setDraft('');
    setShowIcebreakersDrawer(false);
  };

  const toggleTranslate = (messageId: string) => {
    setTranslatedIds((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            Inbox
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            Continue conversations safely. Unknown contacts always arrive in Message Requests first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            New chat
          </button>

          <div className="inline-flex rounded-[14px] bg-[#F3F0FF] p-1">
            <button
              type="button"
              onClick={() => {
                setFilterTab('chats');
                onSelectConversation(null);
              }}
              aria-pressed={filterTab === 'chats'}
              className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filterTab === 'chats' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
              }`}
            >
              Chats ({chats.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterTab('requests');
                onSelectConversation(null);
              }}
              aria-pressed={filterTab === 'requests'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filterTab === 'requests' ? 'bg-white text-[#6C4CF1] shadow-xs' : 'text-[#524E5E]'
              }`}
            >
              <span>Requests</span>
              {requests.length > 0 ? (
                <span className="relative unread-badge-pulse inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6B70] px-1.5 text-xs font-semibold text-white tabular-nums">
                  {requests.length}
                </span>
              ) : (
                <span>(0)</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* List pane */}
        <section
          className={`lg:col-span-5 rounded-[20px] border border-[#E7E3F3] bg-white overflow-hidden ${
            activeConversation ? 'hidden lg:block' : 'block'
          }`}
        >
          {list.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#201C2B]">
                {filterTab === 'chats'
                  ? 'No conversations yet.'
                  : 'All caught up on requests.'}
              </p>
              <p className="text-sm text-[#716D7D]">
                {filterTab === 'chats'
                  ? 'Find a game or say hello to a friend.'
                  : 'New messages from people you haven’t connected with will appear here.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1EEF8]">
              {list.map((conv) => {
                const lastMessage = conv.messages[conv.messages.length - 1];
                const isSelected = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`flex w-full items-center gap-3.5 p-4 text-left transition-colors ${
                      isSelected ? 'bg-[#F3F0FF]' : 'hover:bg-[#FAF9FE]'
                    }`}
                  >
                    <Avatar
                      initials={conv.personInitials}
                      color={conv.avatarColor}
                      alt={conv.personName}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px] font-semibold text-[#201C2B]">
                          {conv.personName}
                        </span>
                        <span className="text-xs text-[#716D7D] whitespace-nowrap shrink-0 tabular-nums">
                          {formatRelativeMinutes(conv.lastActivityMinutes)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-sm text-[#716D7D]">
                        {conv.isRequest && conv.requestNote
                          ? conv.requestNote
                          : lastMessage?.text || 'Start a conversation'}
                      </p>
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="relative unread-badge-pulse unread-badge-pulse-purple inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#6C4CF1] px-1.5 text-xs font-semibold text-white tabular-nums">
                        {conv.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Thread pane */}
        <section
          className={`lg:col-span-7 rounded-[20px] border border-[#E7E3F3] bg-white overflow-hidden flex flex-col min-h-[460px] ${
            activeConversation ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-2">
              <p className="font-display text-lg font-semibold text-[#201C2B]">
                Choose a conversation
              </p>
              <p className="max-w-xs text-sm text-[#716D7D]">
                You can translate messages with LoopTranslate, send a voice note, or start a friend-only call.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEBF9] p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectConversation(null)}
                    aria-label="Back to conversations"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#F3F0FF] lg:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <Avatar
                    initials={activeConversation.personInitials}
                    color={activeConversation.avatarColor}
                    size="sm"
                    alt={activeConversation.personName}
                  />
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-semibold text-[#201C2B]">
                      {activeConversation.personName}
                    </h2>
                    <p className="truncate text-xs text-[#716D7D]">
                      {activeConversation.regionLabel} · {activeConversation.language}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {!activeConversation.isRequest && (() => {
                    const eligibility = canStartDirectCall(
                      activeConversation,
                      callsAllowedFrom,
                      blockedSet.has(activeConversation.personId),
                    );
                    return (
                      <>
                        <button
                          type="button"
                          disabled={!eligibility.allowed}
                          title={eligibility.reason || `Voice call ${activeConversation.personName}`}
                          onClick={() => onRequestDirectCall(activeConversation, 'voice')}
                          aria-label={`Voice call ${activeConversation.personName}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E7E3F3] text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Phone className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!eligibility.allowed}
                          title={eligibility.reason || `Video call ${activeConversation.personName}`}
                          onClick={() => onRequestDirectCall(activeConversation, 'video')}
                          aria-label={`Video call ${activeConversation.personName}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E7E3F3] text-[#201C2B] hover:bg-[#F3F0FF] disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Video className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() =>
                      onReportPersonById(activeConversation.personId, activeConversation.personName)
                    }
                    aria-label={`Report ${activeConversation.personName}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
                  >
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onBlockPersonById(activeConversation.personId, activeConversation.personName)
                    }
                    aria-label={`Block ${activeConversation.personName}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#D93D43] hover:bg-[#FFF0F0]"
                  >
                    <Ban className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {activeConversation.isRequest && (
                <div className="border-b border-[#EFEBF9] bg-[#F3F0FF] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#201C2B]">
                      Message request from {activeConversation.personName}
                    </p>
                    <p className="text-xs text-[#524E5E]">
                      {activeConversation.requestNote || 'Accept to unlock chat and friend-only calls, or ignore anytime.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onIgnoreRequest(activeConversation.id)}
                      className="min-h-[40px] rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-sm font-semibold text-[#524E5E] hover:bg-[#FAF9FE]"
                    >
                      Ignore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAcceptRequest(activeConversation.id);
                        setFilterTab('chats');
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Accept
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                {isNewConversation && (
                  <section
                    aria-label="Icebreaker prompt suggestions"
                    className="rounded-[18px] bg-[#F3F0FF]/65 p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-base font-semibold text-[#201C2B]">
                          Break the ice with {activeConversation.personName}
                        </h3>
                        <p className="mt-0.5 text-sm text-[#524E5E]">
                          Tailored starters from shared interests — edit first or send right away.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIcebreakerOffset((prev) => prev + 3)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-xs font-semibold text-[#201C2B] hover:bg-[#FAF9FE] whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                        Shuffle ideas
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {icebreakers.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-[14px] border border-[#E7E3F3] bg-white p-3.5 space-y-2.5"
                        >
                          <p className="text-xs font-semibold text-[#6C4CF1]">
                            {item.category}
                          </p>
                          <p className="text-[15px] leading-snug text-[#201C2B]">
                            {item.prompt}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleUseIcebreaker(item.prompt)}
                              className="min-h-[42px] rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                            >
                              Use in message
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendIcebreaker(item.prompt)}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-4 text-xs font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              Send now
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {activeConversation.messages.map((msg) => {
                  const isSelf = msg.sender === 'self';
                  const showTranslation = Boolean(translatedIds[msg.id]);
                  const canTranslate = !isSelf && msg.originalLanguage && msg.originalLanguage !== 'English';

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 text-[15px] leading-snug ${
                          isSelf
                            ? 'bg-[#6C4CF1] text-white'
                            : 'bg-[#F8F7FC] text-[#201C2B] border border-[#EFEBF9]'
                        }`}
                      >
                        {msg.isVoiceNote ? (
                          <p className="inline-flex items-center gap-2 font-medium">
                            <Mic className="h-4 w-4" aria-hidden="true" />
                            Voice note · {msg.voiceDuration || '0:08'}
                          </p>
                        ) : (
                          <p>{msg.text}</p>
                        )}
                        {showTranslation && canTranslate && (
                          <p className="mt-2 border-t border-[#E4DFF3] pt-2 text-sm text-[#524E5E]">
                            {getLoopTranslateText(msg.text, msg.originalLanguage || 'English')}
                          </p>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-2.5 text-xs text-[#716D7D]">
                        <span>{msg.timestamp}</span>
                        {msg.reaction && <span>{msg.reaction}</span>}
                        {canTranslate && (
                          <button
                            type="button"
                            onClick={() => toggleTranslate(msg.id)}
                            className="inline-flex items-center gap-1 font-semibold text-[#6C4CF1] hover:underline"
                          >
                            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                            {showTranslation ? 'Hide translation' : 'Translate'}
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              onReactMessage(
                                activeConversation.id,
                                msg.id,
                                msg.reaction === '😊' ? '❤️' : '😊',
                              )
                            }
                            aria-label="React to message"
                            className="inline-flex items-center gap-1 hover:text-[#201C2B]"
                          >
                            <Smile className="h-3.5 w-3.5" aria-hidden="true" />
                            React
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!activeConversation.isRequest && showIcebreakersDrawer && !isNewConversation && (
                <div
                  aria-label="Quick icebreaker ideas"
                  className="border-t border-[#EFEBF9] bg-[#F8F7FC] px-4 py-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#6C4CF1]">
                      Icebreaker ideas for {activeConversation.personName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIcebreakerOffset((prev) => prev + 3)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#201C2B] hover:text-[#6C4CF1]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Shuffle
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {icebreakers.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          handleUseIcebreaker(item.prompt);
                          setShowIcebreakersDrawer(false);
                        }}
                        className="rounded-xl border border-[#E7E3F3] bg-white px-3.5 py-2.5 text-left text-sm text-[#201C2B] hover:border-[#6C4CF1] hover:bg-[#F3F0FF]/50 transition-colors"
                      >
                        <span className="block text-[11px] font-semibold text-[#6C4CF1]">
                          {item.category}
                        </span>
                        <span className="mt-0.5 block leading-snug">{item.prompt}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!activeConversation.isRequest && (
                <form
                  onSubmit={handleSend}
                  className="flex items-center gap-2 border-t border-[#EFEBF9] p-3.5"
                >
                  {!isNewConversation && (
                    <button
                      type="button"
                      onClick={() => setShowIcebreakersDrawer((prev) => !prev)}
                      aria-pressed={showIcebreakersDrawer}
                      aria-label="Toggle icebreaker prompts"
                      title="Icebreaker prompts"
                      className={`inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] border transition-colors ${
                        showIcebreakersDrawer
                          ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                          : 'border-[#DDD7EE] bg-white text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1]'
                      }`}
                    >
                      <Lightbulb className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSendMessage(activeConversation.id, 'Sent a quick voice note', true)}
                    aria-label="Send voice note"
                    className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] border border-[#DDD7EE] bg-white text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1]"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <label htmlFor="chat-reply-input" className="sr-only">
                    Write a message
                  </label>
                  <input
                    ref={replyInputRef}
                    id="chat-reply-input"
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      isNewConversation
                        ? `Write a hello or pick an icebreaker for ${activeConversation.personName}…`
                        : 'Write a friendly message…'
                    }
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
              )}
            </>
          )}
        </section>
      </div>

      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-chat-modal-title"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="new-chat-modal-title" className="font-display text-xl font-semibold text-[#201C2B]">
                  Start a new conversation
                </h2>
                <p className="mt-1 text-sm text-[#716D7D]">
                  Choose someone to message — new chats include fun icebreaker prompts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                aria-label="Close new conversation dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[340px] divide-y divide-[#F1EEF8] overflow-y-auto rounded-2xl border border-[#E7E3F3]">
              {availablePeopleForNewChat.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#716D7D]">
                  No other members discovered yet. Open Explore to connect with someone first.
                </div>
              ) : (
                availablePeopleForNewChat.map(({ person, existingConversation }) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      setNewChatOpen(false);
                      setFilterTab(existingConversation?.isRequest ? 'requests' : 'chats');
                      onStartConversationWithPerson(person);
                    }}
                    className="flex w-full items-center justify-between gap-3 p-3.5 text-left hover:bg-[#F8F7FC] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        initials={person.initials}
                        color={person.avatarColor}
                        photoUrl={person.photoURL}
                        size="sm"
                        alt={person.name}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#201C2B]">
                          {person.name}
                          {person.isFriend ? (
                            <span className="ml-2 text-xs font-semibold text-[#175B40]">· Friend</span>
                          ) : null}
                        </p>
                        <p className="truncate text-xs text-[#716D7D]">
                          {person.username ? `@${person.username} · ` : ''}
                          {person.regionLabel} · {person.interests.slice(0, 2).join(', ')}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#6C4CF1] whitespace-nowrap shrink-0">
                      {existingConversation ? 'Open chat' : 'Say hello'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
