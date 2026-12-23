import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VIRAL_MUSIC_CATEGORIES,
  extractMusicMetaFromCaption,
  extractMusicTagFromCaption,
  findLyricIndexForText,
  formatAudioMixTag,
  formatLyricsOverlayTag,
  formatSongBadgeLabel,
  normalizeItunesResults,
  pickBestChorusIndex,
  splitSongBadgeLabel,
} from './musicSearch';
import { appendCustomMusicTagToCaption } from './photoEditorLogic';

test('extractMusicTagFromCaption parses caption music tags accurately', () => {
  assert.deepEqual(extractMusicTagFromCaption('Sunset view · ♪ Kesariya — Arijit Singh'), {
    label: 'Kesariya — Arijit Singh',
    cleanCaption: 'Sunset view',
  });
  assert.deepEqual(extractMusicTagFromCaption('♪ Lo-Fi Chill'), {
    label: 'Lo-Fi Chill',
    cleanCaption: '',
  });
  assert.deepEqual(extractMusicTagFromCaption('Just a photo'), {
    label: null,
    cleanCaption: 'Just a photo',
  });
});

test('formatSongBadgeLabel formats and truncates cleanly', () => {
  assert.equal(formatSongBadgeLabel('Kesariya', 'Arijit Singh'), 'Kesariya — Arijit Singh');
  assert.equal(formatSongBadgeLabel('Solo Track', ''), 'Solo Track');
  const long = formatSongBadgeLabel(
    'A Very Very Long Movie Soundtrack Title From Cinema',
    'Famous Composer Orchestra',
  );
  assert.ok(long.length <= 52);
  assert.ok(long.endsWith('…'));
});

test('normalizeItunesResults filters tracks without previewUrl and upgrades http to https', () => {
  const tracks = normalizeItunesResults({
    results: [
      {
        trackId: 101,
        trackName: 'Chitthi Bhitra',
        artistName: 'Sajjan Raj Vaidya',
        collectionName: 'Single',
        artworkUrl100: 'http://example.com/art.jpg',
        previewUrl: 'http://example.com/prev.m4a',
        primaryGenreName: 'Pop',
      },
      {
        trackId: 102,
        trackName: 'No Preview Song',
        artistName: 'Test',
      },
      {
        trackId: 101,
        trackName: 'Duplicate Track',
        artistName: 'Sajjan Raj Vaidya',
        previewUrl: 'https://example.com/prev.m4a',
      },
    ],
  });

  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].id, 'itunes-101');
  assert.equal(tracks[0].artworkUrl, 'https://example.com/art.jpg');
  assert.equal(tracks[0].previewUrl, 'https://example.com/prev.m4a');
});

test('appendCustomMusicTagToCaption prefers custom song label and avoids duplicates', () => {
  const tagged = appendCustomMusicTagToCaption('Night vibes', null, 'Kesariya — Arijit Singh');
  assert.equal(tagged, 'Night vibes · ♪ Kesariya — Arijit Singh');
  assert.equal(
    appendCustomMusicTagToCaption(tagged, null, 'Kesariya — Arijit Singh'),
    tagged,
  );
  assert.equal(appendCustomMusicTagToCaption('Sunrise', 'himalayan-sunrise', null), 'Sunrise · ♪ Himalayan Sunrise');
});

test('VIRAL_MUSIC_CATEGORIES includes viral, nepali, bollywood, movies, reels, and builtin', () => {
  const ids = VIRAL_MUSIC_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, ['viral', 'nepali', 'bollywood', 'movies', 'reels', 'builtin']);
});

test('audio mix metadata round-trips cleanly with or without an attached song', () => {
  assert.equal(formatAudioMixTag(100, 100), '');
  assert.equal(formatAudioMixTag(0, 85), '[[aud:0,85]]');

  const mutedOnly = appendCustomMusicTagToCaption('Quiet clip', null, null, {
    videoVolume: 0,
  });
  const parsedMutedOnly = extractMusicMetaFromCaption(mutedOnly);
  assert.equal(parsedMutedOnly.label, null);
  assert.equal(parsedMutedOnly.cleanCaption, 'Quiet clip');
  assert.equal(parsedMutedOnly.videoVolume, 0);
  assert.equal(parsedMutedOnly.musicVolume, 100);

  const combined = appendCustomMusicTagToCaption('Evening walk', null, 'Hawa — Sajjan', {
    showMusicDetails: false,
    videoVolume: 35,
    musicVolume: 90,
  });
  const parsedCombined = extractMusicMetaFromCaption(combined);
  assert.equal(parsedCombined.label, 'Hawa — Sajjan');
  assert.equal(parsedCombined.cleanCaption, 'Evening walk');
  assert.equal(parsedCombined.hideDetails, true);
  assert.equal(parsedCombined.videoVolume, 35);
  assert.equal(parsedCombined.musicVolume, 90);
  assert.deepEqual(extractMusicTagFromCaption(combined), {
    label: 'Hawa — Sajjan',
    cleanCaption: 'Evening walk',
  });
});

test('pickBestChorusIndex and findLyricIndexForText align synced lyrics accurately', () => {
  const sample = [
    'Walking down the quiet street',
    'Waiting for the night to fall',
    'I need you right now',
    'Do not let me down',
    'Thinking back to yesterday',
    'I need you right now',
    'Do not let me down',
  ];
  assert.equal(pickBestChorusIndex(sample), 2);
  assert.equal(findLyricIndexForText(sample, 'I need you right now\nDo not let me down'), 2);
  assert.equal(findLyricIndexForText(sample, 'Completely custom text'), -1);
  assert.deepEqual(splitSongBadgeLabel('Don’t Let Me Down — The Chainsmokers'), {
    title: 'Don’t Let Me Down',
    artist: 'The Chainsmokers',
  });
});

test('formatLyricsOverlayTag and extractMusicMetaFromCaption preserve lyric transitions', () => {
  const karaokeTag = formatLyricsOverlayTag({
    text: 'I need you right now',
    x: 0.5,
    y: 0.68,
    size: 20,
    style: 'glass',
    transition: 'karaoke',
  });
  assert.equal(karaokeTag, '[[lyr:50,68,20,g,k|I need you right now]]');
  const parsed = extractMusicMetaFromCaption(`Night drive · ♪ Song — Artist ${karaokeTag}`);
  assert.equal(parsed.lyrics?.transition, 'karaoke');
  assert.equal(parsed.lyrics?.text, 'I need you right now');

  const legacy = extractMusicMetaFromCaption('♪ Song — Artist [[lyr:50,70,18,p|Hello world]]');
  assert.equal(legacy.lyrics?.transition, 'fade');
  assert.equal(legacy.lyrics?.style, 'pill');
});
