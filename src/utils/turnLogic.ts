export type TurnTransport = 'udp' | 'tcp' | 'tls';

export type TurnConfigurationStatus =
  | 'verified'
  | 'configured'
  | 'unconfigured'
  | 'invalid_credentials'
  | 'expired'
  | 'unreachable';

export interface ParsedTurnUrl {
  valid: boolean;
  raw: string;
  normalizedUrl: string;
  scheme?: 'turn' | 'turns';
  host?: string;
  port?: number;
  transport?: TurnTransport;
  error?: string;
}

export interface TurnIceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
  expiresAt?: number;
}

export interface TurnValidationResult {
  valid: boolean;
  reason?:
    | 'missing_urls'
    | 'invalid_url'
    | 'missing_username'
    | 'missing_credential'
    | 'expired';
  expiresAt?: number;
  transports: Record<TurnTransport, boolean>;
  normalizedUrls: string[];
  invalidUrls: string[];
}

export interface TurnProbeResult {
  url: string;
  transport: TurnTransport;
  host: string;
  port: number;
  reachable: boolean;
  latencyMs?: number;
  error?: string;
}

export interface TurnDiagnosticsReport {
  status: TurnConfigurationStatus;
  hasTurn: boolean;
  hasValidCredentials: boolean;
  expiresAt?: number;
  transports: Record<TurnTransport, boolean>;
  reachableUrls: string[];
  unreachableUrls: string[];
  probes: TurnProbeResult[];
  errors: string[];
  checkedAt: number;
}

export interface IceCandidateErrorRecord {
  url: string;
  errorCode: number;
  errorText: string;
  category:
    | 'invalid_credentials'
    | 'expired_credentials'
    | 'forbidden'
    | 'unreachable'
    | 'ice_error';
  at: number;
}

export const ICE_RETRY_LIMITS = {
  MAX_ICE_RECONNECT_ATTEMPTS: 3,
  ICE_RECONNECT_BASE_DELAY_MS: 1500,
  ICE_RECONNECT_MAX_DELAY_MS: 8000,
  ICE_CHECKING_TIMEOUT_MS: 10000,
  ICE_DISCONNECTED_GRACE_MS: 3500,
  MAX_RELAY_RECONNECT_ATTEMPTS: 4,
  RELAY_CONNECT_TIMEOUT_MS: 5000,
  RELAY_RECONNECT_BASE_DELAY_MS: 1000,
  RELAY_RECONNECT_MAX_DELAY_MS: 8000,
  TURN_CREDENTIAL_EXPIRY_BUFFER_MS: 60000,
} as const;

