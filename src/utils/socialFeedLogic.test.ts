import test from 'node:test';
import assert from 'node:assert/strict';
import type { ImageStatus, SocialPost } from '../types';
import {
  appendThumbnailTagToCaption,
  buildMentionPostChatMessage,
  buildMentionStoryChatMessage,
  buildPostShareChatMessage,
  buildReelShareChatMessage,
  buildRepostCaption,
  buildRepostStoragePath,
  buildStoryReplyChatMessage,
  buildTextPostMedia,
  computeNextStoryCursor,
  detectVideoCodecFromBytes,
  extractThumbnailFromCaption,
  filterAndGroupActiveStatuses,
  filterAndSortPosts,
  filterReelPosts,
  formatRelativeTime,
  getCloudinaryVideoPosterUrl,
  getPlayableVideoUrl,
  getTextPostBackgroundId,
  isLikelyBlackVideoFrame,
  isSafeRepostStoragePath,
  isStatusExpired,
  isTextOnlyPost,
  isUserMentionedInText,
  isVideoPostMedia,
  MAX_POST_VIDEO_BYTES,
  parseSavedPostIds,
  parseSharedPostLinkFromText,
  resolveActiveMentionedStory,
  resolveStorySwipeAction,
  selectActiveViewportPostId,
  SOCIAL_LIMITS,
  STORY_AUTO_ADVANCE_MS,
  STORY_QUICK_REACTIONS,
  toggleSavedPostId,
  validateCommentText,
  validatePostCaption,
  validateStatusCaption,
} from './socialFeedLogic';

test('post, status, and comment validators enforce blueprint lengths and required inputs', () => {
  assert.equal(validatePostCaption('', false).valid, false);
  assert.equal(validatePostCaption('Just text without photo', false).valid, false);
  assert.equal(validatePostCaption('', true).valid, true);
  assert.equal(validatePostCaption('Sunset hike!', true).valid, true);
  assert.equal(
    validatePostCaption('A'.repeat(SOCIAL_LIMITS.POST_CAPTION_MAX + 1), true).valid,
    false,
  );

  assert.equal(validateStatusCaption('Coffee break').valid, true);
  assert.equal(
    validateStatusCaption('S'.repeat(SOCIAL_LIMITS.STATUS_CAPTION_MAX + 1)).valid,
    false,
  );

  assert.equal(validateCommentText('   ').valid, false);
  assert.equal(validateCommentText('Love this view!').valid, true);
  assert.equal(
    validateCommentText('C'.repeat(SOCIAL_LIMITS.COMMENT_TEXT_MAX + 1)).valid,
    false,
  );
});

test('filterAndSortPosts respects blocked users, friend visibility, and reverse chronological order', () => {
  const posts: SocialPost[] = [
    {
      id: 'p1',
      authorUid: 'friend_1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      regionLabel: 'Nepal',
      imageUrl: 'https://example.com/1.jpg',
      caption: 'Friend post',
      visibility: 'friends',
      likesCount: 2,
      commentsCount: 1,
      createdAtMs: 1000,
    },
    {
      id: 'p2',
      authorUid: 'stranger_1',
      authorName: 'Stranger',
      authorInitials: 'ST',
      avatarColor: '#22C7B8',
      regionLabel: 'Japan',
      imageUrl: 'https://example.com/2.jpg',
      caption: 'Friends-only stranger',
      visibility: 'friends',
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: 2000,
    },
    {
      id: 'p3',
      authorUid: 'blocked_1',
      authorName: 'Blocked',
      authorInitials: 'BL',
      avatarColor: '#FF6B70',
      regionLabel: 'Spain',
      imageUrl: 'https://example.com/3.jpg',
      caption: 'Public blocked post',
      visibility: 'public',
      likesCount: 5,
      commentsCount: 0,
      createdAtMs: 3000,
    },
    {
      id: 'p4',
      authorUid: 'public_1',
      authorName: 'Kenji',
      authorInitials: 'KE',
      avatarColor: '#2BAE7B',
      regionLabel: 'Japan',
      imageUrl: 'https://example.com/4.jpg',
      caption: 'Public post',
      visibility: 'public',
      likesCount: 1,
      commentsCount: 0,
      createdAtMs: 2500,
    },
  ];

  const visible = filterAndSortPosts(posts, {
    selfUid: 'me',
    friendUids: ['friend_1'],
    blockedIds: ['blocked_1'],
  });

  assert.deepEqual(
    visible.map((p) => p.id),
    ['p4', 'p1'],
  );
});

