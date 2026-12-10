// common.js (background page): merging, file container, warnings, post processing, live streams,
// link renewal and diagnostics. download.get and FFmpeg are stubs that record what is asked of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {context, messages, SRC} from './lib.mjs';

// data/locale.js also translates the page on DOMContentLoaded; only its `locale` object is needed here
const LOCALE = fs.readFileSync(path.join(SRC, 'data/locale.js'), 'utf8')
  .replace(/document\.addEventListener\('DOMContentLoaded'[\s\S]*?\n\}\);\n/, '');
const COMMON = fs.readFileSync(path.join(SRC, 'common.js'), 'utf8');
// the real version and project page from src/manifest.json; as "previous version", the first one
// uploaded to AMO
const MANIFEST = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const VERSION = MANIFEST.version;
const PAGE = MANIFEST.homepage_url;
const PREVIOUS = '2026.12.5';

// chrome.i18n.getMessage, with named placeholders and $1 substitutions like Firefox
const i18n = (k, subs) => {
  const e = messages[k];
  if (!e) {
    return '';
  }
  const s = e.message.replace(/\$(\w+)\$/g, (x, n) => ((e.placeholders || {})[n.toLowerCase()] || {}).content || x);
  return s.replace(/\$(\d)/g, (x, i) => [].concat(subs ?? [])[i - 1] ?? '');
};

function background({prefs = {}, files = [], live, fullInfo, slow = 0} = {}) {
  const log = [];
  const noop = () => {};
  const ev = () => ({addListener: noop, removeListener: noop});
  let listener;
  const g = context();
  g.chrome = {
    i18n: {getMessage: i18n},
    runtime: {lastError: null, onMessage: {addListener: f => listener = f}, onInstalled: {addListener: f => g.onInstalled = f},
      getManifest: () => ({version: 'test', homepage_url: 'https://example.invalid/'}),
      sendMessage: (m, cb) => cb && cb(), openOptionsPage: noop},
    webRequest: {onBeforeSendHeaders: ev()},
    storage: {local: {get: (d, cb) => setTimeout(() => cb(Object.assign({}, d, prefs))), set: noop,
      remove: k => log.push('storage remove ' + k)}, onChanged: ev()},
    tabs: {
      sendMessage: (id, m, cb) => setTimeout(() => {
        if (m.method === 'live-status' && live !== undefined) {
          return cb(live);
        }
        g.chrome.runtime.lastError = {message: 'no receiver'};
        cb && cb(undefined);
        g.chrome.runtime.lastError = null;
      }),
      executeScript: (id, o, cb) => {
        log.push(o.file ? 'inject ' + o.file.split('/').pop() : 'check panel');
        cb && cb([false]);
      },
      create: o => log.push('tab ' + o.url + (o.active ? ' (active)' : ' (background)'))
    },
    notifications: {create: (...a) => log.push('notification: ' + (a.find(x => x && typeof x === 'object') || {}).message),
      clear: noop, onClicked: ev(), onClosed: ev()},
    downloads: {show: noop, showDefaultFolder: noop},
    browserAction: {
      setBadgeText: o => log.push('badge ' + JSON.stringify(o.text)),
      setBadgeBackgroundColor: noop,
      setBadgeTextColor: o => g.badgeTextColor = o.color,
      setTitle: o => g.title = o.title,
      setIcon: o => log.push('icon ' + (o.path ? o.path[16] : 'manifest'))
    }
  };
  g.chrome.runtime.getManifest = () => ({version: VERSION, name: 'YTVADFIX', homepage_url: PAGE});
  g.ffmpeg = {
    parent: p => p.split('/').slice(0, -1).join('/'),
    extract: p => {
      const s = p.split('/').pop().split('.');
      const ext = s.pop();
      return [s.join('.'), ext];
    },
    resolve: async (root, name, ext) => `${root}/${name}.${ext}`,
    convert: async (bin, cmd, dict) => log.push((dict['%audio'] ? 'merge ' : 'convert ') + dict['%output'].split('/').pop()),
    remove: async f => log.push('remove ' + f.length + ' file(s)')
  };
  g.download = {
    events: [],
    log: (...a) => g.download.events.push(a.join(' ')),
    get: async (req, p, progress, signal, refresh) => {
      g.refresh = refresh;
      for (let i = 1; i <= slow; i += 1) {
        await new Promise(r => setTimeout(r, 40));
        progress({current: i, total: slow + 1});
      }
      return Object.assign(files.slice(), {noAudio: files.noAudio, trouble: files.trouble || {parts: 0, renewals: 0}});
    }
  };
  if (fullInfo) {
    g.getFullInfo = fullInfo;
  }
  vm.runInContext(LOCALE, g, {filename: 'data/locale.js'});
  vm.runInContext(COMMON, g, {filename: 'common.js'});
  const send = (request, sender = {}) => new Promise(resolve => {
    const r = listener(request, sender, resolve);
    if (r !== true && ['display-panel', 'diag-log'].includes(request.method)) {
      setTimeout(resolve, 60);
    }
  });
  return {g, log, send};
}

