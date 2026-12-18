import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import dgram from 'node:dgram';
import {
  ICE_RETRY_LIMITS,
  buildTurnUrlsFromHost,
  canRetryConnection,
  classifyIceCandidateError,
  computeReconnectBackoffMs,
  extractExpiryFromTurnUsername,
  formatTurnAndRelayErrorMessage,
  isIceConfigExpiringSoon,
  normalizeTurnServerUrls,
  parseTurnUrl,
  validateTurnEntry,
} from './turnLogic';
import {
  createTurnService,
  generateEphemeralTurnCredentials,
  probeTurnEndpoint,
} from '../server/turnServer';

test('parseTurnUrl & normalizeTurnServerUrls support UDP, TCP, and TLS TURN transports', () => {
  const udp = parseTurnUrl('turn:turn.example.com:3478?transport=udp');
  assert.equal(udp.valid, true);
  assert.equal(udp.transport, 'udp');
  assert.equal(udp.port, 3478);

  const tcp = parseTurnUrl('turn:turn.example.com:80?transport=tcp');
  assert.equal(tcp.valid, true);
  assert.equal(tcp.transport, 'tcp');
  assert.equal(tcp.port, 80);

  const tls = parseTurnUrl('turns:turn.example.com:443?transport=tcp');
  assert.equal(tls.valid, true);
  assert.equal(tls.transport, 'tls');
  assert.equal(tls.port, 443);

  assert.equal(parseTurnUrl('stun:stun.l.google.com:19302').valid, false);

  const built = buildTurnUrlsFromHost('turn.example.com');
  assert.deepEqual(built, [
    'turn:turn.example.com:3478?transport=udp',
    'turn:turn.example.com:3478?transport=tcp',
    'turns:turn.example.com:5349?transport=tcp',
  ]);

  const norm = normalizeTurnServerUrls([
    'turn:turn.example.com:3478',
    'turns:turn.example.com:5349?transport=tcp',
    'invalid-url',
  ]);
  assert.equal(norm.transports.udp, true);
  assert.equal(norm.transports.tcp, true);
  assert.equal(norm.transports.tls, true);
  assert.deepEqual(norm.invalidUrls, ['invalid-url']);
});

test('validateTurnEntry enforces username, password, and credential expiration', () => {
  const now = 1_700_000_000_000;
  const futureSec = Math.floor((now + 3600 * 1000) / 1000);
  const pastSec = Math.floor((now - 60 * 1000) / 1000);

  assert.equal(
    validateTurnEntry({ urls: 'turn:turn.example.com:3478', username: '', credential: 'abc' }, now)
      .reason,
    'missing_username',
  );
  assert.equal(
    validateTurnEntry({ urls: 'turn:turn.example.com:3478', username: 'user', credential: '' }, now)
      .reason,
    'missing_credential',
  );
  assert.equal(
    validateTurnEntry(
      {
        urls: 'turn:turn.example.com:3478',
        username: `${pastSec}:alice`,
        credential: 'sig',
      },
      now,
    ).reason,
    'expired',
  );

  const valid = validateTurnEntry(
    {
      urls: 'turns:turn.example.com:5349?transport=tcp',
      username: `${futureSec}:alice`,
      credential: 'sig',
    },
    now,
  );
  assert.equal(valid.valid, true);
  assert.equal(extractExpiryFromTurnUsername(`${futureSec}:alice`), futureSec * 1000);
  assert.equal(isIceConfigExpiringSoon(now + 10_000, now, 60_000), true);
  assert.equal(isIceConfigExpiringSoon(now + 120_000, now, 60_000), false);
});

test('generateEphemeralTurnCredentials produces RFC coturn HMAC-SHA1 credentials', () => {
  const now = 1_700_000_000_000;
  const creds = generateEphemeralTurnCredentials({
    sharedSecret: 'super-secret-turn-key',
    userTag: 'maya',
    ttlSeconds: 1800,
    nowMs: now,
  });

  assert.match(creds.username, /^\d+:maya-[0-9a-f]{8}$/);
  assert.equal(creds.expiresAt, (Math.floor(now / 1000) + 1800) * 1000);

  const expectedHmac = crypto
    .createHmac('sha1', 'super-secret-turn-key')
    .update(creds.username)
    .digest('base64');
  assert.equal(creds.credential, expectedHmac);
});

