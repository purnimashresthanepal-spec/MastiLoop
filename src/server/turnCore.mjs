import crypto from 'node:crypto';
import dgram from 'node:dgram';
import net from 'node:net';
import tls from 'node:tls';

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export function parseTurnUrl(rawInput) {
  const raw = String(rawInput ?? '').trim();
  if (!raw) {
    return { valid: false, raw: String(rawInput ?? ''), normalizedUrl: '', error: 'Empty URL' };
  }

  const match = /^(turns?):([^?]+)(?:\?(.*))?$/i.exec(raw);
  if (!match) {
    return {
      valid: false,
      raw,
      normalizedUrl: '',
      error: 'URL must begin with turn: or turns:',
    };
  }

  const scheme = match[1].toLowerCase();
  const hostPortRaw = match[2].trim();
  const queryRaw = (match[3] || '').trim();

  let host = '';
  let port = scheme === 'turns' ? 5349 : 3478;

  if (hostPortRaw.startsWith('[')) {
    const ipv6Match = /^\[([^\]]+)\](?::(\d+))?$/.exec(hostPortRaw);
    if (!ipv6Match) {
      return { valid: false, raw, normalizedUrl: '', error: 'Invalid IPv6 host/port' };
    }
    host = `[${ipv6Match[1]}]`;
    if (ipv6Match[2]) {
      const parsedPort = Number(ipv6Match[2]);
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        return { valid: false, raw, normalizedUrl: '', error: 'Invalid port number' };
      }
      port = parsedPort;
    }
  } else {
    const parts = hostPortRaw.split(':');
    if (parts.length > 2 || !parts[0]) {
      return { valid: false, raw, normalizedUrl: '', error: 'Invalid host/port format' };
    }
    host = parts[0].trim();
    if (parts[1] !== undefined) {
      const parsedPort = Number(parts[1]);
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        return { valid: false, raw, normalizedUrl: '', error: 'Invalid port number' };
      }
      port = parsedPort;
    }
  }

  const params = new URLSearchParams(queryRaw);
  const rawTransport = params.get('transport')?.toLowerCase();
  let transport;
  if (scheme === 'turns') {
    if (rawTransport && rawTransport !== 'tcp' && rawTransport !== 'udp') {
      return {
        valid: false,
        raw,
        normalizedUrl: '',
        error: `Unsupported turns transport: ${rawTransport}`,
      };
    }
    transport = 'tls';
  } else if (rawTransport === 'tcp') {
    transport = 'tcp';
  } else if (!rawTransport || rawTransport === 'udp') {
    transport = 'udp';
  } else {
    return {
      valid: false,
      raw,
      normalizedUrl: '',
      error: `Unsupported turn transport: ${rawTransport}`,
    };
  }

  const transportQuery =
    scheme === 'turns'
      ? `transport=${rawTransport === 'udp' ? 'udp' : 'tcp'}`
      : `transport=${transport}`;

  return {
    valid: true,
    raw,
    normalizedUrl: `${scheme}:${host}:${port}?${transportQuery}`,
    scheme,
    host,
    port,
    transport,
  };
}

export function buildTurnUrlsFromHost(host, options) {
  const cleanHost = String(host ?? '').trim();
  if (!cleanHost) return [];
  const port = options?.port && options.port > 0 ? Math.floor(options.port) : 3478;
  const tlsPort = options?.tlsPort && options.tlsPort > 0 ? Math.floor(options.tlsPort) : 5349;
  const urls = [
    `turn:${cleanHost}:${port}?transport=udp`,
    `turn:${cleanHost}:${port}?transport=tcp`,
  ];
  if (options?.includeTls !== false) {
    urls.push(`turns:${cleanHost}:${tlsPort}?transport=tcp`);
  }
  return urls;
}

