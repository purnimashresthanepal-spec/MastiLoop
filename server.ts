import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';
import { createTurnService } from './src/server/turnServer.ts';
import { handleUploadRequest } from './src/server/mediaUploadCore.mjs';
import { handlePhotoAiRequest } from './src/server/photoAiCore.mjs';
import { generateServerVapidKeys, handlePushRequest } from './src/server/webPushCore.mjs';
import {
  handleSharePreviewRequest,
  isSocialCrawlerUserAgent,
} from './src/server/sharePreviewCore.mjs';
import lyricsHandler from './api/lyrics.mjs';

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

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const MAX_SIGNAL_PAYLOAD_CHARS = 32_768;

function sanitizeText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed : fallback;
}

function isValidChannelId(value: unknown): value is string {
  return typeof value === 'string' && CHANNEL_ID_PATTERN.test(value);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
    );
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  let firebaseApiKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  let firebaseProjectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  let firestoreDatabaseId = (process.env.FIRESTORE_DATABASE_ID || process.env.VITE_FIRESTORE_DATABASE_ID || '').trim();
  if (!firebaseApiKey || !firebaseProjectId || !firestoreDatabaseId) {
    try {
      const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
      const cfgJson = JSON.parse(cfgRaw) as {
        apiKey?: unknown;
        projectId?: unknown;
        firestoreDatabaseId?: unknown;
      };
      if (!firebaseApiKey && typeof cfgJson.apiKey === 'string') {
        firebaseApiKey = cfgJson.apiKey.trim();
      }
      if (!firebaseProjectId && typeof cfgJson.projectId === 'string') {
        firebaseProjectId = cfgJson.projectId.trim();
      }
      if (!firestoreDatabaseId && typeof cfgJson.firestoreDatabaseId === 'string') {
        firestoreDatabaseId = cfgJson.firestoreDatabaseId.trim();
      }
    } catch {
      // Keep env values if config file is unavailable
    }
  }

  // Scoped higher body limit solely for authenticated image uploads (keeps global JSON limit at 64kb).
  app.use('/api/upload', express.json({ limit: '6mb' }));
  app.all('/api/upload', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await handleUploadRequest({
        method: req.method,
        headers: req.headers,
        body: req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {},
        env: process.env,
        firebaseApiKey,
      });
      if (result.json === null) {
        res.status(result.status).end();
        return;
      }
      res.status(result.status).json(result.json);
    } catch {
      res.status(500).json({ error: 'Could not process photo upload right now.' });
    }
  });

  app.use('/api/photo-ai', express.json({ limit: '4mb' }));
  app.post('/api/photo-ai', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await handlePhotoAiRequest({
        method: req.method,
        headers: req.headers,
        body: req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {},
        env: process.env,
        firebaseApiKey,
      });
      const status = typeof result.status === 'number' ? result.status : 200;
      res.status(status).json(result.json);
    } catch {
      res.status(500).json({ error: 'Could not run AI editing right now.' });
    }
  });

  app.use(express.json({ limit: '64kb' }));

  const pushEnv: Record<string, string | undefined> = { ...process.env };
  const hasEnvVapid = Boolean(
    (pushEnv.VAPID_PUBLIC_KEY || pushEnv.VITE_VAPID_PUBLIC_KEY || '').trim() &&
      (pushEnv.VAPID_PRIVATE_KEY || '').trim(),
  );
  if (!hasEnvVapid) {
    const vapidFilePath = path.resolve(__dirname, '.data', 'vapid-keys.json');
    try {
      const savedRaw = fs.readFileSync(vapidFilePath, 'utf8');
      const saved = JSON.parse(savedRaw) as {
        publicKey?: unknown;
        privateKey?: unknown;
        subject?: unknown;
      };
      if (
        typeof saved.publicKey === 'string' &&
        saved.publicKey.trim() &&
        typeof saved.privateKey === 'string' &&
        saved.privateKey.trim()
      ) {
        pushEnv.VAPID_PUBLIC_KEY = saved.publicKey.trim();
        pushEnv.VAPID_PRIVATE_KEY = saved.privateKey.trim();
        if (!pushEnv.VAPID_SUBJECT && typeof saved.subject === 'string' && saved.subject.trim()) {
          pushEnv.VAPID_SUBJECT = saved.subject.trim();
        }
      }
    } catch {
      try {
        const generated = generateServerVapidKeys();
        const subject = pushEnv.VAPID_SUBJECT || 'mailto:support@mastiloop.app';
        fs.mkdirSync(path.dirname(vapidFilePath), { recursive: true, mode: 0o700 });
        fs.writeFileSync(
          vapidFilePath,
          JSON.stringify(
            {
              publicKey: generated.publicKey,
              privateKey: generated.privateKey,
              subject,
            },
            null,
            2,
          ),
          { encoding: 'utf8', mode: 0o600 },
        );
        pushEnv.VAPID_PUBLIC_KEY = generated.publicKey;
        pushEnv.VAPID_PRIVATE_KEY = generated.privateKey;
        pushEnv.VAPID_SUBJECT = subject;
      } catch {
        // Leave unset if filesystem is read-only; env vars can still configure VAPID
      }
    }
  }

  app.all('/api/push', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await handlePushRequest({
        method: req.method,
        headers: req.headers,
        body: req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {},
        env: pushEnv,
        firebaseApiKey,
        projectId: firebaseProjectId,
        databaseId: firestoreDatabaseId,
      });
      const status = typeof result.status === 'number' ? result.status : 200;
      if (result.json === null) {
        res.status(status).end();
        return;
      }
      res.status(status).json(result.json);
    } catch {
      res.status(500).json({ error: 'Could not send push notification right now.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 128 * 1024 });
  const MAX_WS_CONNECTIONS_PER_IP = 20;
  const wsConnectionsByIp = new Map<string, number>();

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

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const rawForwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (typeof rawForwarded === 'string' ? rawForwarded.split(',')[0].trim() : '') ||
      req.socket?.remoteAddress ||
      'unknown';
    const currentIpCount = wsConnectionsByIp.get(clientIp) || 0;
    if (currentIpCount >= MAX_WS_CONNECTIONS_PER_IP) {
      ws.close(1013, 'Too many active connections.');
      return;
    }
    wsConnectionsByIp.set(clientIp, currentIpCount + 1);

    const clientId = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    sockets.set(clientId, ws);
    socketMeta.set(ws, { clientId, channelId: null });

    const rateState = {
      sigTimestamps: [] as number[],
      mediaTimestamps: [] as number[],
      lastRingMs: 0,
    };

    const allowWindow = (bucket: number[], limit: number, windowMs: number, now: number) => {
      while (bucket.length > 0 && now - bucket[0] > windowMs) {
        bucket.shift();
      }
      if (bucket.length >= limit) return false;
      bucket.push(now);
      return true;
    };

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
      const now = Date.now();
      const isMediaFrame = type === 'call:audio-frame' || type === 'call:video-frame';
      if (isMediaFrame) {
        if (!allowWindow(rateState.mediaTimestamps, 120, 1000, now)) return;
      } else if (type === 'call:ring') {
        if (now - rateState.lastRingMs < 2000) {
          sendJson(ws, { type: 'call:error', message: 'Please wait before ringing again.' });
          return;
        }
        rateState.lastRingMs = now;
      } else if (!allowWindow(rateState.sigTimestamps, 30, 5000, now)) {
        sendJson(ws, { type: 'call:error', message: 'Too many requests. Slow down slightly.' });
        return;
      }

      if (type === 'call:ping') {
        sendJson(ws, { type: 'call:pong', ts: now });
        return;
      }

      if (type === 'call:join') {
        const channelId = msg.channelId;
        if (!isValidChannelId(channelId)) {
          sendJson(ws, { type: 'call:error', message: 'Invalid call channel.' });
          return;
        }

        const pInput = (msg.participant ?? {}) as Record<string, unknown>;
        const existingChannel = channels.get(channelId);
        const existingMember = existingChannel?.get(meta.clientId);
        const hasOtherHost = existingChannel
          ? Array.from(existingChannel.values()).some(
              (m) => m.isHost && m.id !== meta.clientId,
            )
          : false;
        const isHost = existingMember
          ? existingMember.isHost
          : Boolean(pInput.isHost && !hasOtherHost);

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

        const effectiveHost =
          existingMember?.isHost || (!hasOtherHost && (members.size === 0 || isHost));

        const record: CallParticipantRecord = {
          id: meta.clientId,
          name: sanitizeText(pInput.name, 'Guest', 32),
          initials: sanitizeText(pInput.initials, 'GU', 2).toUpperCase(),
          avatarColor: sanitizeHexColor(pInput.avatarColor, '#6C4CF1'),
          audioEnabled: Boolean(pInput.audioEnabled),
          videoEnabled: Boolean(pInput.videoEnabled),
          handRaised: Boolean(pInput.handRaised),
          isHost: effectiveHost,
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

        if (msg.signal === undefined) return;
        try {
          if (JSON.stringify(msg.signal).length > MAX_SIGNAL_PAYLOAD_CHARS) return;
        } catch {
          return;
        }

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
        const callerColor = sanitizeHexColor(msg.callerColor, '#6C4CF1');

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
        if (!actor.isHost) {
          sendJson(ws, {
            type: 'call:error',
            message: 'Only the room host can moderate this call.',
          });
          return;
        }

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
      const nextCount = (wsConnectionsByIp.get(clientIp) || 1) - 1;
      if (nextCount <= 0) {
        wsConnectionsByIp.delete(clientIp);
      } else {
        wsConnectionsByIp.set(clientIp, nextCount);
      }
      leaveRelayChannel(ws);
      removeClientFromCurrentChannel(ws);
      sockets.delete(clientId);
    });
  });

  const turnService = createTurnService();

  app.get('/api/ice-servers', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const verifyReachability = req.query.verify === '1';
    const payload = await turnService.resolveIceServers({
      forceRefresh,
      verifyReachability,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ...payload, wsSupported: true });
  });

  app.get('/api/turn/verify', async (_req, res) => {
    const payload = await turnService.resolveIceServers({
      forceRefresh: true,
      verifyReachability: true,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: payload.turnStatus === 'verified',
      turnStatus: payload.turnStatus,
      hasTurn: payload.hasTurn,
      expiresAt: payload.expiresAt,
      diagnostics: payload.diagnostics,
    });
  });

  app.get('/api/health', (_req, res) => {
    const pushConfigured = Boolean(
      (pushEnv.VAPID_PUBLIC_KEY || pushEnv.VITE_VAPID_PUBLIC_KEY || '').trim() &&
        (pushEnv.VAPID_PRIVATE_KEY || '').trim(),
    );
    res.json({
      ok: true,
      wsSupported: true,
      pushConfigured,
      activeChannels: channels.size,
      activeRelays: relayChannels.size,
    });
  });

  app.get('/api/share', (req, res) => {
    const result = handleSharePreviewRequest({
      headers: req.headers,
      query: req.query as Record<string, unknown>,
      url: req.originalUrl || req.url,
      env: process.env,
    });
    for (const [key, value] of Object.entries(result.headers)) {
      res.setHeader(key, value);
    }
    res.status(result.status).send(result.html);
  });

  app.get('/api/lyrics', async (req, res) => {
    await lyricsHandler(req, res);
  });

  // Serve rich absolute-URL OpenGraph logo cards when social crawlers fetch root/post/reel links
  app.use((req, res, next) => {
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api/') &&
      !/\.[a-zA-Z0-9]+$/.test(req.path) &&
      isSocialCrawlerUserAgent(String(req.headers['user-agent'] || ''))
    ) {
      const result = handleSharePreviewRequest({
        headers: req.headers,
        query: req.query as Record<string, unknown>,
        url: req.originalUrl || req.url,
        env: process.env,
      });
      for (const [key, value] of Object.entries(result.headers)) {
        res.setHeader(key, value);
      }
      res.status(result.status).send(result.html);
      return;
    }
    next();
  });

  app.get('/api/calls/channels/:channelId', (req, res) => {
    const { channelId } = req.params;
    if (!isValidChannelId(channelId)) {
      res.status(400).json({ error: 'Invalid channel ID' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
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
