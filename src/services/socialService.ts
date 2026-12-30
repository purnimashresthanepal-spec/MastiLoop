import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ImageStatus,
  PostComment,
  PostVisibility,
  SocialPost,
  StatusViewerEntry,
  UserProfile,
} from '../types';
import {
  clampSocialText,
  filterAndSortPosts,
  isSafeRepostStoragePath,
  isStatusExpired,
  isTextOnlyPost,
  SOCIAL_LIMITS,
  sortPostComments,
  STATUS_LIFETIME_MS,
} from '../utils/socialFeedLogic';
import { PROFILE_LIMITS, validateUsername } from '../utils/profileSyncLogic';
import { deleteStorageObjectByPathOrUrl } from './storageMediaService';

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function mapDocToSocialPost(docSnap: QueryDocumentSnapshot | { id: string; data: () => Record<string, unknown> }): SocialPost {
  const data = docSnap.data();
  const visibility: PostVisibility = data.visibility === 'friends' ? 'friends' : 'public';
  return {
    id: String(data.id || docSnap.id),
    authorUid: String(data.authorUid || ''),
    authorName: String(data.authorName || 'Member'),
    authorUsername: typeof data.authorUsername === 'string' ? data.authorUsername : undefined,
    authorInitials: String(data.authorInitials || 'ML'),
    avatarColor: String(data.avatarColor || '#6C4CF1'),
    authorPhotoURL: typeof data.authorPhotoURL === 'string' ? data.authorPhotoURL : undefined,
    regionLabel: String(data.regionLabel || 'Worldwide'),
    imageUrl: String(data.imageUrl || ''),
    mediaUrls: Array.isArray(data.mediaUrls)
      ? data.mediaUrls
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, SOCIAL_LIMITS.MAX_POST_PHOTOS)
      : undefined,
    mediaPaths: Array.isArray(data.mediaPaths)
      ? data.mediaPaths
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, SOCIAL_LIMITS.MAX_POST_PHOTOS)
      : undefined,
    storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
    caption: String(data.caption || ''),
    visibility,
    likesCount: typeof data.likesCount === 'number' ? Math.max(0, data.likesCount) : 0,
    commentsCount: typeof data.commentsCount === 'number' ? Math.max(0, data.commentsCount) : 0,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapDocToImageStatus(docSnap: QueryDocumentSnapshot | { id: string; data: () => Record<string, unknown> }): ImageStatus {
  const data = docSnap.data();
  const createdAtMs = toMillis(data.createdAt);
  return {
    id: String(data.id || docSnap.id),
    authorUid: String(data.authorUid || ''),
    authorName: String(data.authorName || 'Member'),
    authorInitials: String(data.authorInitials || 'ML'),
    avatarColor: String(data.avatarColor || '#6C4CF1'),
    authorPhotoURL: typeof data.authorPhotoURL === 'string' ? data.authorPhotoURL : undefined,
    imageUrl: String(data.imageUrl || ''),
    storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
    caption: String(data.caption || ''),
    visibility: data.visibility === 'public' ? 'public' : 'friends',
    viewsCount: typeof data.viewsCount === 'number' ? Math.max(0, data.viewsCount) : 0,
    createdAtMs,
    expiresAtMs: toMillis(data.expiresAt, createdAtMs + STATUS_LIFETIME_MS),
  };
}

export interface PostsPageResult {
  posts: SocialPost[];
  publicCursor: QueryDocumentSnapshot | null;
  hasMorePublic: boolean;
  indexWarning?: boolean;
}