export function parseTurnUrl(rawInput: string): ParsedTurnUrl {
  const raw = rawInput.trim();
  if (!raw) {
    return { valid: false, raw: rawInput, normalizedUrl: '', error: 'Empty URL' };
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

  const scheme = match[1].toLowerCase() as 'turn' | 'turns';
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
  let transport: TurnTransport;
  if (scheme === 'turns') {
    if (rawTransport && rawTransport !== 'tcp' && rawTransport !== 'udp') {
      return { valid: false, raw, normalizedUrl: '', error: `Unsupported turns transport: ${rawTransport}` };
    }
    transport = 'tls';
  } else if (rawTransport === 'tcp') {
    transport = 'tcp';
  } else if (!rawTransport || rawTransport === 'udp') {
    transport = 'udp';
  } else {
    return { valid: false, raw, normalizedUrl: '', error: `Unsupported turn transport: ${rawTransport}` };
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

export function buildTurnUrlsFromHost(
  host: string,
  options?: { port?: number; tlsPort?: number; includeTls?: boolean },
): string[] {
  const cleanHost = host.trim();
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

export function normalizeTurnServerUrls(
  rawUrls: string[],
  options?: { includeTcpFallback?: boolean },
): {
  normalizedUrls: string[];
  invalidUrls: string[];
  transports: Record<TurnTransport, boolean>;
} {
  const includeTcpFallback = options?.includeTcpFallback !== false;
  const normalized: string[] = [];
  const invalidUrls: string[] = [];
  const seen = new Set<string>();
  const transports: Record<TurnTransport, boolean> = {
    udp: false,
    tcp: false,
    tls: false,
  };

  for (const rawItem of rawUrls) {
    const trimmed = rawItem.trim();
    if (!trimmed) continue;
    const parsed = parseTurnUrl(trimmed);
    if (!parsed.valid || !parsed.transport || !parsed.host || !parsed.port) {
      invalidUrls.push(trimmed);
      continue;
    }

    const addUrl = (url: string, transport: TurnTransport) => {
      if (!seen.has(url)) {
        seen.add(url);
        normalized.push(url);
      }
      transports[transport] = true;
    };

    addUrl(parsed.normalizedUrl, parsed.transport);

    // If caller passed a plain `turn:host:port` without ?transport=..., add TCP fallback too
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

export function extractExpiryFromTurnUsername(username?: string): number | undefined {
  if (!username) return undefined;
  const match = /^(\d{10,13})(?::|$)/.exec(username.trim());
  if (!match) return undefined;
  const rawNum = Number(match[1]);
  if (!Number.isFinite(rawNum) || rawNum <= 0) return undefined;
  return match[1].length <= 10 ? rawNum * 1000 : rawNum;
}

export function parseTurnExpiryInput(raw?: string | number | null): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return undefined;
    return raw < 1e12 ? raw * 1000 : raw;
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^\d{10,13}$/.test(trimmed)) {
    const num = Number(trimmed);
    return trimmed.length <= 10 ? num * 1000 : num;
  }
  const parsedDate = Date.parse(trimmed);
  return Number.isFinite(parsedDate) ? parsedDate : undefined;
}

export function isIceConfigExpiringSoon(
  expiresAt?: number,
  nowMs = Date.now(),
  bufferMs: number = ICE_RETRY_LIMITS.TURN_CREDENTIAL_EXPIRY_BUFFER_MS,
): boolean {
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return false;
  }
  return expiresAt <= nowMs + Math.max(0, bufferMs);
}

export function validateTurnEntry(
  entry: TurnIceServerEntry,
  nowMs = Date.now(),
): TurnValidationResult {
  const rawList = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
  const filtered = rawList.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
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

export function classifyIceCandidateError(event: {
  url?: string;
  errorCode?: number;
  errorText?: string;
}): IceCandidateErrorRecord {
  const code = typeof event.errorCode === 'number' ? event.errorCode : 0;
  const text = (event.errorText || '').trim();
  const url = (event.url || '').trim();

  let category: IceCandidateErrorRecord['category'] = 'ice_error';
  if (code === 401 || /unauthorized|wrong credential|authentication/i.test(text)) {
    category = 'invalid_credentials';
  } else if (code === 438 || /stale nonce|expired/i.test(text)) {
    category = 'expired_credentials';
  } else if (code === 403 || /forbidden/i.test(text)) {
    category = 'forbidden';
  } else if (
    code === 701 ||
    code === 408 ||
    /timed? ?out|unreachable|allocation|resolve|host/i.test(text)
  ) {
    category = 'unreachable';
  }

  return {
    url,
    errorCode: code,
    errorText: text,
    category,
    at: Date.now(),
  };
}

export function computeReconnectBackoffMs(
  attempt: number,
  baseMs: number = ICE_RETRY_LIMITS.RELAY_RECONNECT_BASE_DELAY_MS,
  maxMs: number = ICE_RETRY_LIMITS.RELAY_RECONNECT_MAX_DELAY_MS,
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const raw = baseMs * Math.pow(2, safeAttempt - 1);
  return Math.min(maxMs, Math.max(baseMs, Math.round(raw)));
}

export function canRetryConnection(attempt: number, maxAttempts: number): boolean {
  return attempt < maxAttempts;
}

export function formatTurnAndRelayErrorMessage(params: {
  turnReport?: TurnDiagnosticsReport | null;
  candidateErrors?: IceCandidateErrorRecord[];
  iceAttemptsExhausted?: boolean;
  relayExhausted?: boolean;
  relayWsOpen?: boolean;
  wsSupported?: boolean;
}): string {
  const errors = params.candidateErrors ?? [];
  const report = params.turnReport;

  if (
    report?.status === 'expired' ||
    errors.some((e) => e.category === 'expired_credentials')
  ) {
    return 'TURN relay credentials expired. Tap Retry connection to fetch fresh credentials.';
  }

  if (
    report?.status === 'invalid_credentials' ||
    errors.some((e) => e.category === 'invalid_credentials' || e.category === 'forbidden')
  ) {
    return 'TURN server rejected the relay username or password. Verify your server TURN credentials.';
  }

  if (report?.status === 'unreachable') {
    return 'Configured TURN server is unreachable over UDP, TCP, and TLS. Check TURN firewall ports (3478/5349) or tap Retry connection.';
  }

  if (
    report?.hasTurn &&
    errors.some((e) => e.category === 'unreachable' && /turns?:/i.test(e.url))
  ) {
    return 'TURN server could not allocate a media relay from this network (UDP/TCP/TLS may be blocked). Tap Retry connection or switch networks.';
  }

  if (
    params.wsSupported === false &&
    (!report || report.status === 'unconfigured' || !report.hasTurn)
  ) {
    return 'Unable to connect across different networks: no TURN server is configured on this deployment.';
  }

  if ((!report || report.status === 'unconfigured' || !report.hasTurn) && params.relayExhausted) {
    return 'Unable to connect across different networks: no TURN server is configured and the server media relay could not connect after multiple attempts.';
  }

  if (params.relayExhausted && !params.relayWsOpen && params.wsSupported !== false) {
    return 'Server media relay failed to connect after multiple attempts. Check your connection and tap Retry connection.';
  }

  if (params.iceAttemptsExhausted) {
    return 'Media connection failed after repeated ICE recovery attempts across your network. Tap Retry connection to try again.';
  }

  return 'Could not establish call media across your network. Tap Retry connection to try again.';
}