test('filterAndGroupActiveStatuses hides expired statuses, enforces visibility, and puts self first', () => {
  const now = 10_000_000;
  const statuses: ImageStatus[] = [
    {
      id: 's_expired',
      authorUid: 'friend_1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      imageUrl: 'https://example.com/exp.jpg',
      caption: 'Old',
      visibility: 'friends',
      viewsCount: 1,
      createdAtMs: now - 90_000_000,
      expiresAtMs: now - 1000,
    },
    {
      id: 's_friend',
      authorUid: 'friend_1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      imageUrl: 'https://example.com/f.jpg',
      caption: 'Fresh tea',
      visibility: 'friends',
      viewsCount: 2,
      createdAtMs: now - 60_000,
      expiresAtMs: now + 3_600_000,
    },
    {
      id: 's_me',
      authorUid: 'me',
      authorName: 'Alex',
      authorInitials: 'AL',
      avatarColor: '#22C7B8',
      imageUrl: 'https://example.com/me.jpg',
      caption: 'My status',
      visibility: 'friends',
      viewsCount: 0,
      createdAtMs: now - 120_000,
      expiresAtMs: now + 3_600_000,
    },
  ];

  assert.equal(isStatusExpired(now - 1, now), true);
  assert.equal(isStatusExpired(now + 10_000, now), false);

  const grouped = filterAndGroupActiveStatuses(statuses, {
    selfUid: 'me',
    friendUids: ['friend_1'],
    blockedIds: [],
    nowMs: now,
  });

  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].authorUid, 'me');
  assert.equal(grouped[1].authorUid, 'friend_1');
  assert.equal(grouped[1].statuses.length, 1);
  assert.equal(grouped[1].hasUnviewed, true);
});

test('formatRelativeTime and buildPostShareChatMessage produce clean labels', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTime(now - 10_000, now), 'Just now');
  assert.equal(formatRelativeTime(now - 120_000, now), '2 min ago');
  assert.equal(formatRelativeTime(now - 7_200_000, now), '2h ago');
  assert.match(
    buildPostShareChatMessage({ authorName: 'Maya', caption: 'Mountain sunrise!' }),
    /Maya.*Mountain sunrise/,
  );
});

test('isVideoPostMedia detects uploaded videos cleanly without flagging photos', () => {
  assert.equal(MAX_POST_VIDEO_BYTES, 50 * 1024 * 1024);
  assert.equal(isVideoPostMedia('https://res.cloudinary.com/demo/video/upload/v1/chat_videos/a.mp4'), true);
  assert.equal(isVideoPostMedia('https://example.com/clip.webm?token=1', null), true);
  assert.equal(isVideoPostMedia('data:video/mp4;base64,AAAA', null), true);
  assert.equal(isVideoPostMedia('blob:https://app.local/123', 'local/chat_videos/guest'), true);
  assert.equal(isVideoPostMedia('https://res.cloudinary.com/demo/image/upload/v1/posts/a.webp', 'posts/u1/a.webp'), false);
  assert.equal(isVideoPostMedia('data:image/jpeg;base64,AAAA', null), false);
  assert.equal(isVideoPostMedia('', ''), false);
});

test('saved post helpers and story reply formatters behave cleanly', () => {
  assert.equal(STORY_AUTO_ADVANCE_MS, 6000);
  assert.ok(STORY_QUICK_REACTIONS.includes('❤️'));
  assert.deepEqual(parseSavedPostIds('["p1","p2","p1","",123]'), ['p1', 'p2']);
  assert.deepEqual(parseSavedPostIds('{bad-json'), []);
  assert.deepEqual(toggleSavedPostId(['p1'], 'p2'), ['p2', 'p1']);
  assert.deepEqual(toggleSavedPostId(['p2', 'p1'], 'p2'), ['p1']);
  assert.equal(
    buildStoryReplyChatMessage({ text: '🔥', isReaction: true }),
    'Reacted 🔥 to your story',
  );
  assert.equal(
    buildStoryReplyChatMessage({ text: 'Amazing sunset!' }),
    'Replied to your story: "Amazing sunset!"',
  );
});