test('createTurnService resolves STUN+TURN, validates credentials, and probes reachability', async () => {
  const service = createTurnService({
    env: {
      TURN_HOST: 'turn.example.com',
      TURN_SHARED_SECRET: 'test-shared-secret',
      TURN_CREDENTIAL_TTL_SECONDS: '3600',
    },
    probeFn: async (url) => {
      const parsed = parseTurnUrl(url);
      return {
        url,
        transport: parsed.transport || 'udp',
        host: parsed.host || 'turn.example.com',
        port: parsed.port || 3478,
        reachable: parsed.transport !== 'tls',
        latencyMs: parsed.transport !== 'tls' ? 12 : undefined,
        error: parsed.transport === 'tls' ? 'TLS blocked' : undefined,
      };
    },
  });

  const payload = await service.resolveIceServers({ verifyReachability: true });
  assert.equal(payload.hasTurn, true);
  assert.equal(payload.turnStatus, 'verified');
  assert.equal(payload.diagnostics.transports.udp, true);
  assert.equal(payload.diagnostics.transports.tcp, true);
  assert.equal(payload.diagnostics.transports.tls, true);
  assert.equal(payload.diagnostics.reachableUrls.length, 2);
  assert.equal(payload.diagnostics.unreachableUrls.length, 1);
  assert.ok(payload.expiresAt && payload.expiresAt > Date.now());

  const badService = createTurnService({
    env: {
      TURN_URLS: 'turn:turn.example.com:3478',
      TURN_USERNAME: 'only-user-no-pass',
      TURN_CREDENTIAL: '',
    },
  });
  const badPayload = await badService.resolveIceServers({ verifyReachability: true });
  assert.equal(badPayload.hasTurn, false);
  assert.equal(badPayload.turnStatus, 'invalid_credentials');
});

test('probeTurnEndpoint verifies real TCP and UDP STUN/TURN sockets on loopback', async () => {
  const tcpServer = net.createServer((socket) => socket.end());
  await new Promise<void>((resolve) => tcpServer.listen(0, '127.0.0.1', () => resolve()));
  const tcpAddr = tcpServer.address() as net.AddressInfo;

  const udpServer = dgram.createSocket('udp4');
  udpServer.on('message', (msg, rinfo) => {
    // Echo valid STUN Binding Success Response with matching magic cookie & txId
    const resp = Buffer.alloc(20);
    resp.writeUInt16BE(0x0101, 0);
    resp.writeUInt16BE(0x0000, 2);
    resp.writeUInt32BE(0x2112a442, 4);
    msg.subarray(8, 20).copy(resp, 8, 0, 12);
    udpServer.send(resp, rinfo.port, rinfo.address);
  });
  await new Promise<void>((resolve) => udpServer.bind(0, '127.0.0.1', () => resolve()));
  const udpAddr = udpServer.address() as net.AddressInfo;

  try {
    const tcpProbe = await probeTurnEndpoint(`turn:127.0.0.1:${tcpAddr.port}?transport=tcp`, 1000);
    assert.equal(tcpProbe.reachable, true);
    assert.equal(tcpProbe.transport, 'tcp');

    const udpProbe = await probeTurnEndpoint(`turn:127.0.0.1:${udpAddr.port}?transport=udp`, 1000);
    assert.equal(udpProbe.reachable, true);
    assert.equal(udpProbe.transport, 'udp');
  } finally {
    tcpServer.close();
    udpServer.close();
  }
});

test('bounded retry limits, backoff math, and meaningful TURN/relay failure messages prevent infinite loops', () => {
  assert.equal(canRetryConnection(0, ICE_RETRY_LIMITS.MAX_RELAY_RECONNECT_ATTEMPTS), true);
  assert.equal(
    canRetryConnection(
      ICE_RETRY_LIMITS.MAX_RELAY_RECONNECT_ATTEMPTS,
      ICE_RETRY_LIMITS.MAX_RELAY_RECONNECT_ATTEMPTS,
    ),
    false,
  );
  assert.equal(computeReconnectBackoffMs(1, 1000, 8000), 1000);
  assert.equal(computeReconnectBackoffMs(2, 1000, 8000), 2000);
  assert.equal(computeReconnectBackoffMs(3, 1000, 8000), 4000);
  assert.equal(computeReconnectBackoffMs(10, 1000, 8000), 8000);

  const authErr = classifyIceCandidateError({
    url: 'turn:relay.example.com:3478',
    errorCode: 401,
    errorText: 'Unauthorized',
  });
  assert.equal(authErr.category, 'invalid_credentials');
  assert.match(
    formatTurnAndRelayErrorMessage({ candidateErrors: [authErr] }),
    /rejected the relay username or password/i,
  );

  const expiredErr = classifyIceCandidateError({
    url: 'turns:relay.example.com:5349',
    errorCode: 438,
    errorText: 'Stale Nonce',
  });
  assert.equal(expiredErr.category, 'expired_credentials');
  assert.match(
    formatTurnAndRelayErrorMessage({ candidateErrors: [expiredErr] }),
    /credentials expired/i,
  );

  assert.match(
    formatTurnAndRelayErrorMessage({
      turnReport: {
        status: 'unconfigured',
        hasTurn: false,
        hasValidCredentials: false,
        transports: { udp: false, tcp: false, tls: false },
        reachableUrls: [],
        unreachableUrls: [],
        probes: [],
        errors: [],
        checkedAt: Date.now(),
      },
      relayExhausted: true,
      relayWsOpen: false,
    }),
    /no TURN server is configured and the server media relay could not connect/i,
  );

  assert.equal(
    formatTurnAndRelayErrorMessage({
      turnReport: {
        status: 'unconfigured',
        hasTurn: false,
        hasValidCredentials: false,
        transports: { udp: false, tcp: false, tls: false },
        reachableUrls: [],
        unreachableUrls: [],
        probes: [],
        errors: [],
        checkedAt: Date.now(),
      },
      wsSupported: false,
    }),
    'Unable to connect across different networks: no TURN server is configured on this deployment.',
  );

  assert.match(
    formatTurnAndRelayErrorMessage({
      turnReport: {
        status: 'verified',
        hasTurn: true,
        hasValidCredentials: true,
        transports: { udp: true, tcp: true, tls: true },
        reachableUrls: ['turn:relay.example.com:3478?transport=udp'],
        unreachableUrls: [],
        probes: [],
        errors: [],
        checkedAt: Date.now(),
      },
      iceAttemptsExhausted: true,
      relayExhausted: false,
      wsSupported: false,
    }),
    /repeated ICE recovery attempts/i,
  );
});

