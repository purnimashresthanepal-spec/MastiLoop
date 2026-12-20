import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMMENT_STICKERS,
  QUICK_COMMENT_EMOJIS,
  encodeStickerComment,
  getCommentStickerById,
  parseCommentContent,
} from './commentStickers';

test('encodeStickerComment and parseCommentContent round-trip stickers cleanly', () => {
  const onlySticker = encodeStickerComment('thumbs-up');
  assert.equal(onlySticker, '[[stk:thumbs-up]]');
  const parsedOnly = parseCommentContent(onlySticker);
  assert.equal(parsedOnly.text, '');
  assert.equal(parsedOnly.sticker?.id, 'thumbs-up');

  const withText = encodeStickerComment('namaste', 'Ramro photo!');
  const parsedWithText = parseCommentContent(withText);
  assert.equal(parsedWithText.text, 'Ramro photo!');
  assert.equal(parsedWithText.sticker?.id, 'namaste');
});

test('parseCommentContent handles plain comments and unknown sticker tokens safely', () => {
  const plain = parseCommentContent('Love this view!');
  assert.equal(plain.text, 'Love this view!');
  assert.equal(plain.sticker, null);

  assert.equal(getCommentStickerById('does-not-exist'), null);
  assert.ok(COMMENT_STICKERS.length >= 12);
  assert.ok(QUICK_COMMENT_EMOJIS.length >= 6);
});
