import { GoogleGenAI } from '@google/genai';
import { verifyFirebaseIdToken } from './mediaUploadCore.mjs';

const VALID_FILTERS = [
  'original',
  'clarendon',
  'golden',
  'vivid',
  'vintage',
  'cool',
  'bw',
  'fade',
  'sunset',
  'dreamy',
];

const VALID_MUSIC_IDS = [
  'himalayan-sunrise',
  'lofi-chill',
  'happy-acoustic',
  'midnight-vibes',
  'party-bounce',
  'dreamy-piano',
  'road-trip',
  'peaceful-flute',
];

const PHOTO_AI_WINDOW_MS = 10 * 60 * 1000;
const PHOTO_AI_MAX_PER_WINDOW = 15;
const photoAiRateMap = new Map();

function checkPhotoAiRateLimit(uid, nowMs = Date.now()) {
  const prev = photoAiRateMap.get(uid);
  const recent = Array.isArray(prev) ? prev.filter((ts) => nowMs - ts < PHOTO_AI_WINDOW_MS) : [];
  if (recent.length >= PHOTO_AI_MAX_PER_WINDOW) {
    photoAiRateMap.set(uid, recent);
    return false;
  }
  recent.push(nowMs);
  photoAiRateMap.set(uid, recent);
  if (photoAiRateMap.size > 500) {
    for (const [k, list] of photoAiRateMap.entries()) {
      if (!list.some((ts) => nowMs - ts < PHOTO_AI_WINDOW_MS)) photoAiRateMap.delete(k);
    }
  }
  return true;
}

function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64 = match[2].replace(/\s+/g, '');
  if (!base64 || base64.length > 4_200_000) return null;
  return { mimeType, base64 };
}

/**
 * Shared server-side handler for multimodal photo enhancement recipes via Gemini.
 * Requires a verified Firebase Auth ID token so anonymous callers cannot spend API quota.
 * @param {{
 *   method?: string,
 *   headers?: Record<string, string | string[] | undefined>,
 *   body?: Record<string, unknown>,
 *   env?: Record<string, string | undefined>,
 *   firebaseApiKey?: string,
 *   fetchImpl?: typeof fetch,
 * }} params
 */
export async function handlePhotoAiRequest({
  method,
  headers = {},
  body = {},
  env = process.env,
  firebaseApiKey,
  fetchImpl = fetch,
}) {
  if (method !== 'POST') {
    return { status: 405, json: { error: 'Method not allowed.' } };
  }

  const rawAuth = headers.authorization ?? headers.Authorization ?? '';
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : String(rawAuth || '');
  const authCheck = await verifyFirebaseIdToken(authHeader, firebaseApiKey, fetchImpl);
  if (!authCheck.ok) {
    const authError = String(authCheck.error || 'Please sign in to use AI photo editing.').replace(
      /uploading photos or videos/gi,
      'using AI photo editing',
    );
    return { status: authCheck.status, json: { error: authError } };
  }

  if (!checkPhotoAiRateLimit(authCheck.uid)) {
    return {
      status: 429,
      json: { error: 'Too many AI edits right now. Please wait a few minutes and try again.' },
    };
  }

  const apiKey = String(env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      json: {
        error: 'AI editing is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      },
    };
  }

  const parsed = parseDataUrl(body.imageDataUrl);
  if (!parsed) {
    return {
      status: 400,
      json: { error: 'Please provide a valid JPG, PNG, or WebP photo preview.' },
    };
  }

  const userPrompt =
    typeof body.prompt === 'string' && body.prompt.trim()
      ? body.prompt.trim().slice(0, 180)
      : 'Enhance this photo to look vibrant, balanced, and social-media ready.';

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a modern editorial photo editor for a playful social app. Analyze lighting, skin tone, and mood carefully, then return a tasteful modern JSON edit recipe (think clean Lightroom / Instagram / VSCO aesthetic — never overly saturated or cheesy). Keep captions effortless, aesthetic, and short (under 10 words). Pick a subtle matching music track and 1 minimal emoji sticker.',
      input: [
        {
          type: 'image',
          mime_type: parsed.mimeType,
          data: parsed.base64,
        },
        {
          type: 'text',
          text: `Edit goal: ${userPrompt}\nChoose filterId from: ${VALID_FILTERS.join(', ')}.\nChoose musicId from: ${VALID_MUSIC_IDS.join(', ')}.`,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            filterId: { type: 'string' },
            brightness: { type: 'number' },
            contrast: { type: 'number' },
            saturation: { type: 'number' },
            warmth: { type: 'number' },
            vignette: { type: 'number' },
            caption: { type: 'string' },
            musicId: { type: 'string' },
            sticker: { type: 'string' },
            summary: { type: 'string' },
          },
          required: [
            'filterId',
            'brightness',
            'contrast',
            'saturation',
            'warmth',
            'vignette',
            'caption',
            'musicId',
            'sticker',
            'summary',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '{}';
    const data = JSON.parse(rawText);

    const filterId = VALID_FILTERS.includes(data.filterId) ? data.filterId : 'original';
    const musicId = VALID_MUSIC_IDS.includes(data.musicId) ? data.musicId : 'lofi-chill';

    return {
      status: 200,
      json: {
        filterId,
        brightness: clampNum(data.brightness, 75, 135, 106),
        contrast: clampNum(data.contrast, 75, 140, 108),
        saturation: clampNum(data.saturation, 0, 160, 112),
        warmth: clampNum(data.warmth, -30, 40, 6),
        vignette: clampNum(data.vignette, 0, 65, 10),
        caption: typeof data.caption === 'string' ? data.caption.trim().slice(0, 140) : '',
        musicId,
        sticker: typeof data.sticker === 'string' ? data.sticker.trim().slice(0, 8) : '✨',
        summary:
          typeof data.summary === 'string'
            ? data.summary.trim().slice(0, 120)
            : 'Balanced light, color, and mood.',
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        json: { error: 'AI editing is busy right now. Please try again in a moment.' },
      };
    }
    return {
      status: 502,
      json: { error: 'Could not run AI photo analysis right now. Try an instant filter or preset.' },
    };
  }
}