test('createTurnService normalizes METERED_APP_NAME domains cleanly', async () => {
  const requestedUrls: string[] = [];
  const service = createTurnService({
    env: {
      METERED_APP_NAME: 'https://demoapp.metered.live/dashboard',
      METERED_API_KEY: 'secret-key-123',
    },
    fetchFn: (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return new Response(
        JSON.stringify([
          {
            urls: 'turn:global.relay.metered.ca:80?transport=tcp',
            username: 'u1',
            credential: 'p1',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch,
    probeFn: async (url) => ({
      url,
      transport: 'tcp',
      host: 'global.relay.metered.ca',
      port: 80,
      reachable: true,
      latencyMs: 15,
    }),
  });

  const payload = await service.resolveIceServers({ verifyReachability: true });
  assert.equal(
    requestedUrls[0],
    'https://demoapp.metered.live/api/v1/turn/credentials?apiKey=secret-key-123',
  );
  assert.equal(payload.hasTurn, true);
  assert.equal(payload.turnStatus, 'verified');
});

test('Vercel API handlers (/api/health, /api/ice-servers, /api/turn/verify) respond with JSON and wsSupported=false', async () => {
  const { default: healthHandler } = await import('../../api/health.mjs');
  const { default: iceHandler } = await import('../../api/ice-servers.mjs');
  const { default: verifyHandler } = await import('../../api/turn/verify.mjs');

  const createMockRes = () => {
    const headers: Record<string, string> = {};
    let body = '';
    const res = {
      statusCode: 200,
      setHeader(name: string, val: string) {
        headers[name.toLowerCase()] = val;
      },
      end(chunk?: string) {
        if (chunk) body += chunk;
      },
    };
    return {
      res: res as unknown as import('node:http').ServerResponse,
      getHeaders: () => headers,
      getBody: () => body,
    };
  };

  const healthMock = createMockRes();
  healthHandler({ method: 'GET', url: '/api/health' } as import('node:http').IncomingMessage, healthMock.res);
  assert.equal(healthMock.res.statusCode, 200);
  assert.equal(healthMock.getHeaders()['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(healthMock.getBody()), {
    ok: true,
    wsSupported: false,
    activeChannels: 0,
    activeRelays: 0,
  });

  const iceMock = createMockRes();
  await iceHandler(
    { method: 'GET', url: '/api/ice-servers' } as import('node:http').IncomingMessage,
    iceMock.res,
  );
  assert.equal(iceMock.res.statusCode, 200);
  assert.equal(iceMock.getHeaders()['cache-control'], 'no-store');
  const iceJson = JSON.parse(iceMock.getBody()) as {
    wsSupported: boolean;
    iceServers: unknown[];
    turnStatus: string;
  };
  assert.equal(iceJson.wsSupported, false);
  assert.ok(Array.isArray(iceJson.iceServers) && iceJson.iceServers.length > 0);
  assert.equal(iceJson.turnStatus, 'unconfigured');

  const verifyMock = createMockRes();
  await verifyHandler(
    { method: 'GET', url: '/api/turn/verify' } as import('node:http').IncomingMessage,
    verifyMock.res,
  );
  assert.equal(verifyMock.res.statusCode, 200);
  assert.equal(verifyMock.getHeaders()['cache-control'], 'no-store');
  const verifyJson = JSON.parse(verifyMock.getBody()) as {
    ok: boolean;
    turnStatus: string;
    hasTurn: boolean;
  };
  assert.equal(typeof verifyJson.ok, 'boolean');
  assert.equal(verifyJson.turnStatus, 'unconfigured');
  assert.equal(verifyJson.hasTurn, false);
});

