import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BG_MUSIC_URL,
  DEFAULT_BG_MUSIC_VIDEO_ID,
  DEFAULT_BG_MUSIC_START_SECONDS,
  parseYouTubeTimeParam,
  parseYouTubeUrl,
  buildYouTubeEmbedUrl,
  clampMusicVolume,
  bgMusicController,
} from './music';

test('parseYouTubeTimeParam parses numeric seconds and h/m/s timestamp formats', () => {
  assert.equal(parseYouTubeTimeParam('91'), 91);
  assert.equal(parseYouTubeTimeParam('91s'), 91);
  assert.equal(parseYouTubeTimeParam('1m31s'), 91);
  assert.equal(parseYouTubeTimeParam('1h2m3s'), 3723);
  assert.equal(parseYouTubeTimeParam(''), 0);
  assert.equal(parseYouTubeTimeParam(null), 0);
});

test('parseYouTubeUrl extracts videoId and startSeconds from user YouTube link and variants', () => {
  const main = parseYouTubeUrl(DEFAULT_BG_MUSIC_URL);
  assert.deepEqual(main, {
    videoId: DEFAULT_BG_MUSIC_VIDEO_ID,
    startSeconds: DEFAULT_BG_MUSIC_START_SECONDS,
  });

  const short = parseYouTubeUrl('https://youtu.be/L3w5st1ixqA?t=1m31s');
  assert.deepEqual(short, {
    videoId: 'L3w5st1ixqA',
    startSeconds: 91,
  });

  assert.equal(parseYouTubeUrl('https://evil.example.com/watch?v=L3w5st1ixqA'), null);
  assert.equal(parseYouTubeUrl('https://www.youtube.com/watch?v=invalid'), null);
  assert.equal(parseYouTubeUrl('not-a-url'), null);
});

test('buildYouTubeEmbedUrl produces looping JS-API enabled embed URL with start timestamp', () => {
  const url = buildYouTubeEmbedUrl('L3w5st1ixqA', 91, 'https://example.com');
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://www.youtube.com');
  assert.equal(parsed.pathname, '/embed/L3w5st1ixqA');
  assert.equal(parsed.searchParams.get('autoplay'), '1');
  assert.equal(parsed.searchParams.get('loop'), '1');
  assert.equal(parsed.searchParams.get('playlist'), 'L3w5st1ixqA');
  assert.equal(parsed.searchParams.get('start'), '91');
  assert.equal(parsed.searchParams.get('enablejsapi'), '1');
  assert.equal(parsed.searchParams.get('origin'), 'https://example.com');
});

test('bgMusicController toggles enabled state, clamps volume, and notifies subscribers', () => {
  const initial = bgMusicController.isEnabled();
  let calls = 0;
  const unsub = bgMusicController.subscribe(() => {
    calls += 1;
  });

  const afterToggle = bgMusicController.toggle();
  assert.equal(afterToggle, !initial);
  assert.equal(calls, 1);

  assert.equal(clampMusicVolume(-20), 0);
  assert.equal(clampMusicVolume(150), 100);
  bgMusicController.setVolume(75);
  assert.equal(bgMusicController.getVolume(), 75);

  bgMusicController.setEnabled(true);
  assert.equal(bgMusicController.isEnabled(), true);
  unsub();
});