test('filterReelPosts selects only video posts sorted newest first and formats Reel shares', () => {
  const samplePosts: SocialPost[] = [
    {
      id: 'photo-1',
      authorUid: 'u1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      regionLabel: 'Nepal',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/posts/a.webp',
      storagePath: 'posts/u1/a.webp',
      caption: 'Photo',
      visibility: 'public',
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: 5000,
    },
    {
      id: 'reel-old',
      authorUid: 'u1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      regionLabel: 'Nepal',
      imageUrl: 'https://res.cloudinary.com/demo/video/upload/v1/chat_videos/old.mp4',
      storagePath: 'chat_videos/old.mp4',
      caption: 'Old clip',
      visibility: 'public',
      likesCount: 1,
      commentsCount: 0,
      createdAtMs: 1000,
    },
    {
      id: 'reel-new',
      authorUid: 'u2',
      authorName: 'Aarav',
      authorInitials: 'AA',
      avatarColor: '#22C7B8',
      regionLabel: 'Nepal',
      imageUrl: 'blob:https://app.local/reel-new',
      storagePath: 'local/chat_videos/guest',
      caption: 'Dance reel!',
      visibility: 'public',
      likesCount: 4,
      commentsCount: 2,
      createdAtMs: 4000,
    },
  ];

  const reels = filterReelPosts(samplePosts);
  assert.deepEqual(
    reels.map((r) => r.id),
    ['reel-new', 'reel-old'],
  );
  assert.equal(
    buildReelShareChatMessage({ authorName: 'Aarav', caption: 'Dance reel!' }),
    'Shared a Reel from Aarav: "Dance reel!"',
  );
  assert.equal(
    buildReelShareChatMessage({ authorName: 'Aarav', caption: '   ' }),
    'Shared a Reel from Aarav on MastiLoop',
  );
});

test('video thumbnail caption helpers and shared link parser stay within Firestore limits', () => {
  const thumbUrl = 'https://res.cloudinary.com/demo/image/upload/v1/posts/thumb_1.jpg';
  const encoded = appendThumbnailTagToCaption('Evening walk ♪ Sunset Vibes', thumbUrl);
  assert.ok(encoded.length <= SOCIAL_LIMITS.POST_CAPTION_MAX);
  const extracted = extractThumbnailFromCaption(encoded);
  assert.equal(extracted.thumbnailUrl, thumbUrl);
  assert.equal(extracted.cleanCaption, 'Evening walk ♪ Sunset Vibes');

  // Clamps very long captions while keeping thumbnail tag intact and total <= POST_CAPTION_MAX
  const clamped = appendThumbnailTagToCaption('A'.repeat(600), thumbUrl);
  assert.ok(clamped.length <= SOCIAL_LIMITS.POST_CAPTION_MAX);
  assert.equal(extractThumbnailFromCaption(clamped).thumbnailUrl, thumbUrl);

  // Share message strips [[thumb:...]] and trailing music tag, appends clickable URL
  const shareUrl = 'https://mastiloop.app/?reel=post_123';
  const shareMsg = buildReelShareChatMessage(
    { authorName: 'Maya', caption: encoded },
    shareUrl,
  );
  assert.equal(shareMsg, `Shared a Reel from Maya: "Evening walk"\n${shareUrl}`);

  const parsed = parseSharedPostLinkFromText(shareMsg);
  assert.ok(parsed);
  assert.equal(parsed?.isReel, true);
  assert.equal(parsed?.postId, 'post_123');
  assert.equal(parsed?.url, shareUrl);
  assert.equal(parsed?.displayText, 'Shared a Reel from Maya: "Evening walk"');
  assert.equal(parseSharedPostLinkFromText('Just saying hi!'), null);
});

test('getPlayableVideoUrl, getCloudinaryVideoPosterUrl, and isLikelyBlackVideoFrame prevent black previews', () => {
  const movUrl =
    'https://res.cloudinary.com/demo/video/upload/v1730000000/mastiloop/chat_videos/u1/clip_1.mov';
  const playable = getPlayableVideoUrl(movUrl);
  assert.equal(
    playable,
    'https://res.cloudinary.com/demo/video/upload/f_mp4,vc_h264,q_auto/v1730000000/mastiloop/chat_videos/u1/clip_1.mp4',
  );
  // Idempotent on already transformed URLs
  assert.equal(getPlayableVideoUrl(playable), playable);
  // Leaves local blob and non-Cloudinary URLs untouched
  assert.equal(getPlayableVideoUrl('blob:https://app.local/abc'), 'blob:https://app.local/abc');
  assert.equal(getPlayableVideoUrl('https://cdn.example.com/a.mp4'), 'https://cdn.example.com/a.mp4');

  // Smart poster skips existing transforms and outputs JPG
  assert.equal(
    getCloudinaryVideoPosterUrl(playable),
    'https://res.cloudinary.com/demo/video/upload/so_auto,f_jpg,q_auto,w_720/v1730000000/mastiloop/chat_videos/u1/clip_1.jpg',
  );
  assert.equal(getCloudinaryVideoPosterUrl('blob:https://app.local/abc'), null);

  // Black frame detector flags pure-black or transparent buffers, passes real frames
  assert.equal(isLikelyBlackVideoFrame(new Uint8ClampedArray([0, 0, 0, 255, 2, 2, 2, 255])), true);
  assert.equal(isLikelyBlackVideoFrame(new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0])), true);
  assert.equal(isLikelyBlackVideoFrame(new Uint8ClampedArray([120, 80, 40, 255, 140, 90, 50, 255])), false);
});

