import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatIncomingCallBannerTitle,
  formatMessageNotificationBody,
  isCallAlertsEnabled,
  isMessageAlertsEnabled,
  setCallAlertsEnabled,
  setMessageAlertsEnabled,
  showMessageNotification,
} from './callNotification';

test('formatMessageNotificationBody handles text, truncation, and media fallbacks', () => {
  assert.equal(formatMessageNotificationBody('  Hello!  '), 'Hello!');
  assert.equal(
    formatMessageNotificationBody('', { isVoiceNote: true }),
    '🎤 Sent a voice message',
  );
  assert.equal(
    formatMessageNotificationBody('', { mediaType: 'image' }),
    '📷 Sent a photo',
  );
  assert.equal(
    formatMessageNotificationBody('', { mediaType: 'video' }),
    '🎥 Sent a video',
  );
  assert.equal(formatMessageNotificationBody(''), 'Sent you a message on MastiLoop');

  const longText = 'a'.repeat(160);
  const truncated = formatMessageNotificationBody(longText);
  assert.equal(truncated.length, 138);
  assert.ok(truncated.endsWith('…'));
});

test('formatIncomingCallBannerTitle includes caller name and call mode', () => {
  assert.equal(formatIncomingCallBannerTitle('Maya', 'video'), '📞 Maya (video call)…');
  assert.equal(formatIncomingCallBannerTitle('  ', 'voice'), '📞 Someone (voice call)…');
});

test('call and message alert toggles and Node-safe notification calls behave cleanly', async () => {
  setCallAlertsEnabled(false);
  assert.equal(isCallAlertsEnabled(), false);
  setCallAlertsEnabled(true);
  assert.equal(isCallAlertsEnabled(), true);

  setMessageAlertsEnabled(false);
  assert.equal(isMessageAlertsEnabled(), false);
  setMessageAlertsEnabled(true);
  assert.equal(isMessageAlertsEnabled(), true);

  const shown = await showMessageNotification({
    conversationId: 'conv-1',
    senderName: 'Maya',
    text: 'Namaste!',
  });
  assert.equal(shown, false);
});