export function normalizeTurnServerUrls(rawUrls, options) {
  const includeTcpFallback = options?.includeTcpFallback !== false;
  const normalized = [];
  const invalidUrls = [];
  const seen = new Set();
  const transports = { udp: false, tcp: false, tls: false };

  for (const rawItem of rawUrls) {
    const trimmed = String(rawItem ?? '').trim();
    if (!trimmed) continue;
    const parsed = parseTurnUrl(trimmed);
    if (!parsed.valid || !parsed.transport || !parsed.host || !parsed.port) {
      invalidUrls.push(trimmed);
      continue;
    }

    const addUrl = (url, transport) => {
      if (!seen.has(url)) {
        seen.add(url);
        normalized.push(url);
      }
      transports[transport] = true;
    };

    addUrl(parsed.normalizedUrl, parsed.transport);

    if (
      includeTcpFallback &&
      parsed.scheme === 'turn' &&
      !/[?&]transport=/i.test(trimmed)
    ) {
      addUrl(`turn:${parsed.host}:${parsed.port}?transport=tcp`, 'tcp');
    }
  }

  return { normalizedUrls: normalized, invalidUrls, transports };
}

export function extractExpiryFromTurnUsername(username) {
  if (!username) return undefined;
  const match = /^(\d{10,13})(?::|$)/.exec(String(username).trim());
  if (!match) return undefined;
  const rawNum = Number(match[1]);
  if (!Number.isFinite(rawNum) || rawNum <= 0) return undefined;
  return match[1].length <= 10 ? rawNum * 1000 : rawNum;
}

export function parseTurnExpiryInput(raw) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return undefined;
    return raw < 1e12 ? raw * 1000 : raw;
  }
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  if (/^\d{10,13}$/.test(trimmed)) {
    const num = Number(trimmed);
    return trimmed.length <= 10 ? num * 1000 : num;
  }
  const parsedDate = Date.parse(trimmed);
  return Number.isFinite(parsedDate) ? parsedDate : undefined;
}

export function isIceConfigExpiringSoon(expiresAt, nowMs = Date.now(), bufferMs = 60000) {
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return false;
  }
  return expiresAt <= nowMs + Math.max(0, bufferMs);
}

export function validateTurnEntry(entry, nowMs = Date.now()) {
  const rawList = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
  const filtered = rawList.filter((u) => typeof u === 'string' && u.trim().length > 0);
  if (filtered.length === 0) {
    return {
      valid: false,
      reason: 'missing_urls',
      transports: { udp: false, tcp: false, tls: false },
      normalizedUrls: [],
      invalidUrls: [],
    };
  }

  const { normalizedUrls, invalidUrls, transports } = normalizeTurnServerUrls(filtered, {
    includeTcpFallback: true,
  });

  if (normalizedUrls.length === 0) {
    return {
      valid: false,
      reason: 'invalid_url',
      transports,
      normalizedUrls,
      invalidUrls,
    };
  }

  const username = typeof entry.username === 'string' ? entry.username.trim() : '';
  const credential = typeof entry.credential === 'string' ? entry.credential.trim() : '';
  const derivedExpiry =
    typeof entry.expiresAt === 'number' && Number.isFinite(entry.expiresAt)
      ? entry.expiresAt
      : extractExpiryFromTurnUsername(username);

  if (!username) {
    return {
      valid: false,
      reason: 'missing_username',
      expiresAt: derivedExpiry,
      transports,
      normalizedUrls,
      invalidUrls,
    };
  }

  if (!credential) {
    return {
      valid: false,
      reason: 'missing_credential',
      expiresAt: derivedExpiry,
      transports,
      normalizedUrls,
      invalidUrls,
    };
  }

  if (isIceConfigExpiringSoon(derivedExpiry, nowMs, 30_000)) {
    return {
      valid: false,
      reason: 'expired',
      expiresAt: derivedExpiry,
      transports,
      normalizedUrls,
      invalidUrls,
    };
  }

  return {
    valid: true,
    expiresAt: derivedExpiry,
    transports,
    normalizedUrls,
    invalidUrls,
  };
}

export function generateEphemeralTurnCredentials(params) {
  const safeSecret = String(params.sharedSecret || '').trim();
  const rawTtl = Number.isFinite(params.ttlSeconds) ? Number(params.ttlSeconds) : 3600;
  const ttlSeconds = Math.max(120, Math.min(86400, Math.floor(rawTtl)));
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const expirySec = nowSec + ttlSeconds;
  const cleanTag =
    (params.userTag || 'mastiloop')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 32) || 'mastiloop';
  const nonce = crypto.randomBytes(4).toString('hex');
  const username = `${expirySec}:${cleanTag}-${nonce}`;
  const credential = crypto.createHmac('sha1', safeSecret).update(username).digest('base64');

  return {
    username,
    credential,
    ttlSeconds,
    expiresAt: expirySec * 1000,
  };
}

