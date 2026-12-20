import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_APP_STATE } from '../data/seedData';
import {
  buildAccountDataExport,
  DEFAULT_USER_APP_SETTINGS,
  getRootFontSizePercent,
  sanitizeUserAppSettings,
} from './userSettings';

test('sanitizeUserAppSettings falls back safely for invalid values', () => {
  const sanitized = sanitizeUserAppSettings({
    defaultPostVisibility: 'invalid',
    reelsAutoplay: false,
    reelsStartMuted: 'nope',
    doubleTapToLike: false,
    dataSaver: true,
    reducedMotion: true,
    textSize: 'huge',
    showReadReceipts: false,
  });

  assert.deepEqual(sanitized, {
    defaultPostVisibility: 'public',
    reelsAutoplay: false,
    reelsStartMuted: true,
    doubleTapToLike: false,
    dataSaver: true,
    reducedMotion: true,
    textSize: 'normal',
    showReadReceipts: false,
  });
});

test('getRootFontSizePercent returns expected scaling strings', () => {
  assert.equal(getRootFontSizePercent('compact'), '93.75%');
  assert.equal(getRootFontSizePercent('normal'), '100%');
  assert.equal(getRootFontSizePercent('large'), '109%');
});

test('buildAccountDataExport creates valid JSON without private secrets', () => {
  const json = buildAccountDataExport({
    profile: INITIAL_APP_STATE.profile,
    settings: DEFAULT_USER_APP_SETTINGS,
    savedPostIds: ['post-1', 'post-2'],
    blockedCount: 1,
    reportsCount: 0,
  });
  const parsed = JSON.parse(json) as Record<string, unknown>;
  assert.equal(parsed.app, 'MastiLoop');
  assert.deepEqual(parsed.savedPostIds, ['post-1', 'post-2']);
  assert.deepEqual(parsed.safetySummary, { blockedCount: 1, reportsCount: 0 });
});
