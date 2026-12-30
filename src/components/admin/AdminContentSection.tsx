import React, { useMemo, useState } from 'react';
import { EyeOff, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import { ThemedSelect } from '../ThemedSelect';
import type {
  AdminActor,
  AdminCommentRecord,
  AdminPostRecord,
  AdminStoryRecord,
} from '../../services/adminService';
import {
  deleteCommentAsModerator,
  deletePostPermanently,
  moderatePostVisibility,
  moderateStoryVisibility,
} from '../../services/adminService';
import { canPerformAdminAction, formatRelativeDateTime } from '../../utils/adminLogic';
import { getCloudinaryVideoPosterUrl, getPlayableVideoUrl } from '../../utils/socialFeedLogic';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminContentSectionProps {
  actor: AdminActor;
  mode: 'posts' | 'stories' | 'comments';
  posts: AdminPostRecord[];
  stories: AdminStoryRecord[];
  comments: AdminCommentRecord[];
  globalSearch: string;
  loading: boolean;
  hasMorePosts: boolean;
  hasMoreStories: boolean;
  dark: boolean;
  onRefresh: () => void;
  onLoadMorePosts: () => void;
  onLoadMoreStories: () => void;
  onToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

type ContentConfirm =
  | { kind: 'remove_post'; post: AdminPostRecord }
  | { kind: 'restore_post'; post: AdminPostRecord }
  | { kind: 'delete_post'; post: AdminPostRecord }
  | { kind: 'remove_story'; story: AdminStoryRecord }
  | { kind: 'restore_story'; story: AdminStoryRecord }
  | { kind: 'delete_comment'; comment: AdminCommentRecord }
  | null;

export const AdminContentSection: React.FC<AdminContentSectionProps> = ({
  actor,
  mode,
  posts,
  stories,
  comments,
  globalSearch,
  loading,
  hasMorePosts,
  hasMoreStories,
  dark,
  onRefresh,
  onLoadMorePosts,
  onLoadMoreStories,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'removed'>('all');
  const [confirmState, setConfirmState] = useState<ContentConfirm>(null);
  const [busy, setBusy] = useState(false);

  const canHardDelete = canPerformAdminAction(actor.role, 'delete_content');
  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (statusFilter !== 'all' && p.moderationStatus !== statusFilter) return false;
      if (effectiveSearch) {
        const hay = `${p.authorName} ${p.caption} ${p.regionLabel} ${p.id}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [posts, statusFilter, effectiveSearch]);

  const filteredStories = useMemo(() => {
    return stories.filter((s) => {
      if (statusFilter !== 'all' && s.moderationStatus !== statusFilter) return false;
      if (effectiveSearch) {
        const hay = `${s.authorName} ${s.caption} ${s.id}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [stories, statusFilter, effectiveSearch]);

  const filteredComments = useMemo(() => {
    return comments.filter((c) => {
      if (effectiveSearch) {
        const hay = `${c.authorName} ${c.text} ${c.postAuthorName} ${c.postId}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [comments, effectiveSearch]);

  const handleConfirm = async ({ reason }: { reason: string }) => {
    if (!confirmState) return;
    setBusy(true);
    try {
      if (confirmState.kind === 'remove_post') {
        await moderatePostVisibility({
          actor,
          postId: confirmState.post.id,
          moderationStatus: 'removed',
          reason,
        });
        onToast('Post removed from public feed.', 'success');
      } else if (confirmState.kind === 'restore_post') {
        await moderatePostVisibility({
          actor,
          postId: confirmState.post.id,
          moderationStatus: 'active',
          reason: reason || 'Restored after review',
        });
        onToast('Post restored.', 'success');
      } else if (confirmState.kind === 'delete_post') {
        await deletePostPermanently({ actor, postId: confirmState.post.id, reason });
        onToast('Post permanently deleted.', 'success');
      } else if (confirmState.kind === 'remove_story') {
        await moderateStoryVisibility({
          actor,
          storyId: confirmState.story.id,
          moderationStatus: 'removed',
          reason,
        });
        onToast('Story removed from visibility.', 'success');
      } else if (confirmState.kind === 'restore_story') {
        await moderateStoryVisibility({
          actor,
          storyId: confirmState.story.id,
          moderationStatus: 'active',
          reason: reason || 'Story restored',
        });
        onToast('Story restored.', 'success');
      } else if (confirmState.kind === 'delete_comment') {
        await deleteCommentAsModerator({
          actor,
          postId: confirmState.comment.postId,
          commentId: confirmState.comment.id,
          reason,
        });
        onToast('Comment removed and post counter updated.', 'success');
      }
      setConfirmState(null);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Moderation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = dark
    ? 'bg-[#0E0F15] border-white/12 text-white placeholder:text-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400';

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedCls}`} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${mode}…`}
              className={`h-10 w-full rounded-xl border pl-9 pr-3 text-sm focus:border-[#6C4CF1] focus:outline-none ${inputCls}`}
            />
          </div>
          <div className="flex items-center gap-2">
            {mode !== 'comments' && (
              <div className="w-[140px]">
                <ThemedSelect
                  title="Filter by status"
                  ariaLabel="Filter by status"
                  dark={dark}
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val as 'all' | 'active' | 'removed')}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    { value: 'removed', label: 'Removed' },
                  ]}
                  className="min-h-[40px]"
                />
              </div>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
        {mode === 'comments' && (
          <p className={`mt-2.5 text-xs ${mutedCls}`}>
            Showing comments from the most recent active posts. Private direct messages are never exposed here.
          </p>
        )}
      </div>

      {/* Posts Grid */}
      {mode === 'posts' && (
        <>
          {filteredPosts.length === 0 ? (
            <div className={`rounded-2xl border p-10 text-center text-sm ${cardCls} ${mutedCls}`}>
              {loading ? 'Loading posts…' : 'No posts match your filters.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredPosts.map((post) => {
                const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(post.imageUrl) || post.imageUrl.includes('/videos/');
                return (
                  <article key={post.id} className={`flex flex-col overflow-hidden rounded-2xl border ${cardCls}`}>
                    <div className="relative h-48 w-full bg-slate-900">
                      {post.imageUrl && !isVideo ? (
                        <img
                          src={post.imageUrl}
                          alt={post.caption || 'Post media'}
                          className="h-full w-full object-cover"
                        />
                      ) : post.imageUrl && isVideo ? (
                        <video
                          src={getPlayableVideoUrl(post.imageUrl)}
                          poster={getCloudinaryVideoPosterUrl(post.imageUrl) ?? undefined}
                          className="h-full w-full object-cover"
                          muted
                          playsInline
                          preload="metadata"
                        />
                      ) : null}
                      <span
                        className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          post.moderationStatus === 'removed'
                            ? 'bg-rose-600 text-white'
                            : 'bg-black/60 text-white'
                        }`}
                      >
                        {post.moderationStatus === 'removed' ? 'Removed' : post.visibility}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div>
                        <p className="text-sm font-semibold">{post.authorName}</p>
                        <p className={`text-xs ${mutedCls}`}>
                          {post.regionLabel} · {formatRelativeDateTime(post.createdAtMs)}
                        </p>
                      </div>
                      <p className={`line-clamp-2 text-xs ${mutedCls}`}>
                        {post.caption.replace(/\[\[thumb:[^\]]+\]\]/g, '').trim() || 'No caption'}
                      </p>
                      <div className={`flex items-center gap-4 text-xs tabular-nums ${mutedCls}`}>
                        <span>{post.likesCount} likes</span>
                        <span>{post.commentsCount} comments</span>
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2 pt-2">
                        {post.moderationStatus === 'active' ? (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'remove_post', post })}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-600 hover:bg-amber-500/25"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'restore_post', post })}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/25"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </button>
                        )}
                        {canHardDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'delete_post', post })}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {hasMorePosts && (
            <div className="text-center">
              <button
                type="button"
                onClick={onLoadMorePosts}
                className="rounded-xl bg-[#6C4CF1]/10 px-4 py-2 text-xs font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1]/20"
              >
                Load more posts
              </button>
            </div>
          )}
        </>
      )}

      {/* Stories Grid */}
      {mode === 'stories' && (
        <>
          {filteredStories.length === 0 ? (
            <div className={`rounded-2xl border p-10 text-center text-sm ${cardCls} ${mutedCls}`}>
              {loading ? 'Loading stories…' : 'No stories match your filters.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredStories.map((story) => {
                const expired = story.expiresAtMs > 0 && story.expiresAtMs <= Date.now();
                return (
                  <article key={story.id} className={`flex flex-col overflow-hidden rounded-2xl border ${cardCls}`}>
                    <div className="relative h-56 w-full bg-slate-900">
                      {story.imageUrl && (
                        <img
                          src={story.imageUrl}
                          alt={story.caption || 'Story media'}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span
                        className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          story.moderationStatus === 'removed'
                            ? 'bg-rose-600 text-white'
                            : expired
                              ? 'bg-slate-700 text-white'
                              : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {story.moderationStatus === 'removed'
                          ? 'Removed'
                          : expired
                            ? 'Expired'
                            : 'Active'}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <p className="truncate text-sm font-semibold">{story.authorName}</p>
                      <p className={`text-[11px] ${mutedCls}`}>
                        Expires: {formatRelativeDateTime(story.expiresAtMs)}
                      </p>
                      <p className={`text-[11px] tabular-nums ${mutedCls}`}>{story.viewsCount} views</p>
                      <div className="mt-auto pt-2">
                        {story.moderationStatus === 'active' ? (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'remove_story', story })}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/25"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                            Remove story
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'restore_story', story })}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/25"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {hasMoreStories && (
            <div className="text-center">
              <button
                type="button"
                onClick={onLoadMoreStories}
                className="rounded-xl bg-[#6C4CF1]/10 px-4 py-2 text-xs font-semibold text-[#6C4CF1] hover:bg-[#6C4CF1]/20"
              >
                Load more stories
              </button>
            </div>
          )}
        </>
      )}

      {/* Comments Table */}
      {mode === 'comments' && (
        <div className={`overflow-hidden rounded-2xl border ${cardCls}`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className={dark ? 'bg-white/5 text-slate-400' : 'bg-slate-50 text-slate-600'}>
                <tr className="text-xs font-semibold uppercase tracking-wide">
                  <th className="px-4 py-3">Author</th>
                  <th className="px-4 py-3">Comment</th>
                  <th className="px-4 py-3">Post</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${dark ? 'divide-white/8' : 'divide-slate-100'}`}>
                {filteredComments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className={`px-4 py-10 text-center text-sm ${mutedCls}`}>
                      {loading ? 'Loading comments…' : 'No comments found in recent posts.'}
                    </td>
                  </tr>
                ) : (
                  filteredComments.map((c) => (
                    <tr key={`${c.postId}_${c.id}`}>
                      <td className="px-4 py-3 font-medium">{c.authorName}</td>
                      <td className="max-w-xs px-4 py-3 text-xs">{c.text}</td>
                      <td className={`px-4 py-3 text-xs ${mutedCls}`}>
                        {c.postAuthorName} ({c.postId.slice(0, 8)}…)
                      </td>
                      <td className={`px-4 py-3 text-xs ${mutedCls}`}>
                        {formatRelativeDateTime(c.createdAtMs)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmState({ kind: 'delete_comment', comment: c })}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AdminConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.kind === 'delete_post'
            ? 'Permanently delete this post?'
            : confirmState?.kind === 'remove_post'
              ? 'Remove this post from public view?'
              : confirmState?.kind === 'restore_post'
                ? 'Restore this post?'
                : confirmState?.kind === 'remove_story'
                  ? 'Remove this story?'
                  : confirmState?.kind === 'restore_story'
                    ? 'Restore this story?'
                    : 'Remove this comment?'
        }
        description="This moderation action is recorded in the immutable admin activity log."
        confirmLabel={
          confirmState?.kind === 'restore_post' || confirmState?.kind === 'restore_story'
            ? 'Restore'
            : confirmState?.kind === 'delete_post'
              ? 'Delete permanently'
              : 'Confirm removal'
        }
        tone={
          confirmState?.kind === 'restore_post' || confirmState?.kind === 'restore_story'
            ? 'primary'
            : confirmState?.kind === 'delete_post' || confirmState?.kind === 'delete_comment'
              ? 'danger'
              : 'warning'
        }
        requireReason={
          confirmState?.kind !== 'restore_post' && confirmState?.kind !== 'restore_story'
        }
        busy={busy}
        dark={dark}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
};
