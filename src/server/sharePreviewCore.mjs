const SOCIAL_CRAWLER_REGEX =
  /(WhatsApp|facebookexternalhit|Facebot|Meta-ExternalAgent|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|Instagram|Pinterest|Applebot|Signal|SkypeUriPreview|Viber|Embedly|Iframely|vkShare|Qwantify)/i;

const SAFE_HOST_REGEX = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isSocialCrawlerUserAgent(userAgent) {
  return typeof userAgent === 'string' && SOCIAL_CRAWLER_REGEX.test(userAgent);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pickHeader(headers, name) {
  if (!headers) return '';
  const target = name.toLowerCase();
  const raw =
    headers[target] ??
    headers[name] ??
    (typeof headers.get === 'function' ? headers.get(target) : undefined);
  if (Array.isArray(raw)) return String(raw[0] || '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

function isTrustedPreviewHost(hostWithOptionalPort, env = process.env) {
  const hostOnly = hostWithOptionalPort.split(':')[0].toLowerCase();
  if (!hostOnly) return false;
  if (
    hostOnly === 'localhost' ||
    hostOnly === '127.0.0.1' ||
    hostOnly === 'mastiloop.app' ||
    hostOnly === 'www.mastiloop.app' ||
    hostOnly === 'masti-loop.vercel.app' ||
    hostOnly.endsWith('.vercel.app') ||
    hostOnly.endsWith('.run.app')
  ) {
    return true;
  }
  const envUrls = [env.APP_URL, env.VITE_APP_URL, env.VERCEL_URL ? `https://${env.VERCEL_URL}` : ''];
  for (const raw of envUrls) {
    if (!raw) continue;
    try {
      const parsed = new URL(String(raw).trim());
      if (parsed.hostname.toLowerCase() === hostOnly) return true;
    } catch {
      // Ignore invalid env URL
    }
  }
  return false;
}

export function resolvePublicOrigin(headers, env = process.env) {
  const configuredAppUrl = String(env.APP_URL || env.VITE_APP_URL || '').trim();
  const forwardedHost = pickHeader(headers, 'x-forwarded-host').split(',')[0].trim();
  const hostHeader = pickHeader(headers, 'host').split(',')[0].trim();
  const candidateHost = forwardedHost || hostHeader;

  if (candidateHost && SAFE_HOST_REGEX.test(candidateHost) && isTrustedPreviewHost(candidateHost, env)) {
    const isLocal = /^(localhost|127\.0\.0\.1)(:|$)/i.test(candidateHost);
    const forwardedProto = pickHeader(headers, 'x-forwarded-proto').split(',')[0].trim().toLowerCase();
    const proto = forwardedProto === 'http' || forwardedProto === 'https'
      ? forwardedProto
      : isLocal
        ? 'http'
        : 'https';
    return `${proto}://${candidateHost}`;
  }

  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }

  return 'https://masti-loop.vercel.app';
}

export function buildSharePreviewHtml({ origin, reelId, postId }) {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const logoUrl = `${cleanOrigin}/pwa-512x512.png`;

  const hasValidReel = Boolean(reelId && SAFE_ID_REGEX.test(reelId));
  const hasValidPost = Boolean(!hasValidReel && postId && SAFE_ID_REGEX.test(postId));

  const title = hasValidReel
    ? 'Watch this Reel on MastiLoop'
    : hasValidPost
      ? 'Check out this post on MastiLoop'
      : 'MastiLoop — Meet. Play. Laugh. Connect.';

  const description = hasValidReel
    ? 'Open this Reel on MastiLoop to watch, like, comment, and connect with friends.'
    : hasValidPost
      ? 'Open this post on MastiLoop to view, react, comment, and chat with friends.'
      : 'A world of games, Reels, good conversations and new friends — all in one playful place.';

  const canonicalUrl = hasValidReel
    ? `${cleanOrigin}/?reel=${encodeURIComponent(reelId)}`
    : hasValidPost
      ? `${cleanOrigin}/?post=${encodeURIComponent(postId)}`
      : `${cleanOrigin}/`;

  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeUrl = escapeHtml(canonicalUrl);
  const safeLogo = escapeHtml(logoUrl);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <link rel="canonical" href="${safeUrl}" />
    <link rel="icon" type="image/png" href="${safeLogo}" />
    <link rel="apple-touch-icon" href="${escapeHtml(`${cleanOrigin}/apple-touch-icon.png`)}" />
    <meta property="og:type" content="${hasValidReel ? 'video.other' : 'website'}" />
    <meta property="og:site_name" content="MastiLoop" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:image" content="${safeLogo}" />
    <meta property="og:image:secure_url" content="${safeLogo}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="512" />
    <meta property="og:image:height" content="512" />
    <meta property="og:image:alt" content="MastiLoop logo" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeLogo}" />
    <meta name="twitter:image:alt" content="MastiLoop logo" />
    <meta http-equiv="refresh" content="0;url=${safeUrl}" />
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:48px 20px;background:#F8F7FC;color:#201C2B;">
    <img src="${safeLogo}" alt="MastiLoop" width="96" height="96" style="border-radius:20px;margin-bottom:16px;" />
    <h1 style="font-size:20px;margin:0 0 8px;">${safeTitle}</h1>
    <p style="font-size:14px;color:#524E5E;margin:0 0 20px;">${safeDesc}</p>
    <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#6C4CF1;color:#fff;text-decoration:none;font-weight:600;">Open MastiLoop</a>
  </body>
</html>`;
}

export function handleSharePreviewRequest({ headers, query = {}, url = '', env = process.env }) {
  let reelId = typeof query.reel === 'string' ? query.reel.trim() : '';
  let postId = typeof query.post === 'string' ? query.post.trim() : '';

  if ((!reelId || !postId) && url) {
    try {
      const parsed = new URL(url, 'https://placeholder.local');
      if (!reelId) reelId = (parsed.searchParams.get('reel') || '').trim();
      if (!postId) postId = (parsed.searchParams.get('post') || '').trim();
    } catch {
      // Ignore malformed URL
    }
  }

  const origin = resolvePublicOrigin(headers, env);
  const html = buildSharePreviewHtml({ origin, reelId, postId });
  return {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
    html,
  };
}
