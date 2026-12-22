import { extractThumbnailFromCaption } from './socialFeedLogic';

export function buildShareUrl(params: {
  origin: string;
  pathname?: string;
  postId: string;
  isReel?: boolean;
}): string {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const cleanPath = params.pathname && params.pathname !== '/' ? params.pathname : '/';
  const key = params.isReel ? 'reel' : 'post';
  return `${cleanOrigin}${cleanPath}?${key}=${encodeURIComponent(params.postId)}`;
}

export function buildExternalShareText(params: {
  authorName: string;
  caption?: string | null;
  isReel?: boolean;
}): string {
  const cleaned = extractThumbnailFromCaption(params.caption ?? '')
    .cleanCaption.replace(/(?:^|\s*[·|•\-–—]?\s*)♪\s*([^\n]+)$/, '')
    .trim();
  const kind = params.isReel ? 'Reel' : 'post';
  if (cleaned) {
    const snippet = cleaned.length > 110 ? `${cleaned.slice(0, 107)}…` : cleaned;
    return `Check out ${params.authorName}'s ${kind} on MastiLoop: "${snippet}"`;
  }
  return `Check out ${params.authorName}'s ${kind} on MastiLoop!`;
}

export function buildExternalShareLinks(params: { url: string; text: string }): {
  whatsappUrl: string;
  facebookUrl: string;
  telegramUrl: string;
  smsUrl: string;
} {
  const combinedText = params.text.trim() ? `${params.text.trim()}\n${params.url}` : params.url;
  return {
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(combinedText)}`,
    facebookUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(params.url)}&quote=${encodeURIComponent(params.text.trim())}`,
    telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(params.url)}&text=${encodeURIComponent(params.text.trim())}`,
    smsUrl: `sms:?&body=${encodeURIComponent(combinedText)}`,
  };
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea copy
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