function buildStunBindingPacket(txId) {
  const packet = Buffer.alloc(20);
  packet.writeUInt16BE(0x0001, 0);
  packet.writeUInt16BE(0x0000, 2);
  packet.writeUInt32BE(0x2112a442, 4);
  txId.copy(packet, 8, 0, 12);
  return packet;
}

export async function probeTurnEndpoint(rawUrl, timeoutMs = 2200) {
  const parsed = parseTurnUrl(rawUrl);
  if (!parsed.valid || !parsed.host || !parsed.port || !parsed.transport) {
    return {
      url: rawUrl,
      transport: 'udp',
      host: '',
      port: 0,
      reachable: false,
      error: parsed.error || 'Invalid TURN URL',
    };
  }

  const host = parsed.host.replace(/^\[|\]$/g, '');
  const port = parsed.port;
  const transport = parsed.transport;
  const started = Date.now();

  if (transport === 'udp') {
    return new Promise((resolve) => {
      const socket = dgram.createSocket('udp4');
      let settled = false;
      const txId = crypto.randomBytes(12);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          socket.close();
        } catch {
          // Ignore
        }
        resolve({
          url: parsed.normalizedUrl,
          transport,
          host,
          port,
          reachable: false,
          error: `UDP timeout after ${timeoutMs}ms`,
        });
      }, timeoutMs);
      timer.unref();

      socket.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          socket.close();
        } catch {
          // Ignore
        }
        resolve({
          url: parsed.normalizedUrl,
          transport,
          host,
          port,
          reachable: false,
          error: err.message,
        });
      });

      socket.on('message', (msg) => {
        if (settled) return;
        if (
          msg.length >= 20 &&
          msg.readUInt32BE(4) === 0x2112a442 &&
          msg.subarray(8, 20).equals(txId)
        ) {
          settled = true;
          clearTimeout(timer);
          try {
            socket.close();
          } catch {
            // Ignore
          }
          resolve({
            url: parsed.normalizedUrl,
            transport,
            host,
            port,
            reachable: true,
            latencyMs: Date.now() - started,
          });
        }
      });

      try {
        const packet = buildStunBindingPacket(txId);
        socket.send(packet, port, host);
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try {
            socket.close();
          } catch {
            // Ignore
          }
          resolve({
            url: parsed.normalizedUrl,
            transport,
            host,
            port,
            reachable: false,
            error: err instanceof Error ? err.message : 'UDP probe failed',
          });
        }
      }
    });
  }

  if (transport === 'tls') {
    return new Promise((resolve) => {
      let settled = false;
      const socket = tls.connect({
        host,
        port,
        servername: net.isIP(host) ? undefined : host,
        rejectUnauthorized: true,
      });

      const done = (reachable, error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        resolve({
          url: parsed.normalizedUrl,
          transport,
          host,
          port,
          reachable,
          latencyMs: reachable ? Date.now() - started : undefined,
          error,
        });
      };

      const timer = setTimeout(() => {
        done(false, `TLS timeout after ${timeoutMs}ms`);
      }, timeoutMs);
      timer.unref();

      socket.on('secureConnect', () => {
        done(true);
      });
      socket.on('error', (err) => {
        done(false, err.message);
      });
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const socket = net.connect({ host, port });

    const done = (reachable, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve({
        url: parsed.normalizedUrl,
        transport,
        host,
        port,
        reachable,
        latencyMs: reachable ? Date.now() - started : undefined,
        error,
      });
    };

    const timer = setTimeout(() => {
      done(false, `TCP timeout after ${timeoutMs}ms`);
    }, timeoutMs);
    timer.unref();

    socket.on('connect', () => {
      done(true);
    });
    socket.on('error', (err) => {
      done(false, err.message);
    });
  });
}

