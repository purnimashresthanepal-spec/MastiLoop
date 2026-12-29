import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildCloudinaryPublicId,
  detectAudioMimeFromBytes,
  detectImageMimeFromBytes,
  detectVideoMimeFromBytes,
  extractCloudinaryPublicId,
  getCloudinaryConfig,
  handleUploadRequest,
  isOwnedCloudinaryPublicId,
  MAX_DIRECT_VIDEO_BYTES,
  MAX_UPLOAD_BYTES,
  parseAudioDataInput,
  parseImageDataInput,
  sanitizeDocId,
  signCloudinaryParams,
  verifyFirebaseIdToken,
} from '../server/mediaUploadCore.mjs';

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

const TEST_ENV = {
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: '1234567890',
  CLOUDINARY_API_SECRET: 'test-secret-value',
};

function makeAuthFetch(user: Record<string, unknown> | null, ok = true): typeof fetch {
  return (async () =>
    new Response(
      JSON.stringify(user ? { users: [user] } : { error: { message: 'INVALID_ID_TOKEN' } }),
      {
        status: ok ? 200 : 400,
        headers: { 'Content-Type': 'application/json' },
      },
    )) as typeof fetch;
}

test('getCloudinaryConfig reports configured only when all 3 server env vars exist', () => {
  assert.equal(getCloudinaryConfig({}).configured, false);
  assert.equal(
    getCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: 'a', CLOUDINARY_API_KEY: 'b' }).configured,
    false,
  );
  assert.equal(getCloudinaryConfig(TEST_ENV).configured, true);
});

test('sanitizeDocId, buildCloudinaryPublicId, extractCloudinaryPublicId, and ownership checks', () => {
  assert.equal(sanitizeDocId('../bad/id!! 123'), 'badid123');
  assert.equal(
    buildCloudinaryPublicId('posts', 'user_123', 'post-abc'),
    'mastiloop/posts/user_123/post-abc',
  );
  assert.throws(() => buildCloudinaryPublicId('other', 'user_123', 'post-abc'));
  assert.throws(() => buildCloudinaryPublicId('posts', '../evil', 'post-abc'));

  assert.equal(
    extractCloudinaryPublicId('cloudinary:mastiloop/posts/user_123/post-abc'),
    'mastiloop/posts/user_123/post-abc',
  );
  assert.equal(
    extractCloudinaryPublicId(
      'https://res.cloudinary.com/demo-cloud/image/upload/v1734567890/mastiloop/avatars/user_123/avatar-1.jpg',
    ),
    'mastiloop/avatars/user_123/avatar-1',
  );
  assert.equal(
    extractCloudinaryPublicId(
      'https://evil.example.com/demo-cloud/image/upload/v1/mastiloop/posts/user_123/post-abc.jpg',
    ),
    null,
  );
  assert.equal(
    extractCloudinaryPublicId('cloudinary:mastiloop/posts/user_123/../other'),
    null,
  );

  assert.equal(isOwnedCloudinaryPublicId('mastiloop/posts/user_123/p1', 'user_123'), true);
  assert.equal(isOwnedCloudinaryPublicId('mastiloop/posts/user_123/p1', 'user_999'), false);
});

test('detectImageMimeFromBytes and parseImageDataInput enforce real image magic headers and size caps', () => {
  assert.equal(detectImageMimeFromBytes(VALID_JPEG), 'image/jpeg');
  assert.equal(detectImageMimeFromBytes(VALID_PNG), 'image/png');
  assert.equal(detectImageMimeFromBytes(VALID_WEBP), 'image/webp');
  assert.equal(detectImageMimeFromBytes(Buffer.from('<script>alert(1)</script>')), null);

  const validDataUrl = `data:image/jpeg;base64,${VALID_JPEG.toString('base64')}`;
  const parsed = parseImageDataInput(validDataUrl);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.mimeType, 'image/jpeg');
  }

  // Spoofed PNG payload declared as JPEG must fail
  const spoofed = `data:image/jpeg;base64,${VALID_PNG.toString('base64')}`;
  assert.equal(parseImageDataInput(spoofed).ok, false);

  // Script disguised as JPEG must fail
  const fakeImg = `data:image/jpeg;base64,${Buffer.from('not an image at all').toString('base64')}`;
  assert.equal(parseImageDataInput(fakeImg).ok, false);

  // Oversized payload must return 413
  const oversized = Buffer.concat([VALID_JPEG, Buffer.alloc(MAX_UPLOAD_BYTES + 128)]);
  const oversizedRes = parseImageDataInput(`data:image/jpeg;base64,${oversized.toString('base64')}`);
  assert.equal(oversizedRes.ok, false);
  if (!oversizedRes.ok) {
    assert.equal(oversizedRes.status, 413);
  }
});