const FFMPEG = {ffmpeg: '/usr/bin/ffmpeg', doMerge: true, remove: true, toAudio: false, toMP3: false, toAAC: false};
const V = (container = 'mp4') => ({itag: 399, container, mimeType: 'video/' + container});
const parts = (vc, ac) => [{id: 1, filename: '/dl/Clip - DASH_V.' + vc, mime: 'video/' + vc}, {id: 2, filename: '/dl/Clip - DASH_A.' + ac, mime: 'audio/' + (ac === 'webm' ? 'webm' : 'mp4')}];
const download = (b, req) => b.send({method: 'download', videoId: 'dQw4w9WgXcQ', filename: 'Clip', formats: [], ...req});

for (const [name, prefs, vc, ac, out] of [
  ['MP4 video + AAC -> .mp4', {}, 'mp4', 'mp4', 'Clip.mp4'],
  ['MP4 video + Opus -> .mkv', {opusmixing: true}, 'mp4', 'webm', 'Clip.mkv'],
  ['WebM video + Opus -> .webm', {}, 'webm', 'webm', 'Clip.webm'],
  ['WebM video + AAC (no Opus on YouTube) -> .mkv', {}, 'webm', 'mp4', 'Clip.mkv'],
  ['"Always save merged files as .mkv" -> .mkv', {mergeMkv: true}, 'mp4', 'mp4', 'Clip.mkv']
]) {
  test('merge: ' + name, async () => {
    const b = background({prefs: {...FFMPEG, ...prefs}, files: parts(vc, ac)});
    const r = await download(b, {format: V(vc), dash: 'v'});
    assert.ok(r.done && !r.warning, JSON.stringify(r));
    assert.deepEqual(b.log.filter(l => l.startsWith('merge')), ['merge ' + out]);
    assert.ok(b.log.includes('remove 2 file(s)'), 'parts removed');
  });
}

test('merge without FFmpeg: saved with a warning, nothing merged', async () => {
  const b = background({prefs: {doMerge: true}, files: parts('mp4', 'mp4')});
  const r = await download(b, {format: V(), dash: 'v'});
  assert.ok(r.done && r.warning, JSON.stringify(r));
  assert.ok(!b.log.some(l => l.startsWith('merge')));
});

test('no separate audio on YouTube: video saved, warning and notification', async () => {
  const files = [{id: 1, filename: '/dl/Clip - DASH_V.mp4', mime: 'video/mp4'}];
  files.noAudio = true;
  const b = background({prefs: FFMPEG, files});
  const r = await download(b, {format: V(), dash: 'v'});
  assert.match(r.warning, /Saved without sound/);
  await new Promise(resolve => setTimeout(resolve, 30)); // notifications wait for the settings
  assert.ok(b.log.some(l => /notification: Saved without sound/.test(l)));
});

for (const [pp, prefs, file, out] of [
  ['Extract (Opus) -> .opus', {toAudio: true}, 'Song.webm', 'convert Song.opus'],
  ['MP3 -> .mp3', {toMP3: true}, 'Song.webm', 'convert Song.mp3'],
  ['AAC from Opus -> .m4a', {toAAC: true}, 'Song.webm', 'convert Song.m4a']
]) {
  test('post processing of audio-only: ' + pp, async () => {
    const b = background({prefs: {...FFMPEG, ...prefs, opusmixing: true, mergeMkv: true}, files: [{id: 3, filename: '/dl/' + file, mime: 'audio/webm'}]});
    const r = await download(b, {format: {itag: 251, container: 'webm', mimeType: 'audio/webm; codecs="opus"', codecs: 'opus'}, dash: 'a'});
    assert.ok(r.done, JSON.stringify(r));
    assert.deepEqual(b.log.filter(l => /^(convert|merge)/.test(l)), [out], 'merging options do not change post processing');
  });
}

