import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFcmV1Message,
  checkPushRateLimit,
  generateServerVapidKeys,
  getVapidConfig,
  handlePushRequest,
  parseFirestorePushTargetsDoc,
  parseFirestoreSubscriptionDoc,
  sanitizePushRequest,
  validateVapidKeyPair,
} from '../server/webPushCore.mjs';

test('getVapidConfig reports unconfigured when keys are missing and never leaks private key on GET', async () => {
  const missing = getVapidConfig({});
  assert.equal(missing.configured, false);

  const configuredRes = await handlePushRequest({
    method: 'GET',
    env: {
      VAPID_PUBLIC_KEY: 'BPublicKey123',
      VAPID_PRIVATE_KEY: 'SuperSecretPrivateKey',
      VAPID_SUBJECT: 'mailto:test@example.com',
    },
    firebaseApiKey: 'test-key',
    projectId: 'test-proj',
    databaseId: 'test-db',
  });
  assert.equal(configuredRes.status, 200);
  assert.deepEqual(configuredRes.json, {
    configured: true,
    keyPairValid: false,
    publicKey: 'BPublicKey123',
  });
  assert.equal('privateKey' in (configuredRes.json || {}), false);

  const postMissing = await handlePushRequest({
    method: 'POST',
    env: {},
    body: { targetUid: 'user_2', payload: { type: 'chat-message', text: 'hi' } },
    firebaseApiKey: 'test-key',
    projectId: 'test-proj',
    databaseId: 'test-db',
  });
  assert.equal(postMissing.status, 503);
  assert.equal(postMissing.json?.configured, false);
});

test('sanitizePushRequest enforces valid types, IDs, HTTPS photo URLs, and length caps', () => {
  const callRes = sanitizePushRequest({
    targetUid: 'friend_42',
    payload: {
      type: 'incoming-call',
      callId: 'call_abc123',
      channelId: 'dm:thread_1',
      mode: 'video',
      callerName: '  Maya   Shrestha  ',
      callerPhotoURL: 'javascript:alert(1)',
    },
  });
  assert.equal(callRes.ok, true);
  assert.equal(callRes.ttl, 60);
  assert.equal(callRes.urgency, 'high');
  const callPayload = callRes.payload as Record<string, unknown>;
  assert.equal(callPayload.type, 'incoming-call');
  assert.equal(callPayload.callerName, 'Maya Shrestha');
  assert.equal('callerPhotoURL' in callPayload, false);

  const msgRes = sanitizePushRequest({
    targetUid: 'friend_42',
    payload: {
      type: 'chat-message',
      conversationId: 'a_b',
      senderName: 'Aarav',
      text: 'x'.repeat(250),
      mediaType: 'image',
    },
  });
  assert.equal(msgRes.ok, true);
  assert.equal(msgRes.urgency, 'high');
  const msgPayload = msgRes.payload as Record<string, unknown>;
  assert.equal(msgPayload.type, 'chat-message');
  assert.equal(String(msgPayload.body).length, 140);
  assert.equal(msgPayload.mediaType, 'image');

  const selfTestRes = sanitizePushRequest({
    targetUid: 'me_1',
    payload: { type: 'self-test', title: 'MastiLoop', body: 'Hello!' },
  });
  assert.equal(selfTestRes.ok, true);
  assert.equal((selfTestRes as { isSelfTest?: boolean }).isSelfTest, true);
  assert.equal(selfTestRes.urgency, 'high');

  const badType = sanitizePushRequest({
    targetUid: 'friend_42',
    payload: { type: 'arbitrary-spam' },
  });
  assert.equal(badType.ok, false);
});