test('detectVideoCodecFromBytes accurately detects HEVC, H.264, AV1, and WebM headers', () => {
  const enc = (str: string) => Uint8Array.from(str.split('').map((ch) => ch.charCodeAt(0)));
  assert.deepEqual(detectVideoCodecFromBytes(enc('\x00\x00\x00\x18ftypisom\x00\x00\x00\x00hvc1')), {
    containerMime: 'video/mp4',
    codecLabel: 'HEVC (H.265)',
    isHevc: true,
  });
  assert.deepEqual(detectVideoCodecFromBytes(enc('\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00avc1')), {
    containerMime: 'video/mp4',
    codecLabel: 'H.264 (MP4)',
    isHevc: false,
  });
  assert.deepEqual(detectVideoCodecFromBytes(enc('\x00\x00\x00\x18ftypisom\x00\x00\x00\x00av01')), {
    containerMime: 'video/mp4',
    codecLabel: 'AV1 (MP4)',
    isHevc: false,
  });
  const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0, ...enc('V_VP9')]);
  assert.deepEqual(detectVideoCodecFromBytes(webmBytes), {
    containerMime: 'video/webm',
    codecLabel: 'VP9 (WebM)',
    isHevc: false,
  });
});

test('selectActiveViewportPostId tracks centered videos, photos, and tall mobile clips cleanly', () => {
  const vh = 800;
  // Video A centered on screen
  assert.equal(
    selectActiveViewportPostId(
      [
        { id: 'vid-a', top: 100, bottom: 700 },
        { id: 'photo-b', top: 720, bottom: 1300 },
      ],
      vh,
    ),
    'vid-a',
  );
  // Swiped down so photo B is now centered and video A is mostly off-screen
  assert.equal(
    selectActiveViewportPostId(
      [
        { id: 'vid-a', top: -480, bottom: 120 },
        { id: 'photo-b', top: 140, bottom: 740 },
      ],
      vh,
    ),
    'photo-b',
  );
  // Swiped further so tall video C fills >45% of mobile viewport even though element ratio < 45%
  assert.equal(
    selectActiveViewportPostId(
      [
        { id: 'photo-b', top: -700, bottom: 80 },
        { id: 'vid-c', top: 100, bottom: 2000 },
      ],
      vh,
    ),
    'vid-c',
  );
  // Nothing sufficiently visible returns null
  assert.equal(
    selectActiveViewportPostId(
      [
        { id: 'vid-a', top: -700, bottom: 100 },
        { id: 'vid-b', top: 710, bottom: 1400 },
      ],
      vh,
    ),
    null,
  );
});