test('post processing never runs after a merge', async () => {
  const b = background({prefs: {...FFMPEG, toMP3: true}, files: parts('mp4', 'mp4')});
  await download(b, {format: V(), dash: 'v'});
  assert.deepEqual(b.log.filter(l => /^(convert|merge)/.test(l)), ['merge Clip.mp4']);
});

const onAir = async () => {
  const e = new Error('This live stream is still on air: it can be downloaded once it has ended');
  e.live = true;
  throw e;
};
const ended = async () => ({formats: []});
const LIVE = {videoId: 'LIVEvideo01', known: true, live: true};
for (const [name, url, live, fullInfo, expect] of [
  ['/watch, live on air: panel opens (shows the error inside)', 'https://www.youtube.com/watch?v=LIVEvideo01', LIVE, onAir, 'inject panel.js'],
  ['/live/, live on air (YouTube confirms): notification, no panel', 'https://www.youtube.com/live/LIVEvideo01', LIVE, onAir, 'notification: This live stream is still on air'],
  ['/live/, player still says live but the stream has ended: panel opens', 'https://www.youtube.com/live/LIVEvideo01', LIVE, ended, 'inject panel.js'],
  ['/live/, player says live, YouTube cannot be asked: panel opens', 'https://www.youtube.com/live/LIVEvideo01', LIVE, async () => {
    throw new Error('network');
  }, 'inject panel.js'],
  ['/live/, ended stream: panel opens', 'https://www.youtube.com/live/LIVEvideo01', {...LIVE, live: false}, onAir, 'inject panel.js'],
  ['/live/, page does not answer: panel opens', 'https://www.youtube.com/live/LIVEvideo01', undefined, onAir, 'inject panel.js'],
  ['/embed/: not a video page', 'https://www.youtube.com/embed/dQw4w9WgXcQ', undefined, undefined, 'notification: Open a YouTube video first'],
  ['home page: not a video page', 'https://www.youtube.com/', undefined, undefined, 'notification: Open a YouTube video first']
]) {
  test('download panel: ' + name, async () => {
    const b = background({live, fullInfo});
    await b.send({method: 'display-panel'}, {tab: {id: 7, url}});
    assert.ok(b.log.some(l => l.startsWith(expect)), b.log.join(' | '));
  });
}

test('expired links: video and audio renewed with one request to YouTube', async () => {
  let calls = 0;
  const fullInfo = async () => {
    calls += 1;
    await new Promise(r => setTimeout(r, 20));
    return {formats: [{itag: 137, url: 'v2'}, {itag: 140, url: 'a2'}]};
  };
  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4'), fullInfo});
  await download(b, {format: V(), dash: 'v'});
  const got = await Promise.all([b.g.refresh(137), b.g.refresh(140), b.g.refresh(137)]);
  assert.deepEqual(got.map(f => f.url), ['v2', 'a2', 'v2']);
  assert.equal(calls, 1);
});

test('diagnostics: last downloads and logged events, newest download first', async () => {
  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4')});
  await download(b, {format: V(), dash: 'v'});
  await b.send({method: 'diag-log', text: 'extract ok via visionos'});
  const d = await b.send({method: 'diagnostics'});
  assert.match(d.ended[0], /itag 399 \(v\): done/);
  assert.ok(d.events.includes('extract ok via visionos'));
});

for (const [name, notifySummary, trouble, expect] of [
  ['summary off (default): nothing added', false, {parts: 2, renewals: 1}, null],
  ['summary on, nothing happened: nothing added', true, {parts: 0, renewals: 0}, null],
  ['summary on: parts and renewal', true, {parts: 2, renewals: 1}, '2 parts downloaded again, expired link renewed'],
  ['summary on: one part', true, {parts: 1, renewals: 0}, '1 part downloaded again'],
  ['summary on: two renewals', true, {parts: 0, renewals: 2}, 'expired link renewed 2 times']
]) {
  test('download-complete notification, ' + name, async () => {
    const files = parts('mp4', 'mp4');
    files.trouble = trouble;
    const b = background({prefs: {...FFMPEG, notifySummary}, files});
    await download(b, {format: V(), dash: 'v'});
    await new Promise(resolve => setTimeout(resolve, 30));
    const done = b.log.find(l => l.startsWith('notification: Clip.mp4'));
    assert.ok(done, b.log.join(' | '));
    const lines = done.split('\n');
    assert.equal(lines.length, expect ? 3 : 2, JSON.stringify(lines));
    if (expect) {
      assert.equal(lines[2], expect);
    }
  });
}

