import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExternalShareLinks,
  buildExternalShareText,
  buildShareUrl,
} from './shareLogic';
import {
  buildSharePreviewHtml,
  handleSharePreviewRequest,
  isSocialCrawlerUserAgent,
  resolvePublicOrigin,
} from '../server/sharePreviewCore.mjs';

test('shareLogic builds clean post/reel URLs, strips metadata tags, and generates app share links', () => {
  const reelUrl = buildShareUrl({
    origin: 'https://mastiloop.vercel.app/',
    postId: 'post_abc',
    isReel: true,
  });
  assert.equal(reelUrl, 'https://mastiloop.vercel.app/?reel=post_abc');

  const text = buildExternalShareText({
    authorName: 'Purnima',
    caption: 'Amazing sunrise! [[thumb:https://res.cloudinary.com/demo/image/upload/v1/t.jpg]] ♪ Lofi',
    isReel: true,
  });
  assert.equal(text, 'Check out Purnima\'s Reel on MastiLoop: "Amazing sunrise!"');

  const links = buildExternalShareLinks({ url: reelUrl, text });
  assert.ok(links.whatsappUrl.startsWith('https://wa.me/?text='));
  assert.ok(links.facebookUrl.startsWith('https://www.facebook.com/sharer/sharer.php?u='));
  assert.ok(links.telegramUrl.startsWith('https://t.me/share/url?url='));
  assert.ok(links.whatsappUrl.includes(encodeURIComponent(reelUrl)));
  assert.ok(links.facebookUrl.includes(encodeURIComponent(reelUrl)));
});

test('sharePreviewCore detects social crawlers and outputs absolute OpenGraph logo URLs', () => {
  assert.equal(isSocialCrawlerUserAgent('WhatsApp/2.24.1 A'), true);
  assert.equal(isSocialCrawlerUserAgent('facebookexternalhit/1.1'), true);
  assert.equal(isSocialCrawlerUserAgent('TelegramBot (like TwitterBot)'), true);
  assert.equal(isSocialCrawlerUserAgent('Mozilla/5.0 Chrome/126.0'), false);

  const origin = resolvePublicOrigin({
    'x-forwarded-host': 'mastiloop.vercel.app',
    'x-forwarded-proto': 'https',
  });
  assert.equal(origin, 'https://mastiloop.vercel.app');

  const html = buildSharePreviewHtml({
    origin,
    reelId: 'reel_123',
    postId: '',
  });
  assert.match(html, /property="og:image" content="https:\/\/mastiloop\.vercel\.app\/pwa-512x512\.png"/);
  assert.match(html, /name="twitter:image" content="https:\/\/mastiloop\.vercel\.app\/pwa-512x512\.png"/);
  assert.match(html, /property="og:site_name" content="MastiLoop"/);
  assert.match(html, /property="og:url" content="https:\/\/mastiloop\.vercel\.app\/\?reel=reel_123"/);

  const res = handleSharePreviewRequest({
    headers: { host: 'mastiloop.vercel.app' },
    query: { post: 'post_9' },
  });
  assert.equal(res.status, 200);
  assert.match(res.html, /Check out this post on MastiLoop/);
  assert.match(res.html, /https:\/\/mastiloop\.vercel\.app\/pwa-512x512\.png/);
});
