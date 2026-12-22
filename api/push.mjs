import fs from 'node:fs';
import path from 'node:path';
import { handlePushRequest } from '../src/server/webPushCore.mjs';

const MAX_RAW_BODY_BYTES = 32 * 1024;

let cachedFirebaseConfig;

function resolveFirebaseConfig() {
  if (cachedFirebaseConfig !== undefined) return cachedFirebaseConfig;
  let fileCfg = {};
  const candidates = [
    new URL('../firebase-applet-config.json', import.meta.url),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    try {
      const raw = fs.readFileSync(candidate, 'utf8');
      fileCfg = JSON.parse(raw) || {};
      if (fileCfg.projectId && fileCfg.apiKey) break;
    } catch {
      // Try next fallback location
    }
  }

  cachedFirebaseConfig = {
    apiKey: (
      process.env.FIREBASE_API_KEY ||
      process.env.VITE_FIREBASE_API_KEY ||
      fileCfg.apiKey ||
      ''
    ).trim(),
    projectId: (
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      fileCfg.projectId ||
      ''
    ).trim(),
    databaseId: (
      process.env.FIRESTORE_DATABASE_ID ||
      process.env.VITE_FIRESTORE_DATABASE_ID ||
      fileCfg.firestoreDatabaseId ||
      ''
    ).trim(),
  };
  return cachedFirebaseConfig;
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_RAW_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  if (total === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  let body = {};
  if (req.method === 'POST') {
    try {
      body = await readJsonBody(req);
    } catch (err) {
      const isTooLarge = err && typeof err === 'object' && err.statusCode === 413;
      res.statusCode = isTooLarge ? 413 : 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: isTooLarge ? 'Push payload is too large.' : 'Invalid JSON request body.',
        }),
      );
      return;
    }
  }

  const fb = resolveFirebaseConfig();
  try {
    const result = await handlePushRequest({
      method: req.method,
      headers: req.headers,
      body,
      env: process.env,
      firebaseApiKey: fb.apiKey,
      projectId: fb.projectId,
      databaseId: fb.databaseId,
    });
    res.statusCode = result.status;
    if (result.json === null) {
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(result.json));
  } catch {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Could not send push notification right now.' }));
  }
}
