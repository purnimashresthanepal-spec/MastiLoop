import crypto from 'node:crypto';
import dgram from 'node:dgram';
import net from 'node:net';
import tls from 'node:tls';
import {
  buildTurnUrlsFromHost,
  isIceConfigExpiringSoon,
  normalizeTurnServerUrls,
  parseTurnExpiryInput,
  parseTurnUrl,
  validateTurnEntry,
  type TurnConfigurationStatus,
  type TurnDiagnosticsReport,
  type TurnIceServerEntry,
  type TurnProbeResult,
  type TurnTransport,
} from '../utils/turnLogic.ts';

export interface IceServerResponsePayload {
  iceServers: Array<{
    urls: string | string[];
    username?: string;
    credential?: string;
  }>;
  hasTurn: boolean;
  expiresAt?: number;
  turnStatus: TurnConfigurationStatus;
  diagnostics: TurnDiagnosticsReport;
  fetchedAt: number;
}

const DEFAULT_STUN_SERVERS: Array<{ urls: string }> = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export function generateEphemeralTurnCredentials(params: {
  sharedSecret: string;
  userTag?: string;
  ttlSeconds?: number;
  nowMs?: number;
}): {
  username: string;
  credential: string;
  ttlSeconds: number;
  expiresAt: number;
} {
  const safeSecret = params.sharedSecret.trim();
  const rawTtl = Number.isFinite(params.ttlSeconds) ? Number(params.ttlSeconds) : 3600;
  const ttlSeconds = Math.max(120, Math.min(86400, Math.floor(rawTtl)));
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const expirySec = nowSec + ttlSeconds;
  const cleanTag = (params.userTag || 'mastiloop')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32) || 'mastiloop';
  const nonce = crypto.randomBytes(4).toString('hex');
  const username = `${expirySec}:${cleanTag}-${nonce}`;
  const credential = crypto
    .createHmac('sha1', safeSecret)
    .update(username)
    .digest('base64');

  return {
    username,
    credential,
    ttlSeconds,
    expiresAt: expirySec * 1000,
  };
}

function buildStunBindingPacket(txId: Buffer): Buffer {
  // RFC 5389 Binding Request (0x0001), payload len 0, magic cookie 0x2112A442, 12-byte txId
  const packet = Buffer.alloc(20);
  packet.writeUInt16BE(0x0001, 0);
  packet.writeUInt16BE(0x0000, 2);
  packet.writeUInt32BE(0x2112a442, 4);
  txId.copy(packet, 8, 0, 12);
  return packet;
}

export async function probeTurnEndpoint(
  rawUrl: string,
  timeoutMs = 2200,
): Promise<TurnProbeResult> {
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
          // Ignore socket close error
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

      const done = (reachable: boolean, error?: string) => {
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

    const done = (reachable: boolean, error?: string) => {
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

export function createTurnService(deps?: {
  probeFn?: (url: string, timeoutMs?: number) => Promise<TurnProbeResult>;
  fetchFn?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}) {
  const probeFn = deps?.probeFn ?? probeTurnEndpoint;
  const fetchFn = deps?.fetchFn ?? fetch;
  const readEnv = () => deps?.env ?? process.env;

  let cachedIce: IceServerResponsePayload | null = null;
  let cachedProbes: { checkedAt: number; probes: TurnProbeResult[] } | null = null;
  const ICE_CACHE_TTL_MS = 5 * 60 * 1000;
  const PROBE_CACHE_TTL_MS = 60 * 1000;

  async function collectConfiguredTurnEntries(): Promise<{
    entries: TurnIceServerEntry[];
    errors: string[];
    sawExpired: boolean;
    sawInvalidCreds: boolean;
  }> {
    const env = readEnv();
    const entries: TurnIceServerEntry[] = [];
    const errors: string[] = [];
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

    const meteredApp = (env.METERED_APP_NAME || '').trim();
    const meteredKey = (env.METERED_API_KEY || '').trim();
    if (meteredApp && meteredKey) {
      try {
        const res = await fetchFn(
          `https://${encodeURIComponent(meteredApp)}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
          { signal: AbortSignal.timeout(3000) },
        );
        if (res.ok) {
          const data = (await res.json()) as unknown;
          if (Array.isArray(data)) {
            for (const item of data) {
              if (item && typeof item === 'object' && 'urls' in item) {
                const rawItem = item as { urls: string | string[]; username?: string; credential?: string };
                const list = Array.isArray(rawItem.urls) ? rawItem.urls : [rawItem.urls];
                if (list.some((u) => typeof u === 'string' && /^turns?:/i.test(u))) {
                  entries.push({
                    urls: rawItem.urls,
                    username: rawItem.username,
                    credential: rawItem.credential,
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
          const data = (await res.json()) as {
            iceServers?: Array<{ urls: string | string[]; username?: string; credential?: string }>;
          };
          if (Array.isArray(data.iceServers)) {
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

    const validEntries: TurnIceServerEntry[] = [];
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

  async function resolveIceServers(options?: {
    forceRefresh?: boolean;
    verifyReachability?: boolean;
  }): Promise<IceServerResponsePayload> {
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
    const iceServers: IceServerResponsePayload['iceServers'] = [...DEFAULT_STUN_SERVERS];
    const transports: Record<TurnTransport, boolean> = { udp: false, tcp: false, tls: false };
    const allTurnUrls: string[] = [];
    let earliestExpiry: number | undefined;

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
    let probes: TurnProbeResult[] = [];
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

    let turnStatus: TurnConfigurationStatus = 'unconfigured';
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

    const diagnostics: TurnDiagnosticsReport = {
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

    const payload: IceServerResponsePayload = {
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
