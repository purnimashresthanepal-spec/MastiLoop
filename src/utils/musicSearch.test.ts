import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VIRAL_MUSIC_CATEGORIES,
  extractMusicTagFromCaption,
  formatSongBadgeLabel,
  normalizeItunesResults,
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
