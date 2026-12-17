import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === flag && args[i + 1]) return args[i + 1];
    if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1);
  }
  return undefined;
}

const cliPort = Number(readCliArg('--port'));
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : Number(process.env.PORT || 3000);
const HOST = readCliArg('--host') || process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const CHANNEL_ID_PATTERN = /^[a-zA-Z0-9:_-]{2,128}$/;
const MAX_PARTICIPANTS_PER_CHANNEL = 16;

interface CallParticipantRecord {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  handRaised: boolean;
  isHost: boolean;
}

interface ClientSocketMeta {
  clientId: string;
  channelId: string | null;
}

function sanitizeText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

function isValidChannelId(value: unknown): value is string {
  return typeof value === 'string' && CHANNEL_ID_PATTERN.test(value);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Server-authoritative call channels & paused room locks
  const channels = new Map<string, Map<string, CallParticipantRecord>>();
  const pausedChannels = new Set<string>();
  const sockets = new Map<string, WebSocket>();
  const socketMeta = new WeakMap<WebSocket, ClientSocketMeta>();

  // Cross-network WSS audio fallback relay channels (used only if direct WebRTC ICE fails)
  const relayChannels = new Map<string, Set<WebSocket>>();
  const socketRelayChannel = new WeakMap<WebSocket, string>();

  function leaveRelayChannel(ws: WebSocket) {
    const channelId = socketRelayChannel.get(ws);
    if (!channelId) return;
    socketRelayChannel.delete(ws);
    const members = relayChannels.get(channelId);
    if (!members) return;
    members.delete(ws);
    if (members.size === 0) {
      relayChannels.delete(channelId);
    } else {
      for (const peerWs of members) {
        sendJson(peerWs, {
          type: 'call:relay-peers',
          channelId,
          count: members.size,
        });
      }
    }
  }

  function sendJson(ws: WebSocket, payload: unknown) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastToChannel(channelId: string, payload: unknown, excludeId?: string) {
    const members = channels.get(channelId);
    if (!members) return;
    for (const memberId of members.keys()) {
      if (excludeId && memberId === excludeId) continue;
      const peerWs = sockets.get(memberId);
      if (peerWs) {
        sendJson(peerWs, payload);
      }
    }
  }

  function removeClientFromCurrentChannel(ws: WebSocket) {
    const meta = socketMeta.get(ws);
    if (!meta || !meta.channelId) return;
    const channelId = meta.channelId;
    const members = channels.get(channelId);
    if (members && members.has(meta.clientId)) {
      members.delete(meta.clientId);
      broadcastToChannel(channelId, {
        type: 'call:left',
        channelId,
        participantId: meta.clientId,
      });
      if (members.size === 0) {
        channels.delete(channelId);
        pausedChannels.delete(channelId);
      }
    }
    meta.channelId = null;
  }

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.ping();
        } catch {
          // Ignore transient ping errors on closing sockets
        }
      }
    }
  }, 25000);
  heartbeatInterval.unref();

  wss.on('connection', (ws: WebSocket) => {
    const clientId = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    sockets.set(clientId, ws);
    socketMeta.set(ws, { clientId, channelId: null });

    sendJson(ws, { type: 'session:ready', clientId });

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawData.toString());
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'call:error', message: 'Invalid signaling message.' });
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const type = msg.type;

      if (type === 'call:ping') {
        sendJson(ws, { type: 'call:pong', ts: Date.now() });
        return;
      }

      if (type === 'call:join') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) {
          sendJson(ws, { type: 'call:error', message: 'Invalid call channel.' });
          return;
        }

        const pInput = (msg.participant ?? {}) as Record<string, unknown>;
        const isHost = Boolean(pInput.isHost);

        if (pausedChannels.has(channelId) && !isHost) {
          sendJson(ws, {
            type: 'call:error',
            message: 'New entries to this room call are currently paused by the host.',
          });
          return;
        }

        if (meta.channelId && meta.channelId !== channelId) {
          removeClientFromCurrentChannel(ws);
        }

        let members = channels.get(channelId);
        if (!members) {
          members = new Map();
          channels.set(channelId, members);
        }

        if (!members.has(meta.clientId) && members.size >= MAX_PARTICIPANTS_PER_CHANNEL) {
          sendJson(ws, {
            type: 'call:error',
            message: 'This call room is currently full.',
          });
          return;
        }

        const record: CallParticipantRecord = {
          id: meta.clientId,
          name: sanitizeText(pInput.name, 'Guest', 32),
          initials: sanitizeText(pInput.initials, 'GU', 2).toUpperCase(),
          avatarColor: sanitizeText(pInput.avatarColor, '#6C4CF1', 16),
          audioEnabled: Boolean(pInput.audioEnabled),
          videoEnabled: Boolean(pInput.videoEnabled),
          handRaised: Boolean(pInput.handRaised),
          isHost,
        };

        members.set(meta.clientId, record);
        meta.channelId = channelId;

        sendJson(ws, {
          type: 'call:state',
          channelId,
          selfId: meta.clientId,
          paused: pausedChannels.has(channelId),
          participants: Array.from(members.values()),
        });

        broadcastToChannel(
          channelId,
          {
            type: 'call:joined',
            channelId,
            participant: record,
          },
          meta.clientId,
        );
        return;
      }

      if (type === 'call:leave') {
        removeClientFromCurrentChannel(ws);
        return;
      }

      if (type === 'call:media') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId) || meta.channelId !== channelId) return;
        const members = channels.get(channelId);
        const existing = members?.get(meta.clientId);
        if (!existing) return;

        existing.audioEnabled = Boolean(msg.audioEnabled);
        existing.videoEnabled = Boolean(msg.videoEnabled);
        existing.handRaised = Boolean(msg.handRaised);

        broadcastToChannel(channelId, {
          type: 'call:media',
          channelId,
          participantId: meta.clientId,
          audioEnabled: existing.audioEnabled,
          videoEnabled: existing.videoEnabled,
          handRaised: existing.handRaised,
        });
        return;
      }

      if (type === 'call:signal') {
        const channelId = msg.channelId;
        const targetId = msg.targetId;
        if (!isValidChannelId(channelId) || meta.channelId !== channelId) return;
        if (typeof targetId !== 'string') return;

        const members = channels.get(channelId);
        if (!members || !members.has(targetId)) return;

        const targetWs = sockets.get(targetId);
        if (targetWs) {
          sendJson(targetWs, {
            type: 'call:signal',
            channelId,
            fromId: meta.clientId,
            signal: msg.signal,
          });
        }
        return;
      }

      if (type === 'call:ring') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) return;
        const mode = msg.mode === 'video' ? 'video' : 'voice';
        const callerName = sanitizeText(msg.callerName, 'Friend', 32);
        const callerInitials = sanitizeText(msg.callerInitials, 'FR', 2).toUpperCase();
        const callerColor = sanitizeText(msg.callerColor, '#6C4CF1', 16);

        for (const [peerId, peerWs] of sockets.entries()) {
          if (peerId === meta.clientId) continue;
          sendJson(peerWs, {
            type: 'call:incoming',
            channelId,
            mode,
            callerName,
            callerInitials,
            callerColor,
          });
        }
        return;
      }

      if (type === 'call:decline') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) return;
        const byName = sanitizeText(msg.byName, 'Friend', 32);
        broadcastToChannel(
          channelId,
          {
            type: 'call:declined',
            channelId,
            byName,
          },
          meta.clientId,
        );
        return;
      }

      if (type === 'call:moderate') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId) || meta.channelId !== channelId) return;
        const members = channels.get(channelId);
        const actor = members?.get(meta.clientId);
        if (!members || !actor) return;

        const action = msg.action;
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : undefined;

        if (action === 'toggle-pause') {
          if (pausedChannels.has(channelId)) {
            pausedChannels.delete(channelId);
          } else {
            pausedChannels.add(channelId);
          }
          broadcastToChannel(channelId, {
            type: 'call:moderated',
            channelId,
            action: 'toggle-pause',
            paused: pausedChannels.has(channelId),
          });
        } else if (action === 'mute-participant' && targetId) {
          const target = members.get(targetId);
          if (target) {
            target.audioEnabled = false;
            target.handRaised = false;
            broadcastToChannel(channelId, {
              type: 'call:media',
              channelId,
              participantId: targetId,
              audioEnabled: false,
              videoEnabled: target.videoEnabled,
              handRaised: false,
            });
            const targetWs = sockets.get(targetId);
            if (targetWs) {
              sendJson(targetWs, {
                type: 'call:moderated',
                channelId,
                action: 'mute-participant',
                targetId,
              });
            }
          }
        } else if (action === 'remove-participant' && targetId && targetId !== meta.clientId) {
          const targetWs = sockets.get(targetId);
          members.delete(targetId);
          broadcastToChannel(channelId, {
            type: 'call:left',
            channelId,
            participantId: targetId,
          });
          if (targetWs) {
            const targetMeta = socketMeta.get(targetWs);
            if (targetMeta) targetMeta.channelId = null;
            sendJson(targetWs, {
              type: 'call:moderated',
              channelId,
              action: 'remove-participant',
              targetId,
            });
          }
        }
      }

      if (type === 'call:relay-join') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) return;
        const prevChannel = socketRelayChannel.get(ws);
        if (prevChannel && prevChannel !== channelId) {
          leaveRelayChannel(ws);
        }
        let members = relayChannels.get(channelId);
        if (!members) {
          members = new Set();
          relayChannels.set(channelId, members);
        }
        if (members.size < MAX_PARTICIPANTS_PER_CHANNEL || members.has(ws)) {
          members.add(ws);
          socketRelayChannel.set(ws, channelId);
          for (const peerWs of members) {
            sendJson(peerWs, {
              type: 'call:relay-peers',
              channelId,
              count: members.size,
            });
          }
        }
        return;
      }

      if (type === 'call:relay-leave') {
        leaveRelayChannel(ws);
        return;
      }

      if (type === 'call:audio-frame') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) return;
        if (socketRelayChannel.get(ws) !== channelId) return;
        const pcm = typeof msg.pcm === 'string' ? msg.pcm : '';
        if (!pcm || pcm.length > 32768) return;
        const sampleRate =
          typeof msg.sampleRate === 'number' &&
          msg.sampleRate >= 8000 &&
          msg.sampleRate <= 48000
            ? Math.round(msg.sampleRate)
            : 16000;
        const fromId = sanitizeText(msg.fromId, meta.clientId, 128);
        const members = relayChannels.get(channelId);
        if (!members) return;
        for (const peerWs of members) {
          if (peerWs === ws) continue;
          sendJson(peerWs, {
            type: 'call:audio-frame',
            channelId,
            fromId,
            sampleRate,
            pcm,
          });
        }
        return;
      }

      if (type === 'call:video-frame') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) return;
        if (socketRelayChannel.get(ws) !== channelId) return;
        const rawFrame = typeof msg.frame === 'string' ? msg.frame : '';
        const isStopMarker = rawFrame === '';
        const isValidDataImage =
          rawFrame.length <= 98304 &&
          (rawFrame.startsWith('data:image/jpeg;base64,') ||
            rawFrame.startsWith('data:image/webp;base64,'));
        if (!isStopMarker && !isValidDataImage) return;
        const fromId = sanitizeText(msg.fromId, meta.clientId, 128);
        const members = relayChannels.get(channelId);
        if (!members) return;
        for (const peerWs of members) {
          if (peerWs === ws) continue;
          sendJson(peerWs, {
            type: 'call:video-frame',
            channelId,
            fromId,
            frame: rawFrame,
          });
        }
        return;
      }
    });

    ws.on('close', () => {
      leaveRelayChannel(ws);
      removeClientFromCurrentChannel(ws);
      sockets.delete(clientId);
    });
  });

  interface CachedIceResponse {
    iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
    hasTurn: boolean;
    fetchedAt: number;
  }

  let cachedIce: CachedIceResponse | null = null;
  const ICE_CACHE_TTL_MS = 10 * 60 * 1000;

  async function resolveIceServers(): Promise<CachedIceResponse> {
    if (cachedIce && Date.now() - cachedIce.fetchedAt < ICE_CACHE_TTL_MS) {
      return cachedIce;
    }

    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];
    let hasTurn = false;

    const rawTurnUrls = (process.env.TURN_URLS || process.env.VITE_TURN_URLS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (rawTurnUrls.length > 0) {
      const staticEntry: { urls: string | string[]; username?: string; credential?: string } = {
        urls: rawTurnUrls.length === 1 ? rawTurnUrls[0] : rawTurnUrls,
      };
      const user = (process.env.TURN_USERNAME || process.env.VITE_TURN_USERNAME || '').trim();
      const cred = (process.env.TURN_CREDENTIAL || process.env.VITE_TURN_CREDENTIAL || '').trim();
      if (user) staticEntry.username = user;
      if (cred) staticEntry.credential = cred;
      iceServers.push(staticEntry);
      if (rawTurnUrls.some((u) => u.startsWith('turn:') || u.startsWith('turns:'))) {
        hasTurn = true;
      }
    }

    const meteredApp = (process.env.METERED_APP_NAME || '').trim();
    const meteredKey = (process.env.METERED_API_KEY || '').trim();
    if (meteredApp && meteredKey) {
      try {
        const res = await fetch(
          `https://${encodeURIComponent(meteredApp)}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
          { signal: AbortSignal.timeout(2500) },
        );
        if (res.ok) {
          const data = (await res.json()) as unknown;
          if (Array.isArray(data)) {
            for (const item of data) {
              if (item && typeof item === 'object' && 'urls' in item) {
                const entry = item as { urls: string | string[]; username?: string; credential?: string };
                iceServers.push(entry);
                const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
                if (list.some((u) => typeof u === 'string' && (u.startsWith('turn:') || u.startsWith('turns:')))) {
                  hasTurn = true;
                }
              }
            }
          }
        }
      } catch {
        // Non-fatal fallback if Metered API is unreachable
      }
    }

    const cfTokenId = (process.env.CLOUDFLARE_TURN_TOKEN_ID || '').trim();
    const cfApiToken = (process.env.CLOUDFLARE_TURN_API_TOKEN || '').trim();
    if (cfTokenId && cfApiToken) {
      try {
        const res = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTokenId)}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfApiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl: 86400 }),
            signal: AbortSignal.timeout(2500),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { iceServers?: Array<{ urls: string | string[]; username?: string; credential?: string }> };
          if (Array.isArray(data.iceServers)) {
            for (const entry of data.iceServers) {
              if (entry && entry.urls) {
                iceServers.push(entry);
                const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
                if (list.some((u) => typeof u === 'string' && (u.startsWith('turn:') || u.startsWith('turns:')))) {
                  hasTurn = true;
                }
              }
            }
          }
        }
      } catch {
        // Non-fatal fallback if Cloudflare TURN API is unreachable
      }
    }

    cachedIce = { iceServers, hasTurn, fetchedAt: Date.now() };
    return cachedIce;
  }

  app.get('/api/ice-servers', async (_req, res) => {
    const payload = await resolveIceServers();
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeChannels: channels.size, activeRelays: relayChannels.size });
  });

  app.get('/api/calls/channels/:channelId', (req, res) => {
    const { channelId } = req.params;
    if (!isValidChannelId(channelId)) {
      res.status(400).json({ error: 'Invalid channel ID' });
      return;
    }
    const members = channels.get(channelId);
    res.json({
      channelId,
      paused: pausedChannels.has(channelId),
      participants: members ? Array.from(members.values()) : [],
    });
  });

  let viteServer: {
    middlewares: express.RequestHandler;
    close: () => Promise<void>;
  } | null = null;
  let viteInitError: unknown = null;

  if (!IS_PROD) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const viteReadyPromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          ...(disableHmr ? { hmr: false, ws: false, watch: null } : {}),
        },
        appType: 'spa',
      });
      viteServer = vite;
      return vite;
    })().catch((err) => {
      viteInitError = err;
      console.error('Failed to initialize Vite dev middleware:', err);
      setTimeout(() => process.exit(1), 50).unref();
      return null;
    });

    app.use(async (req, res, next) => {
      if (viteServer) {
        viteServer.middlewares(req, res, next);
        return;
      }
      const vite = await viteReadyPromise;
      if (vite) {
        vite.middlewares(req, res, next);
        return;
      }
      if (!res.headersSent) {
        res.status(500).send('Dev middleware failed to initialize.');
      } else {
        next(viteInitError);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;

    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 250);
    forceExitTimer.unref();

    clearInterval(heartbeatInterval);

    for (const client of wss.clients) {
      client.terminate();
    }
    wss.close();

    if (viteServer) {
      void viteServer.close().catch(() => {
        // Ignore Vite close errors during shutdown
      });
    }

    server.closeAllConnections?.();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGHUP', shutdown);

  server.on('error', (err) => {
    console.error('MastiLoop server error:', err);
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    console.log(`MastiLoop server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MastiLoop server:', err);
  process.exit(1);
});
