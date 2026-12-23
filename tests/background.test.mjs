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
const PATTERN = fs.readFileSync(path.join(SRC, 'data/pattern.js'), 'utf8');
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

function background({prefs = {}, files = [], live, fullInfo, slow = 0, os} = {}) {
  const log = [];
  const noop = () => {};
  const ev = () => ({addListener: noop, removeListener: noop});
  let listener;
  const g = context();
  g.chrome = {
    i18n: {getMessage: i18n},
    runtime: {lastError: null, onMessage: {addListener: f => listener = f}, onInstalled: {addListener: f => g.onInstalled = f},
      onUpdateAvailable: {addListener: f => g.onUpdateAvailable = f}, reload: () => log.push('reload'),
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
        log.push(o.file ? 'inject ' + o.file.split('/').pop() : o.code.includes('style.left') ? 'panel left ' + JSON.stringify(/= '(.*?)'/.exec(o.code)[1]) + ' in tab ' + id : 'check panel');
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
    convert: async (bin, cmd, dict) => {
      (g.ffmpegCalls = g.ffmpegCalls || []).push({cmd, dict});
      log.push((dict['%audio'] ? 'merge ' : 'convert ') + dict['%output'].split('/').pop());
    },
    remove: async f => log.push('remove ' + f.length + ' file(s)')
  };
  g.download = {
    clippable: f => Boolean(f && f.initRange && f.indexRange && /^(video|audio)\/(mp4|webm)/.test(f.mimeType || '')),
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
  if (os) {
    g.chrome.runtime.getPlatformInfo = cb => cb({os});
  }
  vm.runInContext(LOCALE, g, {filename: 'data/locale.js'});
  vm.runInContext(PATTERN, g, {filename: 'data/pattern.js'});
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

for (const [name, command, expect] of [
  ['default', undefined, '-b:a 256k'],
  ['the old default (215k), unchanged', '-loglevel error -i %input -map 0:a -c:a aac -b:a 215k %output', '-b:a 256k'],
  ['a command of the user', '-loglevel error -i %input -map 0:a -c:a aac -b:a 160k %output', '-b:a 160k']
]) {
  test('AAC from Opus, command: ' + name, async () => {
    const commands = command ? {toAAC: command} : {};
    const b = background({prefs: {...FFMPEG, toAAC: true, commands}, files: [{id: 3, filename: '/dl/Song.webm', mime: 'audio/webm'}]});
    const r = await download(b, {format: {itag: 251, container: 'webm', mimeType: 'audio/webm; codecs="opus"', codecs: 'opus'}, dash: 'a'});
    assert.ok(r.done, JSON.stringify(r));
    assert.ok(b.g.ffmpegCalls[0].cmd.includes(expect), b.g.ffmpegCalls[0].cmd);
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

test('expired links: video and audio renewed with one request to YouTube, a second renewal reads YouTube again', async () => {
  let calls = 0;
  const fullInfo = async () => {
    calls += 1;
    const n = calls;
    await new Promise(r => setTimeout(r, 20));
    return {formats: [{itag: 137, url: 'v' + (n + 1)}, {itag: 140, url: 'a' + (n + 1)}]};
  };
  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4'), fullInfo});
  await download(b, {format: V(), dash: 'v'});
  const got = await Promise.all([b.g.refresh(137), b.g.refresh(140)]);
  assert.deepEqual(got.map(f => f.url), ['v2', 'a2']);
  assert.equal(calls, 1, 'video and audio together: one request');
  // the same file asks again (its new link was refused too): a new reading, not the same link
  const again = await b.g.refresh(140);
  assert.equal(again.url, 'a3');
  assert.equal(calls, 2);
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

for (const [theme, expect] of [['auto', []], ['light', ['icon /data/icons/16.png']], ['dark', ['icon /data/icons/dark/16.png']]]) {
  test(`toolbar icon with the theme "${theme}"`, async () => {
    const b = background({prefs: {theme}});
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(b.log.filter(l => l.startsWith('icon ')), expect);
  });
}

// only a part of the video (Fix 2026): file name, FFmpeg's cut, refused formats
const CLIP = {initRange: {start: '0', end: '700'}, indexRange: {start: '701', end: '2000'}};
const range = {start: 62 * 60, end: 65 * 60 + 30};
test('part: video + audio merged and cut, times counted from each file\'s first fragment', async () => {
  const files = [
    {id: 1, filename: '/dl/Clip - 1h02m00s-1h05m30s - DASH_V.mp4', mime: 'video/mp4', clipStart: 3718},
    {id: 2, filename: '/dl/Clip - 1h02m00s-1h05m30s - DASH_A.m4a', mime: 'audio/mp4', clipStart: 3715.5}
  ];
  const b = background({prefs: FFMPEG, files});
  const r = await download(b, {format: {...V(), ...CLIP}, dash: 'v', range});
  assert.ok(r.done && !r.warning, JSON.stringify(r));
  const [call] = b.g.ffmpegCalls;
  assert.equal(call.dict['%output'], '/dl/Clip - 1h02m00s-1h05m30s.mp4');
  assert.match(call.cmd, /-ss %from_audio -i %audio -ss %from_video -i %video .* -t %duration %output$/);
  assert.equal(call.dict['%from_video'], '2.000');
  assert.equal(call.dict['%from_audio'], '4.500');
  assert.equal(call.dict['%duration'], '210.000');
});

for (const [name, prefs, vc, ac, out] of [
  ['WebM video + Opus -> .webm', {}, 'webm', 'webm', '.webm'],
  ['"Always save merged files as .mkv"', {mergeMkv: true}, 'mp4', 'mp4', '.mkv']
]) {
  test('part: ' + name + ' starts at the video\'s key frame for both streams (no edit list in WebM/MKV)', async () => {
    const files = [
      {id: 1, filename: '/dl/Clip - 1h02m00s-1h05m30s - DASH_V.' + vc, mime: 'video/' + vc, clipStart: 3718},
      {id: 2, filename: '/dl/Clip - 1h02m00s-1h05m30s - DASH_A.' + ac, mime: 'audio/' + ac, clipStart: 3715.5}
    ];
    const b = background({prefs: {...FFMPEG, ...prefs}, files});
    const r = await download(b, {format: {...V(vc), ...CLIP}, dash: 'v', range});
    assert.ok(r.done && !r.warning, JSON.stringify(r));
    const [call] = b.g.ffmpegCalls;
    assert.ok(call.dict['%output'].endsWith(out), call.dict['%output']);
    assert.equal(call.dict['%from_video'], '0.000');
    assert.equal(call.dict['%from_audio'], '2.500');
    assert.equal(call.dict['%duration'], '212.000', 'from 3718 s (the key frame) to 3930 s');
  });
}

test('part: audio converted to MP3 is cut too', async () => {
  const files = [{id: 1, filename: '/dl/Clip - 2m00s-2m30s - PART.m4a', mime: 'audio/mp4', clipStart: 118}];
  const b = background({prefs: {...FFMPEG, toMP3: true}, files});
  const r = await download(b, {format: {itag: 140, container: 'mp4', mimeType: 'audio/mp4; codecs="mp4a.40.2"', ...CLIP}, dash: 'a',
    range: {start: 120, end: 150}});
  assert.ok(r.done, JSON.stringify(r));
  const [call] = b.g.ffmpegCalls;
  assert.equal(call.dict['%output'], '/dl/Clip - 2m00s-2m30s.mp3');
  assert.match(call.cmd, /^-loglevel error -ss %from_input -i %input .*-t %duration %output$/);
  assert.equal(call.dict['%from_input'], '2.000');
  assert.equal(call.dict['%duration'], '30.000');
});

test('part of a single file, nothing else to do: cut without re-encoding, the downloaded part removed', async () => {
  const files = [{id: 1, filename: '/dl/Clip - 0m10s-0m40s - DASH_V.mp4', mime: 'video/mp4', clipStart: 8}];
  const b = background({prefs: {...FFMPEG, doMerge: false}, files});
  const r = await download(b, {format: {...V(), ...CLIP}, dash: 'v', range: {start: 10, end: 40}});
  assert.ok(r.done && !r.warning, JSON.stringify(r));
  const [call] = b.g.ffmpegCalls;
  assert.equal(call.dict['%output'], '/dl/Clip - 0m10s-0m40s.mp4');
  assert.match(call.cmd, /-c copy -t %duration %output$/);
  assert.ok(b.log.includes('remove 1 file(s)'));
});

test('part without FFmpeg: the fragments are kept, with a warning', async () => {
  const files = [{id: 1, filename: '/dl/Clip - 0m10s-0m40s - DASH_V.mp4', mime: 'video/mp4', clipStart: 8}];
  const b = background({prefs: {...FFMPEG, ffmpeg: '', doMerge: false}, files});
  const r = await download(b, {format: {...V(), ...CLIP}, dash: 'v', range: {start: 10, end: 40}});
  assert.equal(r.warning, messages.message_18.message);
  assert.equal((b.g.ffmpegCalls || []).length, 0);
});

test('part: formats without an index and wrong times are refused before anything starts', async () => {
  const b = background({prefs: FFMPEG, files: []});
  const muxed = await download(b, {format: {itag: 18, container: 'mp4', mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"'}, dash: undefined, range});
  assert.equal(muxed.error, messages.error_range_format.message);
  const noIndex = await download(b, {format: V(), dash: 'v', range});
  assert.equal(noIndex.error, messages.error_range_format.message);
  const backwards = await download(b, {format: {...V(), ...CLIP}, dash: 'v', range: {start: 50, end: 40}});
  assert.equal(backwards.error, messages.error_range_times.message);
});

test('panel arrow: moves the panel of the sender tab, and only with a tab', async () => {
  const b = background({prefs: {}, files: []});
  const tab = {tab: {id: 7, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'}};
  b.send({method: 'panel-side', left: true}, tab);
  b.send({method: 'panel-side', left: false}, tab);
  b.send({method: 'panel-side', left: 'yes'}, tab);
  b.send({method: 'panel-side', left: true});
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(b.log.filter(l => l.startsWith('panel left')), ['panel left "0" in tab 7', 'panel left "" in tab 7', 'panel left "" in tab 7']);
});

// Fix 2026.12.19.1: downloads and extractions from a private window are tagged in the diagnostics,
// and a link YouTube keeps refusing there gets a hint
test('private window: tagged in the diagnostics, refused link gets a hint', async () => {
  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4')});
  b.g.download.get = async () => {
    throw Error('YouTube refused the download link (HTTP 403) and a new one did not help (renewed 3 times already); try again in a few minutes');
  };
  const priv = {tab: {id: 7, incognito: true, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'}};
  const r = await b.send({method: 'download', videoId: 'dQw4w9WgXcQ', filename: 'Clip', formats: [], format: V(), dash: 'a'}, priv);
  assert.match(r.error, /refused the download link .*\. It was started from a private window: close that window, open a new one and try again$/);
  await b.send({method: 'diag-log', text: 'extract ok via visionos'}, priv);
  await b.send({method: 'diag-log', text: 'extract ok via visionos'}, {tab: {id: 8, incognito: false}});
  const d = await b.send({method: 'diagnostics'});
  assert.match(d.ended[0], /itag 399 \(a\), private window: error: YouTube refused/);
  assert.deepEqual(d.events.slice(-2), ['extract ok via visionos (private window)', 'extract ok via visionos']);
  // a normal window: no tag, no hint
  const n = background({prefs: FFMPEG, files: parts('mp4', 'mp4')});
  n.g.download.get = b.g.download.get;
  const r2 = await n.send({method: 'download', videoId: 'dQw4w9WgXcQ', filename: 'Clip', formats: [], format: V(), dash: 'a'}, {tab: {id: 7, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'}});
  assert.doesNotMatch(r2.error, /private/);
  const d2 = await n.send({method: 'diagnostics'});
  assert.doesNotMatch(d2.ended[0], /private/);
});

// Fix 2026.12.21.1: "Always ask" and "Save merged and converted files in"
test('merge after "Save as": the chosen folder and name win over "Save merged and converted files in"', async () => {
  const asked = [{id: 1, filename: '/chosen/My concert, full - DASH_V.mp4', mime: 'video/mp4', asked: true},
    {id: 2, filename: '/dl/Clip - DASH_A.mp4', mime: 'audio/mp4'}];
  const b = background({prefs: {...FFMPEG, savein: '/merged', saveAs: true}, files: asked});
  const r = await download(b, {format: V(), dash: 'v'});
  assert.ok(r.done, JSON.stringify(r));
  assert.equal(b.g.ffmpegCalls[0].dict['%output'], '/chosen/My concert, full.mp4');
  // no dialog: "Save merged and converted files in", with the pattern's name
  const n = background({prefs: {...FFMPEG, savein: '/merged'}, files: parts('mp4', 'mp4')});
  await download(n, {format: V(), dash: 'v'});
  assert.equal(n.g.ffmpegCalls[0].dict['%output'], '/merged/Clip.mp4');
});

// Fix 2026.12.21.1: an update does not stop running downloads
test('update available: installed at once when idle, after the last download otherwise', async () => {
  const idle = background({prefs: FFMPEG, files: parts('mp4', 'mp4')});
  idle.g.onUpdateAvailable();
  assert.ok(idle.log.includes('reload'), 'nothing running: installed now');

  const b = background({prefs: FFMPEG, files: parts('mp4', 'mp4'), slow: 3});
  const run = download(b, {format: V(), dash: 'v'});
  await new Promise(r => setTimeout(r, 30));
  b.g.onUpdateAvailable();
  assert.ok(!b.log.includes('reload'), 'a download is running: the update waits');
  await run;
  await new Promise(r => setTimeout(r, 3200));
  assert.ok(b.log.includes('reload'), 'installed after the download');
});

// Fix 2026.12.22.1: the name checked before a download, and the chain that keeps the length of
// Firefox's download folder right: read from storage (an estimate), corrected from the file Firefox
// has just saved, written only when it changed; the final file fits its real folder
const named = (dir, name) => [{id: 1, filename: dir + '/' + name + ' - DASH_V.mp4', mime: 'video/mp4'},
  {id: 2, filename: dir + '/' + name + ' - DASH_A.mp4', mime: 'audio/mp4'}];
const run = async (stored, files, extra = {}) => {
  const b = background({prefs: {...FFMPEG, firefoxDirLength: stored, ...extra.prefs}, files, os: extra.os});
  const sets = [];
  b.g.chrome.storage.local.set = o => sets.push(o);
  await download(b, {format: V(), dash: 'v', ...extra.req});
  return {b, sets};
};

test('folder length: learned from the saved file, written only when it changed, never the folder', async () => {
  // first download: unknown (0), learned from "/dl" (3 characters)
  let r = await run(0, named('/dl', 'Clip'));
  assert.deepEqual(r.sets.map(o => ({...o})), [{firefoxDirLength: 3}]);
  // the same folder: nothing written
  r = await run(3, named('/dl', 'Clip'));
  assert.deepEqual(r.sets, []);
  // the folder changed in Firefox: corrected after this download
  r = await run(3, named('/home/me/Videos/YouTube', 'Clip'));
  assert.deepEqual(r.sets.map(o => ({...o})), [{firefoxDirLength: 23}]);
  // renamed to a name just as long: the same length, nothing to correct (only the length matters)
  r = await run(23, named('/home/me/Videos/Musica0', 'Clip'));
  assert.deepEqual(r.sets, []);
  // "Save as" for both files (e.g. an audio-only download): the folder chosen in the dialog is not
  // Firefox's: not learned
  const asked = named('/chosen/in/the/dialog', 'Clip').map(f => ({...f, asked: true}));
  r = await run(3, asked);
  assert.deepEqual(r.sets, []);
  // "Always ask" with a merge: the video in the chosen folder, the audio saved without asking in
  // Firefox's folder: learned from the audio; the merged file goes to the chosen folder
  const mixed = [{id: 1, filename: '/chosen/in/the/dialog/Clip - DASH_V.mp4', mime: 'video/mp4', asked: true},
    {id: 2, filename: '/home/me/Downloads/Clip - DASH_A.mp4', mime: 'audio/mp4', asked: false}];
  r = await run(3, mixed);
  assert.deepEqual(r.sets.map(o => ({...o})), [{firefoxDirLength: '/home/me/Downloads'.length}]);
  assert.ok(r.b.g.ffmpegCalls.some(c => c.dict['%output'] === '/chosen/in/the/dialog/Clip.mp4'), 'merged in the chosen folder');
  // a broken stored value counts as unknown
  r = await run('C:/Users/x', named('/dl', 'Clip'));
  assert.deepEqual(r.sets.map(o => ({...o})), [{firefoxDirLength: 3}]);
  assert.ok(!r.sets.some(o => JSON.stringify(o).includes('/')), 'no path ever written');
});

test('final file: on Windows its name fits the real folder, even when the stored length was wrong', async () => {
  const long = 'A'.repeat(120);
  // merged into "Save merged… in", 203 characters: 259 - 203 - 1 - 8 = 47 left for the name
  const savein = 'D:/' + 'x'.repeat(200);
  let r = await run(3, named('/dl', long), {os: 'win', prefs: {savein}});
  assert.deepEqual(r.b.log.filter(l => l.startsWith('merge')), ['merge ' + 'A'.repeat(47) + '.mp4']);
  // into Firefox's own folder (no "Save merged… in"), longer than the stored length said: fitted too
  const dir = 'C:/' + 'y'.repeat(150);
  r = await run(10, named(dir, long), {os: 'win'});
  assert.deepEqual(r.b.log.filter(l => l.startsWith('merge')), ['merge ' + 'A'.repeat(259 - dir.length - 1 - 8) + '.mp4']);
  assert.deepEqual(r.sets.map(o => ({...o})), [{firefoxDirLength: dir.length}]);
  // a folder too long (less than 20 left): the name stays whole, the user was told before
  r = await run(3, named('/dl', long), {os: 'win', prefs: {savein: 'D:/' + 'z'.repeat(240)}});
  assert.deepEqual(r.b.log.filter(l => l.startsWith('merge')), ['merge ' + long + '.mp4']);
  // Linux: no path limit to fit
  r = await run(3, named('/dl', long), {os: 'linux', prefs: {savein}});
  assert.deepEqual(r.b.log.filter(l => l.startsWith('merge')), ['merge ' + long + '.mp4']);
});

// Fix 2026.12.22.1: the name checked before a download; of Firefox's folder only its length is
// kept, in memory, never the folder and never in storage
test('name-check: what download.naming says, nothing with "Always ask"; the stored length of the folder', async () => {
  for (const [saveAs, want] of [[false, 'bytes'], [true, undefined]]) {
    const b = background({prefs: {saveAs, savein: 'D:/Videos'}});
    const seen = [];
    b.g.download.audioFor = () => null;
    b.g.download.naming = (req, p) => {
      seen.push(p);
      return {reason: 'bytes', base: 'Short', raw: 'Long'};
    };
    const r = await b.send({method: 'name-check', videoId: 'dQw4w9WgXcQ', filename: 'Clip', formats: [], format: V(), dash: 'v'});
    assert.equal(r.reason, want);
    assert.equal(seen[0].firefoxDirLength, 0, 'unknown before the first download');
    assert.equal(seen[0].savein, 'D:/Videos');
  }
  // the stored length reaches download.naming; a broken one counts as unknown
  for (const [stored, want] of [[27, 27], ['C:/Users/x', 0], [-4, 0]]) {
    const b = background({prefs: {firefoxDirLength: stored}});
    const seen = [];
    b.g.download.audioFor = () => null;
    b.g.download.naming = (req, p) => {
      seen.push(p);
      return {};
    };
    await b.send({method: 'name-check', videoId: 'x', filename: 'Clip', formats: [], format: V(), dash: 'v'});
    assert.equal(seen[0].firefoxDirLength, want);
  }
});

// Fix 2026.12.23.1: only the marker at the end of the name goes, not the same words in the title
test('merged name: " - PART" or " - DASH_V" inside a title stays, the marker at the end goes', async () => {
  let r = await run(3, named('/dl', 'Concert - PART 2 - DASH_V live'));
  assert.deepEqual(r.b.log.filter(l => l.startsWith('merge')), ['merge Concert - PART 2 - DASH_V live.mp4']);
  const firefoxCopy = [{id: 1, filename: '/dl/Song - DASH_V(1).mp4', mime: 'video/mp4'}, {id: 2, filename: '/dl/Song - DASH_A(1).mp4', mime: 'audio/mp4'}];
  r = await run(3, firefoxCopy);
  assert.deepEqual(r.b.log.filter(l => l.startsWith('merge')), ['merge Song(1).mp4']);
});