test('signCloudinaryParams matches deterministic SHA-1 Cloudinary signing spec', () => {
  const signature = signCloudinaryParams(
    {
      timestamp: 1700000000,
      public_id: 'mastiloop/posts/u1/p1',
      overwrite: 'true',
      api_key: 'ignored',
      file: 'ignored',
      empty: '',
    },
    'mysecret',
  );
  const expected = crypto
    .createHash('sha1')
    .update('overwrite=true&public_id=mastiloop/posts/u1/p1&timestamp=1700000000mysecret')
    .digest('hex');
  assert.equal(signature, expected);
});

test('verifyFirebaseIdToken enforces bearer format and emailVerified === true', async () => {
  const missing = await verifyFirebaseIdToken('', 'fake-key', makeAuthFetch(null));
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 401);

  const unverified = await verifyFirebaseIdToken(
    'Bearer tok',
    'fake-key',
    makeAuthFetch({ localId: 'u1', email: 'a@b.com', emailVerified: false }),
  );
  assert.equal(unverified.ok, false);
  assert.equal(unverified.status, 403);

  const valid = await verifyFirebaseIdToken(
    'Bearer tok',
    'fake-key',
    makeAuthFetch({ localId: 'user_abc', email: 'a@b.com', emailVerified: true }),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.uid, 'user_abc');
  }
});

test('handleUploadRequest rejects unauthenticated, returns 503 when unconfigured, signs upload, and blocks cross-user delete', async () => {
  // 1. Wrong method -> 405
  const methodRes = await handleUploadRequest({ method: 'GET', firebaseApiKey: 'key' });
  assert.equal(methodRes.status, 405);

  // 2. Unauthenticated -> 401
  const unauthRes = await handleUploadRequest({
    method: 'POST',
    firebaseApiKey: 'key',
    env: TEST_ENV,
    body: {},
  });
  assert.equal(unauthRes.status, 401);

  // 3. Missing Cloudinary env vars -> 503 with clear setup hint
  const unconfiguredRes = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: {},
    fetchImpl: makeAuthFetch({ localId: 'owner_1', email: 'a@b.com', emailVerified: true }),
  });
  assert.equal(unconfiguredRes.status, 503);
  assert.match(String(unconfiguredRes.json?.error || ''), /CLOUDINARY_CLOUD_NAME/);

  // 4. Signed upload binds owner strictly to token UID, ignoring spoofed body.uid
  const capturedCalls: Array<{ url: string; body: string }> = [];
  const uploadFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const bodyText = String(init?.body || '');
    capturedCalls.push({ url, body: bodyText });
    if (url.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'owner_1', email: 'a@b.com', emailVerified: true }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        secure_url:
          'https://res.cloudinary.com/demo-cloud/image/upload/v1700000000/mastiloop/posts/owner_1/post_99.jpg',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const uploadRes = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    nowMs: 1700000000000,
    body: {
      folder: 'posts',
      uid: 'spoofed_uid',
      docId: 'post_99',
      imageDataUrl: `data:image/jpeg;base64,${VALID_JPEG.toString('base64')}`,
    },
    fetchImpl: uploadFetch,
  });
  assert.equal(uploadRes.status, 200);
  assert.equal(uploadRes.json?.storagePath, 'cloudinary:mastiloop/posts/owner_1/post_99');
  assert.match(String(uploadRes.json?.downloadUrl || ''), /^https:\/\/res\.cloudinary\.com\//);
  const cloudinaryBody = new URLSearchParams(capturedCalls[1].body);
  assert.equal(cloudinaryBody.get('public_id'), 'mastiloop/posts/owner_1/post_99');
  assert.equal(
    cloudinaryBody.get('signature'),
    signCloudinaryParams(
      { overwrite: 'true', public_id: 'mastiloop/posts/owner_1/post_99', timestamp: 1700000000 },
      TEST_ENV.CLOUDINARY_API_SECRET,
    ),
  );

  // 5. Cross-user delete -> 403
  const deleteOtherRes = await handleUploadRequest({
    method: 'DELETE',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    body: { storagePath: 'cloudinary:mastiloop/posts/someone_else/post_1' },
    fetchImpl: makeAuthFetch({ localId: 'owner_1', email: 'a@b.com', emailVerified: true }),
  });
  assert.equal(deleteOtherRes.status, 403);
});

