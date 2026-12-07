// data/inject/button.js: "live-status", read from the page's own player
import test from 'node:test';
import assert from 'node:assert/strict';
import {context, load} from './lib.mjs';

function page(href, player) {
  let listener;
  const el = player ? {getVideoData: () => player} : null;
  const g = context({
    location: {href},
    document: {
      getElementById: id => id === 'movie_player' ? el : null,
      querySelectorAll: () => el ? [el] : [],
      querySelector: () => null,
      addEventListener() {}
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    chrome: {runtime: {getURL: p => 'moz-extension://test' + p, sendMessage() {}, lastError: null,
      onMessage: {addListener: f => listener = f}}}
  });
  g.addEventListener = () => {};
  load(g, 'data/inject/button.js');
  return new Promise(r => listener({method: 'live-status'}, {}, r));
}

test('live stream on air, at /watch and at /live/', async () => {
  for (const href of ['https://www.youtube.com/watch?v=LIVEvideo01', 'https://www.youtube.com/live/LIVEvideo01']) {
    assert.deepEqual({...await page(href, {video_id: 'LIVEvideo01', isLive: true})}, {videoId: 'LIVEvideo01', known: true, live: true});
  }
});

test('ended stream and ordinary video: not live', async () => {
  assert.equal((await page('https://www.youtube.com/live/LIVEvideo01', {video_id: 'LIVEvideo01', isLive: false})).live, false);
  assert.equal((await page('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {video_id: 'dQw4w9WgXcQ', isLive: false})).live, false);
});

test('player still on the previous video, or no player: unknown, nothing blocked', async () => {
  assert.deepEqual({...await page('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {video_id: 'LIVEvideo01', isLive: true})},
    {videoId: 'dQw4w9WgXcQ', known: false, live: false});
  assert.deepEqual({...await page('https://www.youtube.com/watch?v=dQw4w9WgXcQ', null)}, {videoId: 'dQw4w9WgXcQ', known: false, live: false});
});
