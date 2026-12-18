import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCoverPositionY,
  computeCropSourceRect,
  computeResizedDimensions,
  detectClientImageContainerFromBytes,
  formatStorageUploadError,
  MEDIA_LIMITS,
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
    detectClientImageContainerFromBytes(new TextEncoder().encode('not-an-image-file')),
    null,
  );
});
