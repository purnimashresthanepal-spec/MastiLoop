import fs from 'node:fs';
import { handlePhotoAiRequest } from '../src/server/photoAiCore.mjs';

const MAX_BODY_BYTES = 4 * 1024 * 1024;
let cachedFirebaseApiKey;

function resolveFirebaseApiKey() {
  if (cachedFirebaseApiKey !== undefined) return cachedFirebaseApiKey;
  const fromEnv = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  if (fromEnv) {
    cachedFirebaseApiKey = fromEnv;
    return cachedFirebaseApiKey;
  }
  try {
    const raw = fs.readFileSync(
      new URL('../firebase-applet-config.json', import.meta.url),
      'utf8',
    );
    const parsed = JSON.parse(raw);
    cachedFirebaseApiKey = typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    cachedFirebaseApiKey = '';
  }
  return cachedFirebaseApiKey;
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
    if (total > MAX_BODY_BYTES) {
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
  try {
    body = await readJsonBody(req);
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Invalid photo edit request payload.' }));
    return;
  }

  try {
    const result = await handlePhotoAiRequest({
      method: req.method,
      headers: req.headers,
      body,
      env: process.env,
      firebaseApiKey: resolveFirebaseApiKey(),
    });
    res.statusCode = result.status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(result.json));
  } catch {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Could not run AI editing right now.' }));
  }
}
