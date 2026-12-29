import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCoverPositionY,
  computeCropSourceRect,
  computeResizedDimensions,
  computeVideoCompressionTarget,
  detectClientImageContainerFromBytes,
  formatStorageUploadError,
  isVideoFileCandidate,
  MEDIA_LIMITS,
  pickSupportedVideoRecorderMime,
  shouldUseCompressedVideo,
  validateImageFileCandidate,
} from './mediaUploadLogic';

test('validateImageFileCandidate accepts valid JPG/PNG/WebP and rejects oversized or invalid files', () => {
  assert.equal(
    validateImageFileCandidate({ type: 'image/jpeg', size: 120_000, name: 'photo.jpg' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/jpg', size: 120_000, name: 'android.jpg' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/x-png', size: 120_000, name: 'android.png' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/png', size: 500_000, name: 'avatar.png' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/webp', size: 300_000, name: 'story.webp' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/gif', size: 100_000, name: 'anim.gif' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/avif', size: 100_000, name: 'photo.avif' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/bmp', size: 100_000, name: 'photo.bmp' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/tiff', size: 100_000, name: 'photo.tiff' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/heic', size: 100_000, name: 'iphone.heic' }).valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'application/octet-stream', size: 100_000, name: 'cam.heic' })
      .valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'application/octet-stream', size: 100_000, name: 'old.bmp' })
      .valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'application/octet-stream', size: 100_000, name: 'shot.webp' })
      .valid,
    true,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/svg+xml', size: 10_000, name: 'vector.svg' }).valid,
    false,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'application/octet-stream', size: 10_000, name: 'xss.svg' })
      .valid,
    false,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'application/pdf', size: 50_000, name: 'doc.pdf' }).valid,
    false,
  );
  assert.equal(
    validateImageFileCandidate({
      type: 'image/jpeg',
      size: MEDIA_LIMITS.MAX_SOURCE_BYTES + 1,
      name: 'huge.jpg',
    }).valid,
    false,
  );
  assert.equal(
    validateImageFileCandidate({ type: 'image/jpeg', size: 0, name: 'empty.jpg' }).valid,
    false,
  );
});

test('computeCropSourceRect calculates accurate centered, zoomed, and panned crop coordinates', () => {
  // 1600x800 landscape image into 1:1 square at zoom 1 -> center 800x800
  const square = computeCropSourceRect({
    naturalWidth: 1600,
    naturalHeight: 800,
    aspectWidth: 1,
    aspectHeight: 1,
    zoom: 1,
    offsetXPercent: 0,
    offsetYPercent: 0,
  });
  assert.deepEqual(square, { sx: 400, sy: 0, sWidth: 800, sHeight: 800 });

  // Panning right (dragging image right reveals left edge sx -> 0)
  const squarePannedLeft = computeCropSourceRect({
    naturalWidth: 1600,
    naturalHeight: 800,
    aspectWidth: 1,
    aspectHeight: 1,
    zoom: 1,
    offsetXPercent: 50,
    offsetYPercent: 0,
  });
  assert.equal(squarePannedLeft.sx, 0);

  // Zoom 2x halves source dimensions
  const zoomed = computeCropSourceRect({
    naturalWidth: 1600,
    naturalHeight: 800,
    aspectWidth: 1,
    aspectHeight: 1,
    zoom: 2,
    offsetXPercent: 0,
    offsetYPercent: 0,
  });
  assert.deepEqual(zoomed, { sx: 600, sy: 200, sWidth: 400, sHeight: 400 });

  // 3:1 cover crop on 1500x1000 image -> 1500x500 crop
  const cover = computeCropSourceRect({
    naturalWidth: 1500,
    naturalHeight: 1000,
    aspectWidth: 3,
    aspectHeight: 1,
    zoom: 1,
    offsetXPercent: 0,
    offsetYPercent: 0,
  });
  assert.deepEqual(cover, { sx: 0, sy: 250, sWidth: 1500, sHeight: 500 });
});

test('computeResizedDimensions scales down oversized images proportionally and clamps coverPositionY', () => {
  assert.deepEqual(computeResizedDimensions(4000, 3000, 1280), { width: 1280, height: 960 });
  assert.deepEqual(computeResizedDimensions(800, 600, 1280), { width: 800, height: 600 });
  assert.equal(clampCoverPositionY(-20), 0);
  assert.equal(clampCoverPositionY(150), 100);
  assert.equal(clampCoverPositionY(38.6), 39);
  assert.equal(clampCoverPositionY(undefined), 50);
});

test('formatStorageUploadError explains missing bucket/storage-unknown and permission failures clearly', () => {
  const missing = formatStorageUploadError(
    { code: 'storage/unknown', message: 'Firebase Storage: An unknown error occurred' },
    'optimum-minutia-fc43l',
  );
  assert.match(missing, /optimum-minutia-fc43l/);
  assert.match(missing, /Storage/);

  const denied = formatStorageUploadError({ code: 'storage/unauthorized' });
  assert.match(denied, /storage\.rules/);

  const unauth = formatStorageUploadError({ code: 'storage/unauthenticated' });
  assert.match(unauth, /sign in/i);
});