test('YouTube moves to another video during a download: it ends anyway, with badge and notification', async () => {
  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4'), slow: 3});
  // started from the in-page panel; the panel (and its reply channel) is gone when YouTube changes page
  let answered = false;
  b.g.__listenerResponse = null;
  const done = new Promise(resolve => {
    const sender = {tab: {id: 7, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'}};
    b.send({method: 'download', videoId: 'dQw4w9WgXcQ', filename: 'Clip', formats: [], format: V(), dash: 'v'}, sender)
      .then(() => answered = true);
    setTimeout(resolve, 400);
  });
  await new Promise(r => setTimeout(r, 60));
  assert.ok(b.log.includes('badge "1"'), 'badge shows one download running: ' + b.log.join(' | '));
  assert.match(b.g.title, /Clip: \d+%/, 'tooltip shows its progress');
  await done;
  assert.ok(b.log.some(l => l.startsWith('notification: Clip.mp4')), 'completion notification: ' + b.log.join(' | '));
  assert.equal(b.log.filter(l => l.startsWith('badge')).at(-1), 'badge "✓"', 'badge ends with a check mark');
  assert.equal(b.g.badgeTextColor, '#ffffff', 'white text, also on the orange badge');
  assert.ok(answered);
});

test('the badge shows "!" after an error and nothing after a cancel', async () => {
  for (const [outcome, expect] of [['error', 'badge "!"'], ['cancel', 'badge ""']]) {
    const b = background({prefs: FFMPEG});
    b.g.download.get = async () => {
      await new Promise(r => setTimeout(r, 20));
      const e = new Error(outcome === 'error' ? 'Download failed (HTTP 404)' : 'cancelled');
      e.cancelled = outcome === 'cancel';
      throw e;
    };
    await b.send({method: 'download', videoId: 'dQw4w9WgXcQ', filename: 'Clip', formats: [], format: V(), dash: 'v'});
    assert.equal(b.log.filter(l => l.startsWith('badge')).at(-1), expect, outcome + ': ' + b.log.join(' | '));
  }
});

for (const [name, details, prefs, expect] of [
  ['install: the project page opens with the setup banner', {reason: 'install'}, {},
    `tab ${PAGE}?version=${VERSION}&type=install (active)`],
  ['update with the option on: the page opens in the background, with the previous version', {reason: 'update', previousVersion: PREVIOUS}, {faqs: true},
    `tab ${PAGE}?version=${VERSION}&p=${PREVIOUS}&type=update (background)`],
  ['update with the option on, the day after another update: the page opens again', {reason: 'update', previousVersion: PREVIOUS}, {faqs: true, 'last-update': Date.now() - 86400000},
    `tab ${PAGE}?version=${VERSION}&p=${PREVIOUS}&type=update (background)`],
  ['update, option off by default: nothing opens', {reason: 'update', previousVersion: PREVIOUS}, {}, null],
  ['update with the option off: nothing opens', {reason: 'update', previousVersion: PREVIOUS}, {faqs: false}, null],
  ['reload of the same version (e.g. about:debugging): nothing opens', {reason: 'update', previousVersion: VERSION}, {faqs: true}, null],
  ['Firefox update (no new version): nothing opens', {reason: 'browser_update'}, {}, null]
]) {
  test('project page after ' + name, async () => {
    const b = background({prefs});
    b.g.onInstalled(details);
    await new Promise(r => setTimeout(r, 30));
    const tabs = b.log.filter(l => l.startsWith('tab '));
    assert.deepEqual(tabs, expect ? [expect] : []);
  });
}

test('a failed merge makes the options check FFmpeg again; a failed download does not', async () => {
  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4')});
  b.g.ffmpeg.convert = async () => {
    throw new Error('FFmpeg could not be started');
  };
  await download(b, {format: V(), dash: 'v'});
  assert.ok(b.log.includes('storage remove setupCheck'), b.log.join(' | '));

  const c = background({prefs: FFMPEG});
  c.g.download.get = async () => {
    throw new Error('Download failed (HTTP 404)');
  };
  await download(c, {format: V(), dash: 'v'});
  assert.ok(!c.log.includes('storage remove setupCheck'), c.log.join(' | '));
});

for (const [theme, expect] of [['auto', []], ['original', []], ['light', ['icon /data/icons/16.png']], ['dark', ['icon /data/icons/dark/16.png']]]) {
  test(`toolbar icon with the theme "${theme}"`, async () => {
    const b = background({prefs: {theme}});
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(b.log.filter(l => l.startsWith('icon ')), expect);
  });
}