test('mention chat builders, story link parser, and safe repost helpers behave cleanly', () => {
  const storyUrl = 'https://mastiloop.app/?story=author_123';
  const storyMsg = buildMentionStoryChatMessage('Maya', 'Coffee time @sagar_g [[mus:1|Song]]', storyUrl);
  assert.match(storyMsg, /Maya mentioned you in their story/);
  assert.ok(!storyMsg.includes('[[mus:'));
  const parsedStory = parseSharedPostLinkFromText(storyMsg);
  assert.ok(parsedStory);
  assert.equal(parsedStory?.isStory, true);
  assert.equal(parsedStory?.postId, 'author_123');
  assert.equal(parsedStory?.isReel, false);

  const postUrl = 'https://mastiloop.app/?post=post_99';
  const postMsg = buildMentionPostChatMessage('Aarav', 'Trip with @sagar_g', postUrl, false);
  assert.match(postMsg, /Aarav mentioned you in a post/);
  assert.equal(parseSharedPostLinkFromText(postMsg)?.postId, 'post_99');

  const photoRepostPath = buildRepostStoragePath('post_99', false);
  const videoRepostPath = buildRepostStoragePath('vid_42', true);
  assert.equal(isSafeRepostStoragePath(photoRepostPath), true);
  assert.equal(isSafeRepostStoragePath(videoRepostPath), true);
  assert.equal(isSafeRepostStoragePath('cloudinary:mastiloop/posts/u1/a'), false);
  assert.equal(isVideoPostMedia('https://example.com/stream', videoRepostPath), true);
  assert.equal(isVideoPostMedia('https://example.com/photo.jpg', photoRepostPath), false);

  assert.equal(
    buildRepostCaption({ authorUsername: 'maya_np', authorName: 'Maya' }, 'Great view @sagar_g', 160),
    'Reposted from @maya_np — Great view @sagar_g',
  );
  assert.equal(
    buildRepostCaption({ authorUsername: 'aarav', authorName: 'Aarav' }, 'Reposted from @maya_np — Great view', 160),
    'Reposted from @aarav — Great view',
  );

  assert.equal(isUserMentionedInText('Hey @sagar_g nice photo!', 'sagar_g'), true);
  assert.equal(isUserMentionedInText('Hey @sagar_g_2 nice photo!', 'sagar_g'), false);
  assert.equal(isUserMentionedInText('email sagar_g@example.com', 'sagar_g'), false);
  assert.equal(isUserMentionedInText('Hey @Sagar_G!', '@sagar_g'), true);

  const now = 1_700_000_000_000;
  const makeStatus = (id: string, authorUid: string, imageUrl: string, expiresAtMs: number, createdAtMs: number): ImageStatus => ({
    id,
    authorUid,
    authorName: 'Maya',
    authorInitials: 'M',
    avatarColor: '#6C4CF1',
    imageUrl,
    caption: '',
    visibility: 'friends',
    viewsCount: 0,
    createdAtMs,
    expiresAtMs,
  });
  const statuses: ImageStatus[] = [
    makeStatus('s1', 'author_123', 'https://cdn.example/story-old.jpg', now - 1000, now - 90_000_000),
    makeStatus('s2', 'author_123', 'https://cdn.example/story-live.jpg', now + 3_600_000, now - 1000),
  ];
  assert.equal(resolveActiveMentionedStory(statuses, 'author_123', 'https://cdn.example/story-live.jpg', now)?.id, 's2');
  assert.equal(resolveActiveMentionedStory(statuses, 'author_123', 'https://cdn.example/story-old.jpg', now), undefined);
  assert.equal(resolveActiveMentionedStory(statuses, 'author_123', 'https://cdn.example/story-deleted.jpg', now), undefined);
  assert.equal(resolveActiveMentionedStory(statuses, 'author_123', undefined, now)?.id, 's2');
  assert.equal(resolveActiveMentionedStory(statuses, 'other_user', undefined, now), undefined);
});

test('text-only status post helpers and multi-friend story navigation behave cleanly', () => {
  const plain = buildTextPostMedia('plain');
  assert.deepEqual(plain, { imageUrl: 'text://plain', storagePath: 'text_post/plain' });
  assert.equal(isTextOnlyPost(plain), true);
  assert.equal(getTextPostBackgroundId(plain), 'plain');

  const sunset = buildTextPostMedia('sunset');
  assert.equal(isTextOnlyPost(sunset), true);
  assert.equal(getTextPostBackgroundId(sunset), 'sunset');

  const fallback = buildTextPostMedia('unknown-theme');
  assert.equal(getTextPostBackgroundId(fallback), 'plain');
  assert.equal(
    isTextOnlyPost({ imageUrl: 'https://example.com/photo.jpg', storagePath: 'posts/u1/p1' }),
    false,
  );

  // Story cursor across 3 friends: [2 slides, 1 slide, 3 slides]
  const lens = [2, 1, 3];
  assert.deepEqual(computeNextStoryCursor(lens, 0, 0, 'next'), { groupIndex: 0, slideIndex: 1 });
  assert.deepEqual(computeNextStoryCursor(lens, 0, 1, 'next'), { groupIndex: 1, slideIndex: 0 });
  assert.deepEqual(computeNextStoryCursor(lens, 1, 0, 'next'), { groupIndex: 2, slideIndex: 0 });
  assert.equal(computeNextStoryCursor(lens, 2, 2, 'next'), null);
  assert.deepEqual(computeNextStoryCursor(lens, 2, 0, 'prev'), { groupIndex: 1, slideIndex: 0 });
  assert.deepEqual(computeNextStoryCursor(lens, 1, 0, 'prev'), { groupIndex: 0, slideIndex: 1 });
  assert.deepEqual(computeNextStoryCursor(lens, 0, 0, 'prev'), { groupIndex: 0, slideIndex: 0 });

  // Horizontal swipe gestures
  assert.equal(resolveStorySwipeAction(-90, 10, 220), 'next_group');
  assert.equal(resolveStorySwipeAction(85, -8, 250), 'prev_group');
  assert.equal(resolveStorySwipeAction(-45, 5, 100), 'next_group');
  assert.equal(resolveStorySwipeAction(-12, 4, 150), null);
  assert.equal(resolveStorySwipeAction(-50, 70, 200), null);
});