test('parseFirestoreSubscriptionDoc and handlePushRequest deliver real encrypted push calls cleanly', async () => {
  const parsed = parseFirestoreSubscriptionDoc({
    fields: {
      id: { stringValue: 'sub_abc' },
      endpoint: { stringValue: 'https://fcm.googleapis.com/fcm/send/token123' },
      p256dh: { stringValue: 'BExampleP256dhKeyValueLongEnough' },
      auth: { stringValue: 'AuthSecretVal' },
    },
  });
  assert.ok(parsed);
  assert.equal(parsed?.id, 'sub_abc');

  assert.equal(
    parseFirestoreSubscriptionDoc({
      fields: {
        endpoint: { stringValue: 'http://insecure.example.com/push' },
        p256dh: { stringValue: 'BExampleP256dhKeyValueLongEnough' },
        auth: { stringValue: 'AuthSecretVal' },
      },
    }),
    null,
  );

  const sentCalls: Array<{ endpoint: string; payload: string; ttl?: number; urgency?: string }> = [];
  const fakeFetch: typeof fetch = async (url) => {
    const href = String(url);
    if (href.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'sender_1', emailVerified: true }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (href.includes('/pushTargets/active')) {
      return new Response(
        JSON.stringify({
          fields: {
            ownerUid: { stringValue: 'receiver_2' },
            devicesJson: {
              stringValue: JSON.stringify([
                {
                  id: 'sub_1',
                  endpoint: 'https://fcm.googleapis.com/fcm/send/dev1',
                  p256dh: 'BExampleP256dhKeyValueLongEnough',
                  auth: 'AuthSecretVal',
                },
              ]),
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected list query when registry exists: ${href}`);
  };

  const fakeWebPush = {
    setVapidDetails: () => {},
    sendNotification: async (
      sub: { endpoint: string },
      payload: string,
      opts?: { TTL?: number; urgency?: string },
    ) => {
      sentCalls.push({
        endpoint: sub.endpoint,
        payload,
        ttl: opts?.TTL,
        urgency: opts?.urgency,
      });
      return {} as never;
    },
  };

  const res = await handlePushRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-id-token' },
    body: {
      targetUid: 'receiver_2',
      payload: {
        type: 'incoming-call',
        callId: 'call_999',
        mode: 'video',
        callerName: 'Sita',
      },
    },
    env: {
      VAPID_PUBLIC_KEY: 'BPublicKey123',
      VAPID_PRIVATE_KEY: 'PrivateKey456',
      VAPID_SUBJECT: 'mailto:admin@example.com',
    },
    firebaseApiKey: 'fb-key',
    projectId: 'proj-1',
    databaseId: 'db-1',
    fetchImpl: fakeFetch,
    webPushLib: fakeWebPush as never,
  });

  assert.equal(res.status, 200);
  assert.equal(res.json?.sent, 1);
  assert.equal(sentCalls.length, 1);
  assert.equal(sentCalls[0].ttl, 60);
  assert.equal(sentCalls[0].urgency, 'high');
  assert.ok(checkPushRateLimit('fresh_user_rate_test', 1000));
});

test('parseFirestoreSubscriptionDoc falls back to doc.name ID and handlePushRequest paginates and flags 410 expired tokens', async () => {
  const fromName = parseFirestoreSubscriptionDoc({
    name: 'projects/proj-1/databases/db-1/documents/users/u1/pushSubscriptions/sub_legacy_99',
    fields: {
      endpoint: { stringValue: 'https://fcm.googleapis.com/fcm/send/legacy99' },
      p256dh: { stringValue: 'BExampleP256dhKeyValueLongEnough' },
      auth: { stringValue: 'AuthSecretVal' },
    },
  });
  assert.equal(fromName?.id, 'sub_legacy_99');

  const requestedUrls: string[] = [];
  const fakeFetch: typeof fetch = async (url) => {
    const href = String(url);
    requestedUrls.push(href);
    if (href.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'sender_page_test', emailVerified: true }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (href.includes('/pushTargets/active')) {
      return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (!href.includes('pageToken=')) {
      return new Response(
        JSON.stringify({
          documents: [
            {
              name: 'projects/p/databases/d/documents/users/r2/pushSubscriptions/sub_old',
              fields: {
                endpoint: { stringValue: 'https://fcm.googleapis.com/fcm/send/expired-dev' },
                p256dh: { stringValue: 'BExampleP256dhKeyValueLongEnough' },
                auth: { stringValue: 'AuthSecretVal' },
              },
            },
          ],
          nextPageToken: 'tok_page_2',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        documents: [
          {
            fields: {
              id: { stringValue: 'sub_active' },
              endpoint: { stringValue: 'https://fcm.googleapis.com/fcm/send/active-dev' },
              p256dh: { stringValue: 'BExampleP256dhKeyValueLongEnough' },
              auth: { stringValue: 'AuthSecretVal' },
            },
          },
          {
            fields: {
              id: { stringValue: 'sub_active_dup' },
              endpoint: { stringValue: 'https://fcm.googleapis.com/fcm/send/active-dev' },
              p256dh: { stringValue: 'BExampleP256dhKeyValueLongEnough' },
              auth: { stringValue: 'AuthSecretVal' },
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const deliveredEndpoints: string[] = [];
  const fakeWebPush = {
    setVapidDetails: () => {},
    sendNotification: async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith('/expired-dev')) {
        const err = new Error('Gone') as Error & { statusCode: number };
        err.statusCode = 410;
        throw err;
      }
      deliveredEndpoints.push(sub.endpoint);
      return {} as never;
    },
  };

  const res = await handlePushRequest({
    method: 'POST',
    headers: { authorization: 'Bearer valid-id-token' },
    body: {
      targetUid: 'receiver_2',
      payload: {
        type: 'chat-message',
        conversationId: 'a_b',
        senderName: 'Raju',
        text: 'Hello!',
      },
    },
    env: {
      VAPID_PUBLIC_KEY: 'BPublicKey123',
      VAPID_PRIVATE_KEY: 'PrivateKey456',
      VAPID_SUBJECT: 'mailto:admin@example.com',
    },
    firebaseApiKey: 'fb-key',
    projectId: 'proj-1',
    databaseId: 'db-1',
    fetchImpl: fakeFetch,
    webPushLib: fakeWebPush as never,
  });

  assert.equal(res.status, 200);
  const resJson = res.json as { sent?: number; failed?: number; expiredSubIds?: string[] } | null;
  assert.equal(resJson?.sent, 1);
  assert.equal(resJson?.failed, 1);
  assert.deepEqual(resJson?.expiredSubIds, ['sub_old']);
  assert.deepEqual(deliveredEndpoints, ['https://fcm.googleapis.com/fcm/send/active-dev']);
  assert.ok(requestedUrls.some((u) => u.includes('pageSize=50')));
  assert.ok(requestedUrls.some((u) => u.includes('pageToken=tok_page_2')));
});

test('validateVapidKeyPair catches mismatched keys and sanitizePushRequest supports bounded self-test delay', async () => {
  const pairA = generateServerVapidKeys();
  const pairB = generateServerVapidKeys();
  assert.equal(validateVapidKeyPair(pairA.publicKey, pairA.privateKey), true);
  assert.equal(validateVapidKeyPair(pairA.publicKey, pairB.privateKey), false);

  const mismatchPost = await handlePushRequest({
    method: 'POST',
    env: {
      VAPID_PUBLIC_KEY: pairA.publicKey,
      VAPID_PRIVATE_KEY: pairB.privateKey,
    },
    body: { targetUid: 'u1', payload: { type: 'self-test' } },
    firebaseApiKey: 'test-key',
    projectId: 'test-proj',
    databaseId: 'test-db',
  });
  assert.equal(mismatchPost.status, 503);
  assert.equal((mismatchPost.json as { keyPairValid?: boolean })?.keyPairValid, false);

  const delayedCall = sanitizePushRequest({
    targetUid: 'me_1',
    payload: { type: 'self-test', kind: 'call', delaySec: 99, title: 'MastiLoop' },
  });
  assert.equal(delayedCall.ok, true);
  assert.equal((delayedCall as { delaySec?: number }).delaySec, 6);
  assert.equal((delayedCall.payload as Record<string, unknown>).type, 'incoming-call');

  const registryParsed = parseFirestorePushTargetsDoc({
    fields: {
      devicesJson: {
        stringValue: JSON.stringify([
          {
            id: 'sub_good',
            endpoint: 'https://fcm.googleapis.com/fcm/send/good',
            p256dh: 'BExampleP256dhKeyValueLongEnough',
            auth: 'AuthSecretVal',
          },
          {
            id: 'sub_bad',
            endpoint: 'http://insecure.example.com/nope',
            p256dh: 'BExampleP256dhKeyValueLongEnough',
            auth: 'AuthSecretVal',
          },
          {
            id: 'sub_dup',
            endpoint: 'https://fcm.googleapis.com/fcm/send/good',
            p256dh: 'BExampleP256dhKeyValueLongEnough',
            auth: 'AuthSecretVal',
          },
        ]),
      },
    },
  });
  assert.equal(registryParsed?.length, 1);
  assert.equal(registryParsed?.[0].id, 'sub_good');
});

test('parseFirestorePushTargetsDoc accepts Android FCM tokens alongside web push targets and buildFcmV1Message formats HIGH priority data payloads', () => {
  const mixed = parseFirestorePushTargetsDoc({
    fields: {
      devicesJson: {
        stringValue: JSON.stringify([
          {
            id: 'fcm_android_1',
            kind: 'fcm',
            token: 'fcm_token_example_abcdefghijklmnopqrstuvwxyz0123456789',
          },
          {
            id: 'fcm_short_bad',
            kind: 'fcm',
            token: 'too_short',
          },
          {
            id: 'sub_web_1',
            endpoint: 'https://fcm.googleapis.com/fcm/send/web1',
            p256dh: 'BExampleP256dhKeyValueLongEnough',
            auth: 'AuthSecretVal',
          },
        ]),
      },
    },
  });
  assert.equal(mixed?.length, 2);
  assert.equal(mixed?.[0].kind, 'fcm');
  assert.equal(mixed?.[1].id, 'sub_web_1');

  const fcmMsg = buildFcmV1Message(
    'fcm_token_example_abcdefghijklmnopqrstuvwxyz0123456789',
    {
      type: 'incoming-call',
      callId: 'call_123',
      channelId: 'room:room_1',
      mode: 'voice',
      callerName: 'Sita',
    },
    { ttl: 60, urgency: 'high' },
  );
  assert.equal(fcmMsg.message.android.priority, 'HIGH');
  assert.equal(fcmMsg.message.android.ttl, '60s');
  assert.equal(fcmMsg.message.data.type, 'incoming-call');
  assert.equal(fcmMsg.message.data.channelId, 'room:room_1');
});