export function createTurnService(deps) {
  const probeFn = deps?.probeFn ?? probeTurnEndpoint;
  const fetchFn = deps?.fetchFn ?? fetch;
  const readEnv = () => deps?.env ?? process.env;

  let cachedIce = null;
  let cachedProbes = null;
  const ICE_CACHE_TTL_MS = 5 * 60 * 1000;
  const PROBE_CACHE_TTL_MS = 60 * 1000;

  async function collectConfiguredTurnEntries() {
    const env = readEnv();
    const entries = [];
    const errors = [];
    let sawExpired = false;
    let sawInvalidCreds = false;

    const rawTurnUrls = (env.TURN_URLS || env.VITE_TURN_URLS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const turnHost = (env.TURN_HOST || '').trim();
    const turnPort = Number(env.TURN_PORT || 3478);
    const turnTlsPort = Number(env.TURN_TLS_PORT || 5349);
    const combinedStaticUrls =
      rawTurnUrls.length > 0
        ? rawTurnUrls
        : turnHost
          ? buildTurnUrlsFromHost(turnHost, { port: turnPort, tlsPort: turnTlsPort, includeTls: true })
          : [];

    const sharedSecret = (env.TURN_SHARED_SECRET || '').trim();
    const ttlSeconds = Number(env.TURN_CREDENTIAL_TTL_SECONDS || 3600);

    if (combinedStaticUrls.length > 0) {
      if (sharedSecret) {
        const ephemeral = generateEphemeralTurnCredentials({
          sharedSecret,
          ttlSeconds,
          userTag: 'mastiloop',
        });
        entries.push({
          urls: combinedStaticUrls,
          username: ephemeral.username,
          credential: ephemeral.credential,
          expiresAt: ephemeral.expiresAt,
        });
      } else {
        const user = (env.TURN_USERNAME || env.VITE_TURN_USERNAME || '').trim();
        const cred = (env.TURN_CREDENTIAL || env.VITE_TURN_CREDENTIAL || '').trim();
        const explicitExpiry = parseTurnExpiryInput(env.TURN_CREDENTIAL_EXPIRES_AT);
        entries.push({
          urls: combinedStaticUrls,
          username: user,
          credential: cred,
          expiresAt: explicitExpiry,
        });
      }
    } else if (sharedSecret) {
      errors.push('TURN_SHARED_SECRET is set without TURN_HOST or TURN_URLS.');
    }

    const rawMeteredApp = (env.METERED_APP_NAME || '').trim();
    const meteredApp = rawMeteredApp
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .replace(/\.metered\.live$/i, '')
      .trim();
    const meteredKey = (env.METERED_API_KEY || '').trim();
    if (meteredApp && meteredKey) {
      try {
        const res = await fetchFn(
          `https://${encodeURIComponent(meteredApp)}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
          { signal: AbortSignal.timeout(3000) },
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            for (const item of data) {
              if (item && typeof item === 'object' && 'urls' in item) {
                const list = Array.isArray(item.urls) ? item.urls : [item.urls];
                if (list.some((u) => typeof u === 'string' && /^turns?:/i.test(u))) {
                  entries.push({
                    urls: item.urls,
                    username: item.username,
                    credential: item.credential,
                    expiresAt: Date.now() + 3600 * 1000,
                  });
                }
              }
            }
          }
        } else {
          errors.push(`Metered TURN credentials API returned HTTP ${res.status}.`);
        }
      } catch (err) {
        errors.push(
          `Metered TURN credentials API unreachable: ${err instanceof Error ? err.message : 'network error'}`,
        );
      }
    }

    const cfTokenId = (env.CLOUDFLARE_TURN_TOKEN_ID || '').trim();
    const cfApiToken = (env.CLOUDFLARE_TURN_API_TOKEN || '').trim();
    if (cfTokenId && cfApiToken) {
      try {
        const ttl = 3600;
        const res = await fetchFn(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTokenId)}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfApiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl }),
            signal: AbortSignal.timeout(3000),
          },
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.iceServers)) {
            for (const item of data.iceServers) {
              if (item && item.urls) {
                const list = Array.isArray(item.urls) ? item.urls : [item.urls];
                if (list.some((u) => typeof u === 'string' && /^turns?:/i.test(u))) {
                  entries.push({
                    urls: item.urls,
                    username: item.username,
                    credential: item.credential,
                    expiresAt: Date.now() + ttl * 1000,
                  });
                }
              }
            }
          }
        } else {
          errors.push(`Cloudflare TURN API returned HTTP ${res.status}.`);
        }
      } catch (err) {
        errors.push(
          `Cloudflare TURN API unreachable: ${err instanceof Error ? err.message : 'network error'}`,
        );
      }
    }

    const validEntries = [];
    for (const candidate of entries) {
      const check = validateTurnEntry(candidate);
      if (check.invalidUrls.length > 0) {
        errors.push(`Ignored invalid TURN URL(s): ${check.invalidUrls.join(', ')}`);
      }
      if (!check.valid) {
        if (check.reason === 'expired') {
          sawExpired = true;
          errors.push('Configured TURN credentials are expired.');
        } else if (check.reason === 'missing_username' || check.reason === 'missing_credential') {
          sawInvalidCreds = true;
          errors.push('Configured TURN server is missing username or credential.');
        } else if (check.reason === 'invalid_url') {
          errors.push('Configured TURN URLs are invalid.');
        }
        continue;
      }

      const norm = normalizeTurnServerUrls(check.normalizedUrls, { includeTcpFallback: true });
      validEntries.push({
        urls: norm.normalizedUrls.length === 1 ? norm.normalizedUrls[0] : norm.normalizedUrls,
        username: candidate.username?.trim(),
        credential: candidate.credential?.trim(),
        expiresAt: check.expiresAt,
      });
    }

    return { entries: validEntries, errors, sawExpired, sawInvalidCreds };
  }

  async function resolveIceServers(options) {
    const now = Date.now();
    const force = Boolean(options?.forceRefresh);
    const verify = Boolean(options?.verifyReachability);

    if (
      !force &&
      !verify &&
      cachedIce &&
      now - cachedIce.fetchedAt < ICE_CACHE_TTL_MS &&
      !isIceConfigExpiringSoon(cachedIce.expiresAt, now, 60_000)
    ) {
      return cachedIce;
    }

    const { entries, errors, sawExpired, sawInvalidCreds } = await collectConfiguredTurnEntries();
    const iceServers = [...DEFAULT_STUN_SERVERS];
    const transports = { udp: false, tcp: false, tls: false };
    const allTurnUrls = [];
    let earliestExpiry;

    for (const entry of entries) {
      iceServers.push({
        urls: entry.urls,
        username: entry.username,
        credential: entry.credential,
      });
      const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
      for (const u of list) {
        allTurnUrls.push(u);
        const parsed = parseTurnUrl(u);
        if (parsed.valid && parsed.transport) {
          transports[parsed.transport] = true;
        }
      }
      if (typeof entry.expiresAt === 'number') {
        earliestExpiry =
          earliestExpiry === undefined ? entry.expiresAt : Math.min(earliestExpiry, entry.expiresAt);
      }
    }

    const hasTurn = entries.length > 0;
    let probes = [];
    const uniqueTurnUrls = Array.from(new Set(allTurnUrls));

    if (hasTurn) {
      if (!force && !verify && cachedProbes && now - cachedProbes.checkedAt < PROBE_CACHE_TTL_MS) {
        probes = cachedProbes.probes;
      } else {
        probes = await Promise.all(uniqueTurnUrls.map((url) => probeFn(url, 2200)));
        cachedProbes = { checkedAt: Date.now(), probes };
      }
    }

    const reachableUrls = probes.filter((p) => p.reachable).map((p) => p.url);
    const unreachableUrls = probes.filter((p) => !p.reachable).map((p) => p.url);

    let turnStatus = 'unconfigured';
    if (hasTurn) {
      if (probes.length > 0 && reachableUrls.length === 0) {
        turnStatus = 'unreachable';
        errors.push('None of the configured TURN endpoints responded to reachability checks.');
      } else if (reachableUrls.length > 0) {
        turnStatus = 'verified';
      } else {
        turnStatus = 'configured';
      }
    } else if (sawExpired) {
      turnStatus = 'expired';
    } else if (sawInvalidCreds) {
      turnStatus = 'invalid_credentials';
    }

    const diagnostics = {
      status: turnStatus,
      hasTurn,
      hasValidCredentials: hasTurn,
      expiresAt: earliestExpiry,
      transports,
      reachableUrls,
      unreachableUrls,
      probes,
      errors,
      checkedAt: Date.now(),
    };

    const payload = {
      iceServers,
      hasTurn,
      expiresAt: earliestExpiry,
      turnStatus,
      diagnostics,
      fetchedAt: Date.now(),
    };

    cachedIce = payload;
    return payload;
  }

  return {
    resolveIceServers,
    clearCache: () => {
      cachedIce = null;
      cachedProbes = null;
    },
  };
}