test('audio magic-byte validation and signed voice upload route to Cloudinary /video/upload', async () => {
  const validWebm = Buffer.concat([
    Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]),
    Buffer.from('webm-audio-data'),
  ]);
  const validOgg = Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00opus');
  const validMp4 = Buffer.from('\x00\x00\x00\x18ftypM4A \x00\x00\x00\x00');

  assert.equal(detectAudioMimeFromBytes(validWebm), 'audio/webm');
  assert.equal(detectAudioMimeFromBytes(validOgg), 'audio/ogg');
  assert.equal(detectAudioMimeFromBytes(validMp4), 'audio/mp4');
  assert.equal(detectAudioMimeFromBytes(Buffer.from('not-audio-payload')), null);

  const parsedVoice = parseAudioDataInput(
    `data:audio/webm;codecs=opus;base64,${validWebm.toString('base64')}`,
  );
  assert.equal(parsedVoice.ok, true);
  if (parsedVoice.ok) {
    assert.equal(parsedVoice.mimeType, 'audio/webm');
  }

  assert.equal(
    extractCloudinaryPublicId(
      'https://res.cloudinary.com/demo-cloud/video/upload/v1700000000/mastiloop/voices/owner_1/voice_1.webm',
    ),
    'mastiloop/voices/owner_1/voice_1',
  );

  const urls: string[] = [];
  const voiceFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    if (url.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'owner_1', email: 'a@b.com', emailVerified: true }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        secure_url:
          'https://res.cloudinary.com/demo-cloud/video/upload/v1700000000/mastiloop/voices/owner_1/voice_1.webm',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const res = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    body: {
      folder: 'voices',
      docId: 'voice_1',
      audioDataUrl: `data:audio/webm;codecs=opus;base64,${validWebm.toString('base64')}`,
    },
    fetchImpl: voiceFetch,
  });
  assert.equal(res.status, 200);
  assert.equal(res.json?.storagePath, 'cloudinary:mastiloop/voices/owner_1/voice_1');
  assert.match(urls[1], /\/video\/upload$/);
});

test('sign-video-upload returns signed direct Cloudinary ticket bound to verified UID without leaking secret', async () => {
  const validTicketRes = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    nowMs: 1700000000000,
    body: {
      action: 'sign-video-upload',
      folder: 'chat_videos',
      uid: 'spoofed_uid',
      docId: 'vid_42',
    },
    fetchImpl: makeAuthFetch({ localId: 'owner_1', email: 'a@b.com', emailVerified: true }),
  });

  assert.equal(validTicketRes.status, 200);
  assert.equal(validTicketRes.json?.ok, true);
  assert.equal(validTicketRes.json?.maxBytes, MAX_DIRECT_VIDEO_BYTES);
  assert.equal(MAX_DIRECT_VIDEO_BYTES, 50 * 1024 * 1024);
  assert.equal(
    validTicketRes.json?.uploadUrl,
    'https://api.cloudinary.com/v1_1/demo-cloud/video/upload',
  );
  assert.equal(validTicketRes.json?.publicId, 'mastiloop/chat_videos/owner_1/vid_42');
  assert.equal(
    validTicketRes.json?.storagePath,
    'cloudinary:mastiloop/chat_videos/owner_1/vid_42',
  );
  assert.equal(
    validTicketRes.json?.signature,
    signCloudinaryParams(
      {
        overwrite: 'true',
        public_id: 'mastiloop/chat_videos/owner_1/vid_42',
        timestamp: 1700000000,
      },
      TEST_ENV.CLOUDINARY_API_SECRET,
    ),
  );
  assert.equal(
    JSON.stringify(validTicketRes.json).includes(TEST_ENV.CLOUDINARY_API_SECRET),
    false,
  );

  // Non-chat_videos folder must be rejected
  const wrongFolderRes = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    body: {
      action: 'sign-video-upload',
      folder: 'posts',
      docId: 'vid_42',
    },
    fetchImpl: makeAuthFetch({ localId: 'owner_1', email: 'a@b.com', emailVerified: true }),
  });
  assert.equal(wrongFolderRes.status, 400);
});

