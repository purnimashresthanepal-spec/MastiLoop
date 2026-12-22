import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMMENT_STICKERS,
  QUICK_COMMENT_EMOJIS,
  encodeReplyComment,
  encodeStickerComment,
  getCommentStickerById,
  groupCommentsIntoThreads,
  parseCommentContent,
} from './commentStickers';

test('encodeStickerComment and parseCommentContent round-trip stickers cleanly', () => {
  const onlySticker = encodeStickerComment('thumbs-up');
  assert.equal(onlySticker, '[[stk:thumbs-up]]');
  const parsedOnly = parseCommentContent(onlySticker);
  assert.equal(parsedOnly.text, '');
  assert.equal(parsedOnly.sticker?.id, 'thumbs-up');
  assert.equal(parsedOnly.replyTo, null);

  const withText = encodeStickerComment('namaste', 'Ramro photo!');
  const parsedWithText = parseCommentContent(withText);
  assert.equal(parsedWithText.text, 'Ramro photo!');
  assert.equal(parsedWithText.sticker?.id, 'namaste');
  assert.equal(parsedWithText.replyTo, null);
});

test('parseCommentContent handles plain comments and unknown sticker tokens safely', () => {
  const plain = parseCommentContent('Love this view!');
  assert.equal(plain.text, 'Love this view!');
  assert.equal(plain.sticker, null);
  assert.equal(plain.replyTo, null);

  assert.equal(getCommentStickerById('does-not-exist'), null);
  assert.ok(COMMENT_STICKERS.length >= 12);
  assert.ok(QUICK_COMMENT_EMOJIS.length >= 6);
});

test('encodeReplyComment supports plain and sticker replies within 400-char rule limit', () => {
  const encoded = encodeReplyComment('cmt_1', 'Sita [Admin]:', 'Dhanyabad!');
  const parsed = parseCommentContent(encoded);
  assert.equal(parsed.replyTo?.parentId, 'cmt_1');
  assert.equal(parsed.replyTo?.name, 'Sita Admin');
  assert.equal(parsed.text, 'Dhanyabad!');
  assert.equal(parsed.sticker, null);

  const stickerReply = encodeReplyComment('cmt_1', 'Ram', encodeStickerComment('fire', 'Lit'));
  const parsedStickerReply = parseCommentContent(stickerReply);
  assert.equal(parsedStickerReply.replyTo?.parentId, 'cmt_1');
  assert.equal(parsedStickerReply.replyTo?.name, 'Ram');
  assert.equal(parsedStickerReply.text, 'Lit');
  assert.equal(parsedStickerReply.sticker?.id, 'fire');

  const longEncoded = encodeReplyComment('cmt_123', 'Very Long Name Here', 'a'.repeat(500));
  assert.ok(longEncoded.length <= 400);
});

test('groupCommentsIntoThreads nests replies chronologically and keeps deleted-parent replies visible', () => {
  const items = [
    { id: 'c1', text: 'First post comment', createdAtMs: 100 },
    { id: 'c2', text: encodeReplyComment('c1', 'Maya', 'Reply 2'), createdAtMs: 300 },
    { id: 'c3', text: encodeReplyComment('c1', 'Aarav', 'Reply 1'), createdAtMs: 200 },
    { id: 'c4', text: encodeReplyComment('deleted_parent', 'Nita', 'Orphan reply'), createdAtMs: 400 },
  ];

  const threads = groupCommentsIntoThreads(items);
  assert.equal(threads.length, 2);
  assert.equal(threads[0].comment.id, 'c1');
  assert.deepEqual(
    threads[0].replies.map((r) => r.comment.id),
    ['c3', 'c2'],
  );
  assert.equal(threads[0].replies[0].replyToName, 'Aarav');
  assert.equal(threads[1].comment.id, 'c4');
  assert.equal(threads[1].replies.length, 0);
});