export async function fetchSocialPostsPage(params: {
  selfUid: string;
  friendUids: string[];
  blockedIds: string[];
  publicCursor?: QueryDocumentSnapshot | null;
  pageSize?: number;
}): Promise<PostsPageResult> {
  const pageSize = params.pageSize ?? SOCIAL_LIMITS.FEED_PAGE_SIZE;
  const collected: SocialPost[] = [];
  let nextPublicCursor: QueryDocumentSnapshot | null = null;
  let hasMorePublic = false;
  let indexWarning = false;

  // 1. Paginated public posts
  try {
    const publicConstraints = [
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(params.publicCursor ? [startAfter(params.publicCursor)] : []),
      limit(pageSize),
    ];
    const publicSnap = await getDocs(query(collection(db, 'posts'), ...publicConstraints));
    publicSnap.docs.forEach((d) => {
      if (d.data().moderationStatus === 'removed') return;
      collected.push(mapDocToSocialPost(d));
    });
    nextPublicCursor =
      publicSnap.docs.length > 0 ? publicSnap.docs[publicSnap.docs.length - 1] : null;
    hasMorePublic = publicSnap.docs.length === pageSize;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('index') || msg.includes('failed-precondition')) {
      indexWarning = true;
      const fallbackSnap = await getDocs(
        query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(24)),
      );
      fallbackSnap.docs.forEach((d) => {
        if (d.data().moderationStatus === 'removed') return;
        collected.push(mapDocToSocialPost(d));
      });
      hasMorePublic = false;
    } else {
      handleFirestoreError(error, OperationType.LIST, 'posts');
    }
  }

  // 2. First-page fetch of own posts + friends-only posts
  if (!params.publicCursor) {
    try {
      const selfSnap = await getDocs(
        query(collection(db, 'posts'), where('authorUid', '==', params.selfUid), limit(20)),
      );
      selfSnap.docs.forEach((d) => {
        if (d.data().moderationStatus === 'removed') return;
        collected.push(mapDocToSocialPost(d));
      });
    } catch {
      // Non-fatal if self posts fail independently
    }

    const activeFriends = params.friendUids.filter((uid) => uid && uid !== params.selfUid).slice(0, 12);
    if (activeFriends.length > 0) {
      const friendResults = await Promise.allSettled(
        activeFriends.map((friendUid) =>
          getDocs(
            query(
              collection(db, 'posts'),
              where('authorUid', '==', friendUid),
              where('visibility', '==', 'friends'),
              limit(8),
            ),
          ),
        ),
      );
      for (const res of friendResults) {
        if (res.status === 'fulfilled') {
          res.value.docs.forEach((d) => {
            if (d.data().moderationStatus === 'removed') return;
            collected.push(mapDocToSocialPost(d));
          });
        }
      }
    }
  }

  const posts = filterAndSortPosts(collected, {
    selfUid: params.selfUid,
    friendUids: params.friendUids,
    blockedIds: params.blockedIds,
  });

  return {
    posts,
    publicCursor: nextPublicCursor,
    hasMorePublic,
    indexWarning,
  };
}