test('detectImageMimeFromBytes and detectVideoMimeFromBytes support all safe image and video formats while rejecting SVG', () => {
  const gifBytes = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00');
  const bmpBytes = Buffer.from([0x42, 0x4d, 0x36, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]);
  const tiffBytes = Buffer.from([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0, 0, 0, 0, 0]);
  const icoBytes = Buffer.from([0x00, 0x00, 0x01, 0x00, 1, 0, 16, 16, 0, 0, 0, 0]);
  const avifBytes = Buffer.from('\x00\x00\x00\x18ftypavif\x00\x00\x00\x00');
  const heicBytes = Buffer.from('\x00\x00\x00\x18ftypheic\x00\x00\x00\x00');

  assert.equal(detectImageMimeFromBytes(gifBytes), 'image/gif');
  assert.equal(detectImageMimeFromBytes(bmpBytes), 'image/bmp');
  assert.equal(detectImageMimeFromBytes(tiffBytes), 'image/tiff');
  assert.equal(detectImageMimeFromBytes(icoBytes), 'image/x-icon');
  assert.equal(detectImageMimeFromBytes(avifBytes), 'image/avif');
  assert.equal(detectImageMimeFromBytes(heicBytes), 'image/heic');

  assert.equal(
    parseImageDataInput(`data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`)
      .ok,
    false,
  );
  assert.equal(
    parseImageDataInput(`data:image/jpg;base64,${VALID_JPEG.toString('base64')}`).ok,
    true,
  );
  assert.equal(
    parseImageDataInput(`data:image/gif;base64,${gifBytes.toString('base64')}`).ok,
    true,
  );

  const aviBytes = Buffer.from('RIFF\x24\x00\x00\x00AVI LIST');
  const flvBytes = Buffer.from('FLV\x01\x05\x00\x00\x00\x09\x00\x00\x00');
  const wmvBytes = Buffer.from([0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0, 0, 0, 0]);
  const ebmlBytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0, 0, 0, 0]);
  const mpegBytes = Buffer.from([0x00, 0x00, 0x01, 0xba, 0x44, 0, 0, 0, 0, 0, 0, 0]);

  assert.equal(detectVideoMimeFromBytes(aviBytes), 'video/x-msvideo');
  assert.equal(detectVideoMimeFromBytes(flvBytes), 'video/x-flv');
  assert.equal(detectVideoMimeFromBytes(wmvBytes), 'video/x-ms-wmv');
  assert.equal(detectVideoMimeFromBytes(ebmlBytes), 'video/webm');
  assert.equal(detectVideoMimeFromBytes(mpegBytes), 'video/mpeg');
  assert.equal(detectVideoMimeFromBytes(Buffer.from('<script>alert(1)</script>')), null);
});

test('sign-image-upload returns signed raster-allowlisted Cloudinary ticket bound to verified UID', async () => {
  const res = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    nowMs: 1700000000000,
    body: {
      action: 'sign-image-upload',
      folder: 'posts',
      uid: 'spoofed_uid',
      docId: 'img_heic_1',
    },
    fetchImpl: makeAuthFetch({ localId: 'owner_1', email: 'a@b.com', emailVerified: true }),
  });

  assert.equal(res.status, 200);
  assert.equal(res.json?.ok, true);
  assert.equal(res.json?.publicId, 'mastiloop/posts/owner_1/img_heic_1');
  assert.equal(res.json?.storagePath, 'cloudinary:mastiloop/posts/owner_1/img_heic_1');
  assert.equal(typeof res.json?.allowedFormats, 'string');
  assert.equal(String(res.json?.allowedFormats).includes('svg'), false);
  assert.equal(String(res.json?.allowedFormats).includes('heic'), true);
  assert.equal(String(res.json?.allowedFormats).includes('avif'), true);
  assert.equal(String(res.json?.allowedFormats).includes('bmp'), true);
  assert.equal(String(res.json?.allowedFormats).includes('tiff'), true);
  assert.equal(
    res.json?.signature,
    signCloudinaryParams(
      {
        allowed_formats: String(res.json?.allowedFormats),
        overwrite: 'true',
        public_id: 'mastiloop/posts/owner_1/img_heic_1',
        timestamp: 1700000000,
      },
      TEST_ENV.CLOUDINARY_API_SECRET,
    ),
  );
  assert.equal(
    JSON.stringify(res.json).includes(TEST_ENV.CLOUDINARY_API_SECRET),
    false,
  );

  // Non-image folders must be rejected for sign-image-upload
  const badFolder = await handleUploadRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-tok' },
    firebaseApiKey: 'key',
    env: TEST_ENV,
    body: {
      action: 'sign-image-upload',
      folder: 'chat_videos',
      docId: 'img_1',
    },
    fetchImpl: makeAuthFetch({ localId: 'owner_1', email: 'a@b.com', emailVerified: true }),
  });
  assert.equal(badFolder.status, 400);
});