test('detectClientImageContainerFromBytes identifies JPEG, PNG, WebP, and HEIC/HEIF headers', () => {
  assert.equal(
    detectClientImageContainerFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])),
    'image/jpeg',
  );
  assert.equal(
    detectClientImageContainerFromBytes(
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
    ),
    'image/png',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new TextEncoder().encode('RIFFxxxxWEBP')),
    'image/webp',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new TextEncoder().encode('\x00\x00\x00\x18ftypheic')),
    'heic',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new TextEncoder().encode('\x00\x00\x00\x18ftypmif1')),
    'heic',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new TextEncoder().encode('GIF89a\x01\x00\x01\x00\x00\x00')),
    'image/gif',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new Uint8Array([0x42, 0x4d, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])),
    'image/bmp',
  );
  assert.equal(
    detectClientImageContainerFromBytes(
      new Uint8Array([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0, 0, 0, 0, 0]),
    ),
    'image/tiff',
  );
  assert.equal(
    detectClientImageContainerFromBytes(
      new Uint8Array([0x00, 0x00, 0x01, 0x00, 1, 0, 16, 16, 0, 0, 0, 0]),
    ),
    'image/x-icon',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new TextEncoder().encode('\x00\x00\x00\x18ftypavif')),
    'image/avif',
  );
  assert.equal(
    detectClientImageContainerFromBytes(new TextEncoder().encode('not-an-image-file')),
    null,
  );
});

test('isVideoFileCandidate recognizes all common mobile and desktop video containers', () => {
  for (const name of [
    'clip.mp4',
    'iphone.mov',
    'android.3gp',
    'legacy.3g2',
    'web.webm',
    'movie.mkv',
    'old.avi',
    'flash.flv',
    'windows.wmv',
    'disc.mpg',
    'stream.ts',
  ]) {
    assert.equal(isVideoFileCandidate({ type: 'application/octet-stream', name }), true, name);
  }
  assert.equal(isVideoFileCandidate({ type: 'video/x-matroska', name: 'blob' }), true);
  assert.equal(isVideoFileCandidate({ type: 'image/jpeg', name: 'photo.jpg' }), false);
  assert.equal(isVideoFileCandidate({ type: 'text/html', name: 'evil.html' }), false);
});

test('computeVideoCompressionTarget preserves crisp even HD dimensions and skips tiny or long clips', () => {
  // 4K 20-second heavy phone clip (48 MB) -> downscaled cleanly to 1280x720 HD & smart bitrate
  const fourK = computeVideoCompressionTarget({
    width: 3840,
    height: 2160,
    durationSec: 20,
    sourceBytes: 48 * 1024 * 1024,
  });
  assert.equal(fourK.shouldCompress, true);
  assert.equal(fourK.width, 1280);
  assert.equal(fourK.height, 720);
  assert.ok(fourK.videoBitsPerSecond >= 1_000_000 && fourK.videoBitsPerSecond <= 4_500_000);

  // Portrait 1080x1920 Reel recording (28 MB, 15s) -> keeps crisp 9:16 720x1280 portrait HD
  const reel = computeVideoCompressionTarget({
    width: 1080,
    height: 1920,
    durationSec: 15,
    sourceBytes: 28 * 1024 * 1024,
  });
  assert.equal(reel.shouldCompress, true);
  assert.equal(reel.height, 1280);
  assert.equal(reel.width, 720);

  // Already compact 2 MB 720p clip -> skip re-encoding
  const tiny = computeVideoCompressionTarget({
    width: 720,
    height: 1280,
    durationSec: 12,
    sourceBytes: 2 * 1024 * 1024,
  });
  assert.equal(tiny.shouldCompress, false);

  // Too long (>120s) -> skip browser realtime re-encode
  const longClip = computeVideoCompressionTarget({
    width: 1920,
    height: 1080,
    durationSec: 180,
    sourceBytes: 40 * 1024 * 1024,
  });
  assert.equal(longClip.shouldCompress, false);

  // MIME preference chooses H.264 MP4 first, then VP9 WebM
  assert.equal(
    pickSupportedVideoRecorderMime((m) => m === 'video/webm;codecs=vp9,opus' || m === 'video/mp4'),
    'video/mp4',
  );
  assert.equal(
    pickSupportedVideoRecorderMime((m) => m === 'video/webm;codecs=vp9,opus'),
    'video/webm;codecs=vp9,opus',
  );
  assert.equal(pickSupportedVideoRecorderMime(() => false), null);

  // Savings check rejects outputs that aren't meaningfully smaller
  assert.equal(shouldUseCompressedVideo(20_000_000, 8_000_000), true);
  assert.equal(shouldUseCompressedVideo(20_000_000, 19_000_000), false);
  assert.equal(shouldUseCompressedVideo(20_000_000, 0), false);
});