export async function fetchUserLikedPostIds(uid: string, postIds: string[]): Promise<string[]> {
  if (!uid || postIds.length === 0) return [];
  const checks = await Promise.allSettled(
    postIds.slice(0, 30).map(async (postId) => {
      const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
      return snap.exists() ? postId : null;
    }),
  );
  return checks
    .filter((r): r is PromiseFulfilledResult<string | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((id): id is string => Boolean(id));
}

export async function createSocialPostInFirestore(params: {
  authorUid: string;
  profile: UserProfile;
  imageUrl: string;
  storagePath: string;
  mediaUrls?: string[];
  mediaPaths?: string[];
  caption: string;
  visibility: PostVisibility;
}): Promise<SocialPost> {
  const postId = `post_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `posts/${postId}`;
  const cleanCaption = clampSocialText(params.caption, SOCIAL_LIMITS.POST_CAPTION_MAX);
  const currentPostsCount = Math.max(0, params.profile.postsCount ?? 0);
  const primaryImageUrl = params.imageUrl.slice(0, SOCIAL_LIMITS.IMAGE_URL_MAX);
  const primaryStoragePath = params.storagePath.slice(0, SOCIAL_LIMITS.STORAGE_PATH_MAX);
  const cleanMediaUrls =
    Array.isArray(params.mediaUrls) && params.mediaUrls.length > 1
      ? params.mediaUrls
          .slice(0, SOCIAL_LIMITS.MAX_POST_PHOTOS)
          .map((u) => u.slice(0, SOCIAL_LIMITS.IMAGE_URL_MAX))
      : undefined;
  if (cleanMediaUrls && cleanMediaUrls[0] !== primaryImageUrl) {
    cleanMediaUrls[0] = primaryImageUrl;
  }
  const cleanMediaPaths =
    Array.isArray(params.mediaPaths) && params.mediaPaths.length > 1
      ? params.mediaPaths
          .slice(0, SOCIAL_LIMITS.MAX_POST_PHOTOS)
          .map((p) => p.slice(0, SOCIAL_LIMITS.STORAGE_PATH_MAX))
      : undefined;
  if (cleanMediaPaths && cleanMediaPaths[0] !== primaryStoragePath) {
    cleanMediaPaths[0] = primaryStoragePath;
  }

  const payload: Record<string, unknown> = {
    id: postId,
    authorUid: params.authorUid,
    authorName: clampSocialText(params.profile.displayName, SOCIAL_LIMITS.AUTHOR_NAME_MAX) || 'Member',
    authorInitials: clampSocialText(params.profile.avatarInitials, 4) || 'ML',
    avatarColor: PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(params.profile.avatarColor)
      ? params.profile.avatarColor
      : '#6C4CF1',
    regionLabel: clampSocialText(params.profile.country, SOCIAL_LIMITS.REGION_LABEL_MAX) || 'Worldwide',
    imageUrl: primaryImageUrl,
    storagePath: primaryStoragePath,
    caption: cleanCaption,
    visibility: params.visibility,
    likesCount: 0,
    commentsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanMediaUrls) {
    payload.mediaUrls = cleanMediaUrls;
  }
  if (cleanMediaPaths) {
    payload.mediaPaths = cleanMediaPaths;
  }

  const safeUsername = params.profile.username?.trim().toLowerCase() ?? '';
  if (safeUsername && validateUsername(safeUsername).valid) {
    payload.authorUsername = safeUsername;
  }
  const safePhotoUrl = params.profile.photoURL?.trim() ?? '';
  if (safePhotoUrl) {
    payload.authorPhotoURL = safePhotoUrl.slice(0, PROFILE_LIMITS.PHOTO_URL_MAX);
  }

  try {
    await setDoc(doc(db, 'posts', postId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const safeNextPostsCount = Number.isFinite(currentPostsCount)
    ? Math.max(0, Math.min(1_000_000, Math.floor(currentPostsCount) + 1))
    : 1;
  void updateDoc(doc(db, 'users', params.authorUid), {
    postsCount: safeNextPostsCount,
    lastActiveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  const now = Date.now();
  return {
    id: postId,
    authorUid: params.authorUid,
    authorName: String(payload.authorName),
    authorUsername: payload.authorUsername as string | undefined,
    authorInitials: String(payload.authorInitials),
    avatarColor: String(payload.avatarColor),
    authorPhotoURL: payload.authorPhotoURL as string | undefined,
    regionLabel: String(payload.regionLabel),
    imageUrl: primaryImageUrl,
    mediaUrls: cleanMediaUrls,
    mediaPaths: cleanMediaPaths,
    storagePath: primaryStoragePath,
    caption: cleanCaption,
    visibility: params.visibility,
    likesCount: 0,
    commentsCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function updateSocialPostInFirestore(params: {
  postId: string;
  caption: string;
  visibility: PostVisibility;
}): Promise<void> {
  const path = `posts/${params.postId}`;
  try {
    await updateDoc(doc(db, 'posts', params.postId), {
      caption: clampSocialText(params.caption, SOCIAL_LIMITS.POST_CAPTION_MAX),
      visibility: params.visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSocialPostInFirestore(params: {
  post: SocialPost;
  authorUid: string;
  currentPostsCount: number;
}): Promise<void> {
  const path = `posts/${params.post.id}`;
  try {
    await deleteDoc(doc(db, 'posts', params.post.id));
    if (!isSafeRepostStoragePath(params.post.storagePath) && !isTextOnlyPost(params.post)) {
      const cleanupTargets = new Set<string>();
      const primary = params.post.storagePath || params.post.imageUrl;
      if (primary) cleanupTargets.add(primary);
      (params.post.mediaPaths ?? []).forEach((p) => {
        if (p && !isSafeRepostStoragePath(p)) cleanupTargets.add(p);
      });
      if ((params.post.mediaPaths?.length ?? 0) === 0) {
        (params.post.mediaUrls ?? []).forEach((u) => {
          if (u) cleanupTargets.add(u);
        });
      }
      cleanupTargets.forEach((target) => {
        void deleteStorageObjectByPathOrUrl(target);
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  const safeNextPostsCount = Number.isFinite(params.currentPostsCount)
    ? Math.max(0, Math.min(1_000_000, Math.floor(params.currentPostsCount) - 1))
    : 0;
  void updateDoc(doc(db, 'users', params.authorUid), {
    postsCount: safeNextPostsCount,
    lastActiveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function togglePostLikeInFirestore(params: {
  postId: string;
  likerUid: string;
}): Promise<{ liked: boolean; likesCount: number }> {
  const postRef = doc(db, 'posts', params.postId);
  const likeRef = doc(db, 'posts', params.postId, 'likes', params.likerUid);
  const path = `posts/${params.postId}/likes/${params.likerUid}`;

  try {
    return await runTransaction(db, async (tx) => {
      const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);
      if (!postSnap.exists()) {
        throw new Error('This post is no longer available.');
      }
      const currentLikes = Number(postSnap.data()?.likesCount ?? 0);
      if (likeSnap.exists()) {
        const nextCount = Math.max(0, currentLikes - 1);
        tx.delete(likeRef);
        tx.update(postRef, {
          likesCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { liked: false, likesCount: nextCount };
      }
      const nextCount = currentLikes + 1;
      tx.set(likeRef, {
        postId: params.postId,
        likerUid: params.likerUid,
        createdAt: serverTimestamp(),
      });
      tx.update(postRef, {
        likesCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { liked: true, likesCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface PostLikeEntry {
  likerUid: string;
  createdAtMs: number;
}

export async function fetchPostLikers(postId: string, maxCount = 60): Promise<PostLikeEntry[]> {
  const path = `posts/${postId}/likes`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(maxCount)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          likerUid: String(data.likerUid || d.id),
          createdAtMs: toMillis(data.createdAt, 0),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export function subscribeToPostComments(
  postId: string,
  onUpdate: (comments: PostComment[]) => void,
): () => void {
  const q = query(
    collection(db, 'posts', postId, 'comments'),
    limit(SOCIAL_LIMITS.COMMENTS_PAGE_SIZE),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PostComment[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id || d.id),
          postId: String(data.postId || postId),
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'Member'),
          authorUsername:
            typeof data.authorUsername === 'string' ? data.authorUsername : undefined,
          authorInitials: String(data.authorInitials || 'ML'),
          avatarColor: String(data.avatarColor || '#6C4CF1'),
          authorPhotoURL:
            typeof data.authorPhotoURL === 'string' ? data.authorPhotoURL : undefined,
          text: String(data.text || ''),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      onUpdate(sortPostComments(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `posts/${postId}/comments`);
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function addPostCommentInFirestore(params: {
  postId: string;
  authorUid: string;
  profile: UserProfile;
  text: string;
}): Promise<number> {
  const commentId = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const postRef = doc(db, 'posts', params.postId);
  const commentRef = doc(db, 'posts', params.postId, 'comments', commentId);
  const path = `posts/${params.postId}/comments/${commentId}`;
  const cleanText = clampSocialText(params.text, SOCIAL_LIMITS.COMMENT_TEXT_MAX);

  const commentPayload: Record<string, unknown> = {
    id: commentId,
    postId: params.postId,
    authorUid: params.authorUid,
    authorName: clampSocialText(params.profile.displayName, SOCIAL_LIMITS.AUTHOR_NAME_MAX) || 'Member',
    authorInitials: clampSocialText(params.profile.avatarInitials, 4) || 'ML',
    avatarColor: PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(params.profile.avatarColor)
      ? params.profile.avatarColor
      : '#6C4CF1',
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  const safeCommentUsername = params.profile.username?.trim().toLowerCase() ?? '';
  if (safeCommentUsername && validateUsername(safeCommentUsername).valid) {
    commentPayload.authorUsername = safeCommentUsername;
  }
  const safeCommentPhotoUrl = params.profile.photoURL?.trim() ?? '';
  if (safeCommentPhotoUrl) {
    commentPayload.authorPhotoURL = safeCommentPhotoUrl.slice(0, PROFILE_LIMITS.PHOTO_URL_MAX);
  }

  try {
    return await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) {
        throw new Error('This post is no longer available.');
      }
      const nextCount = Number(postSnap.data()?.commentsCount ?? 0) + 1;
      tx.set(commentRef, commentPayload);
      tx.update(postRef, {
        commentsCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return nextCount;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePostCommentInFirestore(params: {
  postId: string;
  commentId: string;
}): Promise<number> {
  const postRef = doc(db, 'posts', params.postId);
  const commentRef = doc(db, 'posts', params.postId, 'comments', params.commentId);
  const path = `posts/${params.postId}/comments/${params.commentId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
      if (!commentSnap.exists()) {
        return Number(postSnap.data()?.commentsCount ?? 0);
      }
      if (!postSnap.exists()) {
        tx.delete(commentRef);
        return 0;
      }
      const nextCount = Math.max(0, Number(postSnap.data()?.commentsCount ?? 0) - 1);
      tx.delete(commentRef);
      tx.update(postRef, {
        commentsCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return nextCount;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cleanupExpiredOwnerStatuses(expiredStatuses: ImageStatus[]): Promise<void> {
  if (expiredStatuses.length === 0) return;
  await Promise.allSettled(
    expiredStatuses.map(async (st) => {
      await deleteDoc(doc(db, 'statuses', st.id));
      await deleteStorageObjectByPathOrUrl(st.storagePath || st.imageUrl);
    }),
  );
}

export async function fetchActiveStatusesFromFirestore(params: {
  selfUid: string;
  friendUids: string[];
}): Promise<ImageStatus[]> {
  const nowMs = Date.now();
  // Add small clock buffer so client query satisfies `expiresAt > request.time`
  const safeCursorTs = Timestamp.fromMillis(nowMs + 4000);
  const collected: ImageStatus[] = [];

  // 1. Own statuses (both active + expired so we can clean up expired docs/media)
  try {
    const selfSnap = await getDocs(
      query(collection(db, 'statuses'), where('authorUid', '==', params.selfUid), limit(20)),
    );
    const expiredOwn: ImageStatus[] = [];
    selfSnap.docs.forEach((d) => {
      const raw = d.data();
      const mapped = mapDocToImageStatus(d);
      if (isStatusExpired(mapped.expiresAtMs, nowMs)) {
        expiredOwn.push(mapped);
      } else if (raw.moderationStatus !== 'removed') {
        collected.push(mapped);
      }
    });
    if (expiredOwn.length > 0) {
      void cleanupExpiredOwnerStatuses(expiredOwn);
    }
  } catch {
    // Non-fatal
  }

  // 2. Active public statuses
  try {
    const publicSnap = await getDocs(
      query(
        collection(db, 'statuses'),
        where('visibility', '==', 'public'),
        where('expiresAt', '>', safeCursorTs),
        limit(SOCIAL_LIMITS.STATUS_LIST_LIMIT),
      ),
    );
    publicSnap.docs.forEach((d) => {
      if (d.data().moderationStatus === 'removed') return;
      const mapped = mapDocToImageStatus(d);
      if (!isStatusExpired(mapped.expiresAtMs, nowMs)) {
        collected.push(mapped);
      }
    });
  } catch {
    // Non-fatal if composite index isn't built yet
  }

  // 3. Active friend-only statuses
  const activeFriends = params.friendUids.filter((uid) => uid && uid !== params.selfUid).slice(0, 12);
  if (activeFriends.length > 0) {
    const friendResults = await Promise.allSettled(
      activeFriends.map((friendUid) =>
        getDocs(
          query(
            collection(db, 'statuses'),
            where('authorUid', '==', friendUid),
            where('visibility', '==', 'friends'),
            where('expiresAt', '>', safeCursorTs),
            limit(6),
          ),
        ),
      ),
    );
    for (const res of friendResults) {
      if (res.status === 'fulfilled') {
        res.value.docs.forEach((d) => {
          if (d.data().moderationStatus === 'removed') return;
          const mapped = mapDocToImageStatus(d);
          if (!isStatusExpired(mapped.expiresAtMs, nowMs)) {
            collected.push(mapped);
          }
        });
      }
    }
  }

  const byId = new Map<string, ImageStatus>();
  for (const st of collected) {
    byId.set(st.id, st);
  }
  return Array.from(byId.values());
}

export async function createImageStatusInFirestore(params: {
  authorUid: string;
  profile: UserProfile;
  imageUrl: string;
  storagePath: string;
  caption: string;
  visibility: PostVisibility;
}): Promise<ImageStatus> {
  const statusId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `statuses/${statusId}`;
  const now = Date.now();
  const expiresAtMs = now + STATUS_LIFETIME_MS;
  const cleanCaption = clampSocialText(params.caption, SOCIAL_LIMITS.STATUS_CAPTION_MAX);

  const payload: Record<string, unknown> = {
    id: statusId,
    authorUid: params.authorUid,
    authorName: clampSocialText(params.profile.displayName, SOCIAL_LIMITS.AUTHOR_NAME_MAX) || 'Member',
    authorInitials: clampSocialText(params.profile.avatarInitials, 4) || 'ML',
    avatarColor: PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(params.profile.avatarColor)
      ? params.profile.avatarColor
      : '#6C4CF1',
    imageUrl: params.imageUrl.slice(0, SOCIAL_LIMITS.IMAGE_URL_MAX),
    storagePath: params.storagePath.slice(0, SOCIAL_LIMITS.STORAGE_PATH_MAX),
    caption: cleanCaption,
    visibility: params.visibility,
    viewsCount: 0,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(expiresAtMs),
  };
  if (params.profile.photoURL) {
    payload.authorPhotoURL = params.profile.photoURL.slice(0, PROFILE_LIMITS.PHOTO_URL_MAX);
  }

  try {
    await writeBatch(db).set(doc(db, 'statuses', statusId), payload).commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: statusId,
    authorUid: params.authorUid,
    authorName: String(payload.authorName),
    authorInitials: String(payload.authorInitials),
    avatarColor: String(payload.avatarColor),
    authorPhotoURL: payload.authorPhotoURL as string | undefined,
    imageUrl: String(payload.imageUrl),
    storagePath: String(payload.storagePath),
    caption: cleanCaption,
    visibility: params.visibility,
    viewsCount: 0,
    createdAtMs: now,
    expiresAtMs,
  };
}

export async function deleteImageStatusInFirestore(status: ImageStatus): Promise<void> {
  const path = `statuses/${status.id}`;
  try {
    await deleteDoc(doc(db, 'statuses', status.id));
    if (!isSafeRepostStoragePath(status.storagePath)) {
      void deleteStorageObjectByPathOrUrl(status.storagePath || status.imageUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordStatusViewInFirestore(params: {
  statusId: string;
  viewerUid: string;
  profile: UserProfile;
}): Promise<number | null> {
  const statusRef = doc(db, 'statuses', params.statusId);
  const viewRef = doc(db, 'statuses', params.statusId, 'views', params.viewerUid);
  const path = `statuses/${params.statusId}/views/${params.viewerUid}`;

  try {
    return await runTransaction(db, async (tx) => {
      const [statusSnap, viewSnap] = await Promise.all([tx.get(statusRef), tx.get(viewRef)]);
      if (!statusSnap.exists()) return null;
      const data = statusSnap.data();
      if (data?.authorUid === params.viewerUid) return null;
      if (viewSnap.exists()) return Number(data?.viewsCount ?? 0);

      const nextCount = Number(data?.viewsCount ?? 0) + 1;
      const viewPayload: Record<string, unknown> = {
        statusId: params.statusId,
        viewerUid: params.viewerUid,
        viewerName: clampSocialText(params.profile.displayName, SOCIAL_LIMITS.AUTHOR_NAME_MAX) || 'Member',
        viewerInitials: clampSocialText(params.profile.avatarInitials, 4) || 'ML',
        viewerColor: PROFILE_LIMITS.AVATAR_COLOR_PATTERN.test(params.profile.avatarColor)
          ? params.profile.avatarColor
          : '#6C4CF1',
        viewedAt: serverTimestamp(),
      };
      if (params.profile.photoURL) {
        viewPayload.viewerPhotoURL = params.profile.photoURL.slice(0, PROFILE_LIMITS.PHOTO_URL_MAX);
      }

      tx.set(viewRef, viewPayload);
      tx.update(statusRef, { viewsCount: nextCount });
      return nextCount;
    });
  } catch {
    return null;
  }
}

export async function fetchStatusViewers(statusId: string): Promise<StatusViewerEntry[]> {
  const path = `statuses/${statusId}/views`;
  try {
    const snap = await getDocs(query(collection(db, 'statuses', statusId, 'views'), limit(50)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          viewerUid: String(data.viewerUid || d.id),
          viewerName: String(data.viewerName || 'Member'),
          viewerInitials: String(data.viewerInitials || 'ML'),
          viewerColor: String(data.viewerColor || '#6C4CF1'),
          viewerPhotoURL:
            typeof data.viewerPhotoURL === 'string' ? data.viewerPhotoURL : undefined,
          viewedAtMs: toMillis(data.viewedAt),
        };
      })
      .sort((a, b) => b.viewedAtMs - a.viewedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAuthorPostsFromFirestore(params: {
  authorUid: string;
  includeFriendsOnly: boolean;
  maxItems?: number;
}): Promise<SocialPost[]> {
  const authorUid = params.authorUid.trim();
  if (!authorUid) return [];
  const cap = Math.min(48, Math.max(12, params.maxItems ?? 36));
  const collected: SocialPost[] = [];

  try {
    const publicSnap = await getDocs(
      query(
        collection(db, 'posts'),
        where('authorUid', '==', authorUid),
        where('visibility', '==', 'public'),
        limit(cap),
      ),
    );
    publicSnap.docs.forEach((d) => {
      if (d.data().moderationStatus === 'removed') return;
      collected.push(mapDocToSocialPost(d));
    });
  } catch {
    // Non-fatal if author has restricted visibility or query fails
  }

  if (params.includeFriendsOnly) {
    try {
      const friendsSnap = await getDocs(
        query(
          collection(db, 'posts'),
          where('authorUid', '==', authorUid),
          where('visibility', '==', 'friends'),
          limit(cap),
        ),
      );
      friendsSnap.docs.forEach((d) => {
        if (d.data().moderationStatus === 'removed') return;
        collected.push(mapDocToSocialPost(d));
      });
    } catch {
      // Non-fatal if friendship check differs
    }
  }

  const byId = new Map<string, SocialPost>();
  for (const post of collected) {
    byId.set(post.id, post);
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

