// native.js and ffmpeg.js with the native hosts: the extension's own host
// (io.github.noink.video_audio_extractor_helper), the old native client (com.add0n.node, 1.x and 0.9.x), none, and
// the switch from one to the other. With EXTRACTOR_HELPER=<path to host.js of YTVADFIX-native>, the
// last tests also run the real host, started once per message as Firefox does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn, execFileSync} from 'node:child_process';
import {context, load, tmpdir} from './lib.mjs';
import {handle, host} from './fakehost.mjs';

const HOST = 'io.github.noink.video_audio_extractor_helper';
const LEGACY = 'com.add0n.node';

// native.js + ffmpeg.js; `installed()` says which hosts answer now: a Set of names
const setup = installed => {
  const g = context({navigator: {platform: 'Linux x86_64'}});
  const calls = [];
  const runtime = {
    lastError: null,
    sendNativeMessage(name, msg, cb) {
      calls.push([name, msg.cmd || (msg.script ? 'script' : '?')]);
      const answer = r => setTimeout(() => cb(JSON.parse(JSON.stringify(r))));
      const now = installed();
      if (name === HOST && now.has(HOST)) {
        return host(msg, answer);
      }
      if (name === LEGACY && (now.has(LEGACY) || now.has('legacy-0.9'))) {
        return handle(msg, now.has('legacy-0.9'), answer);
      }
      setTimeout(() => {
        runtime.lastError = {message: 'No such native application ' + name};
        cb(undefined);
        runtime.lastError = null;
      });
    }
  };
  g.chrome = {runtime};
  load(g, 'native.js');
  load(g, 'ffmpeg.js');
  return {g, nativeFS: g.nativeFS, ffmpeg: g.ffmpeg, calls};
};
const touch = (dir, ...names) => names.map(n => {
  fs.writeFileSync(path.join(dir, n), n);
  return path.join(dir, n);
});

test('native host: used for everything, the old client is never asked', async () => {
  const dir = tmpdir('host');
  const {nativeFS, ffmpeg, calls} = setup(() => new Set([HOST, LEGACY]));
  const h = await nativeFS.host();
  assert.equal(h.name, HOST);
  assert.equal(h.legacy, false);
  assert.equal(h.version, '1.0.0');
  touch(dir, 'Song.m4a', 'Song-1.m4a', 'Other.m4a', 'notes.txt');
  // only the names that could clash, filtered by the host
  assert.equal(await ffmpeg.resolve(dir, 'Song', 'm4a'), path.join(dir, 'Song-2.m4a'));
  assert.deepEqual((await nativeFS.dir(dir, 'Song')).files.sort(), ['Song-1.m4a', 'Song.m4a']);
  assert.equal((await nativeFS.stat(path.join(dir, 'Song.m4a'))).file, true);
  assert.equal(await nativeFS.ping(), true);
  // media files only
  await ffmpeg.remove([path.join(dir, 'Other.m4a')]);
  assert.ok(!fs.existsSync(path.join(dir, 'Other.m4a')));
  await assert.rejects(ffmpeg.remove([path.join(dir, 'notes.txt')]), /not a media file/);
  // join: "*.chunkNNN" parts onto a media file
  const [target, p2, p3] = touch(dir, 'Big.mp4', 'Big.mp4.chunk002', 'Big.mp4.chunk003');
  assert.equal(nativeFS.failed(await nativeFS.join([p2, p3], target)), false);
  assert.equal(fs.readFileSync(target, 'utf8'), 'Big.mp4Big.mp4.chunk002Big.mp4.chunk003');
  // FFmpeg only, through the "ffmpeg" command
  await assert.rejects(ffmpeg.convert('/bin/sh', '-c %x', {'%x': 'true'}), /only FFmpeg/);
  assert.deepEqual((await nativeFS.whichFFmpeg('linux')).files, ['/usr/bin/ffmpeg']);
  assert.ok(calls.every(([name]) => name === HOST), JSON.stringify(calls));
  assert.ok(!calls.some(([, cmd]) => cmd === 'exec' || cmd === 'script'));
});

test('old native client 1.x: still works (scripts, exec), until the native host is installed', async () => {
  const dir = tmpdir('legacy');
  let installed = new Set([LEGACY]);
  const {nativeFS, ffmpeg, calls} = setup(() => installed);
  const h = await nativeFS.host();
  assert.equal(h.name, LEGACY);
  assert.equal(h.legacy, true);
  touch(dir, 'Song.m4a', 'Other.m4a');
  assert.deepEqual((await nativeFS.dir(dir, 'Song')).files, ['Song.m4a'], 'filtered here, the old client sends the whole folder');
  assert.equal(await nativeFS.ping(), true);
  assert.equal((await nativeFS.stat(path.join(dir, 'Song.m4a'))).file, true);
  const [target, p2] = touch(dir, 'Big.mp4', 'Big.mp4.chunk002');
  assert.equal(nativeFS.failed(await nativeFS.join([p2], target)), false);
  assert.equal(fs.readFileSync(target, 'utf8'), 'Big.mp4Big.mp4.chunk002');
  await ffmpeg.convert('true', '%x', {'%x': '-version'}); // "exec" runs anything: here "true"
  assert.ok(calls.some(([name, cmd]) => name === LEGACY && cmd === 'exec'));
  // the native host is installed now: used from the next call on, nothing to reset
  installed = new Set([HOST, LEGACY]);
  calls.length = 0;
  await nativeFS.dir(dir, 'Song');
  assert.deepEqual(calls[calls.length - 1], [HOST, 'dir']);
  assert.equal((await nativeFS.host()).name, HOST);
});

test('old native client 0.9.x: legacy commands; no stat, no join (no Large files)', async () => {
  const dir = tmpdir('legacy09');
  const {nativeFS, ffmpeg} = setup(() => new Set(['legacy-0.9']));
  touch(dir, 'Song.m4a');
  assert.equal(await ffmpeg.resolve(dir, 'Song', 'm4a'), path.join(dir, 'Song-1.m4a'));
  assert.equal(await nativeFS.ping(), false);
  assert.ok(nativeFS.failed(await nativeFS.stat(path.join(dir, 'Song.m4a'))));
});

test('no native host: clear errors; a host remembered and then removed is looked for again', async () => {
  let installed = new Set();
  const {nativeFS, ffmpeg} = setup(() => installed);
  assert.equal(await nativeFS.host(), null);
  assert.equal(await nativeFS.ping(), false);
  assert.equal((await nativeFS.spec()).missing, true);
  await assert.rejects(ffmpeg.convert('/usr/bin/ffmpeg', '-version', {}), /error_13/);
  await assert.rejects(ffmpeg.resolve('/tmp', 'Song', 'm4a'), /error_13/);
  // installed, remembered, then uninstalled while the old client is still there
  installed = new Set([HOST, LEGACY]);
  assert.equal((await nativeFS.host()).name, HOST);
  installed = new Set([LEGACY]);
  assert.equal(await nativeFS.ping(), true, 'falls back to the old client at once');
  assert.equal((await nativeFS.host()).name, LEGACY);
});

// the real host (YTVADFIX-native's src/host.js), one process per message like sendNativeMessage
const REAL = process.env.EXTRACTOR_HELPER;
// started as Firefox starts it: the manifest's path and the add-on's ID as arguments
const realHost = (msg, cb, id = '{0db10920-c0eb-4351-9011-72d858fb35c2}') => {
  const p = spawn(process.execPath, [REAL, '/path/to/manifest.json', id]);
  let buf = Buffer.alloc(0);
  p.stdout.on('data', d => {
    buf = Buffer.concat([buf, d]);
    if (buf.length >= 4 && buf.length >= 4 + buf.readUInt32LE(0)) {
      cb(JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString('utf8')));
      p.stdin.end();
    }
  });
  const body = Buffer.from(JSON.stringify(msg), 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32LE(body.length, 0);
  p.stdin.write(Buffer.concat([len, body]));
};
let FFMPEG = '';
try {
  FFMPEG = execFileSync('which', ['ffmpeg']).toString().trim();
}
catch (e) {}

test('real native host: refuses another add-on', {skip: !REAL && 'set EXTRACTOR_HELPER to host.js of YTVADFIX-native'}, async () => {
  const r = await new Promise(resolve => realHost({cmd: 'version'}, resolve, 'other@example.org'));
  assert.equal(r.code, -1009);
  assert.match(r.error, /answers only the add-on/);
});

test('real native host: dir, stat, join, remove, FFmpeg', {skip: !REAL && 'set EXTRACTOR_HELPER to host.js of YTVADFIX-native'}, async () => {
  const dir = tmpdir('real');
  const g = context({navigator: {platform: 'Linux x86_64'}});
  g.chrome = {runtime: {lastError: null, sendNativeMessage: (name, msg, cb) => name === HOST ? realHost(msg, cb) :
    setTimeout(() => cb(undefined))}};
  load(g, 'native.js');
  load(g, 'ffmpeg.js');
  const {nativeFS, ffmpeg} = g;
  const h = await nativeFS.host();
  assert.equal(h.name, HOST);
  assert.match(h.version, /^\d+\.\d+\.\d+$/);
  const spec = await nativeFS.spec();
  assert.equal(spec.separator, '/');
  touch(dir, 'Song.m4a', 'Song-1.m4a', 'Other.webm');
  assert.equal(await ffmpeg.resolve(dir, 'Song', 'm4a'), path.join(dir, 'Song-2.m4a'));
  assert.deepEqual((await nativeFS.dir(dir, 'Song')).files.sort(), ['Song-1.m4a', 'Song.m4a']);
  assert.deepEqual(JSON.parse(JSON.stringify(await nativeFS.stat(dir))), {code: 0, exists: true, file: false, dir: true});
  const [target, p2, p3] = touch(dir, 'Big.mp4', 'Big.mp4.chunk002', 'Big.mp4.chunk003');
  assert.equal(nativeFS.failed(await nativeFS.join([p2, p3], target)), false);
  assert.equal(fs.readFileSync(target, 'utf8'), 'Big.mp4Big.mp4.chunk002Big.mp4.chunk003');
  assert.ok(!fs.existsSync(p2) && !fs.existsSync(p3));
  await ffmpeg.remove([path.join(dir, 'Other.webm')]);
  assert.ok(!fs.existsSync(path.join(dir, 'Other.webm')));
  await assert.rejects(ffmpeg.convert('/bin/sh', '-c true', {}), /only FFmpeg/);
  if (FFMPEG) {
    // the commands the extension sends: a real AAC file converted to MP3, and to AAC
    const src = path.join(dir, 'Tone.m4a');
    execFileSync(FFMPEG, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=d=1', '-c:a', 'aac', src]);
    await ffmpeg.convert(FFMPEG, '-loglevel error -i %input -q:a 0 %output', {'%input': src, '%output': path.join(dir, 'Tone.mp3')});
    assert.ok(fs.statSync(path.join(dir, 'Tone.mp3')).size > 1000);
    await ffmpeg.convert(FFMPEG, '-loglevel error -i %input -map 0:a -c:a aac -b:a 256k %output', {'%input': src, '%output': path.join(dir, 'Tone-1.m4a')});
    assert.ok(fs.statSync(path.join(dir, 'Tone-1.m4a')).size > 1000);
    // what the Helper refuses: filters off its list, other inputs, an existing output
    await ffmpeg.convert(FFMPEG, '-i %input -af volume=2 %output', {'%input': src, '%output': path.join(dir, 'Loud.m4a')});
    assert.ok(fs.statSync(path.join(dir, 'Loud.m4a')).size > 1000, 'a sound filter from the list runs');
    await assert.rejects(ffmpeg.convert(FFMPEG, '-i %input -af amovie=%input %output', {'%input': src, '%output': path.join(dir, 'Other.m4a')}), /filter not allowed in -af: amovie/);
    await assert.rejects(ffmpeg.convert(FFMPEG, '-f lavfi -i sine %output', {'%output': path.join(dir, 'Sine.m4a')}), /format not allowed/);
    await assert.rejects(ffmpeg.convert(FFMPEG, '-i %input %output', {'%input': src, '%output': path.join(dir, 'Tone.mp3')}), /exists already/);
    assert.ok((await nativeFS.whichFFmpeg('linux')).files.includes(FFMPEG));
    const v = await nativeFS.ffmpeg(FFMPEG, ['-version']);
    assert.match(v.stdout, /ffmpeg version/);
  }
});

// the version shown in Options › 1 ("Video and Audio Extractor Helper X found") is the installed
// meta.json's; the Node.js it runs with comes in the same answer (shown on the setup page)
test('real native host: the version shown is meta.json\'s, with the Node.js version', {skip: !REAL && 'set EXTRACTOR_HELPER to host.js of YTVADFIX-native'}, async () => {
  const meta = JSON.parse(fs.readFileSync(path.join(path.dirname(REAL), 'meta.json'), 'utf8'));
  const r = await new Promise(resolve => realHost({cmd: 'version'}, resolve));
  assert.equal(r.version, meta.version);
  assert.equal(r.node, process.versions.node);
  const g = context({navigator: {platform: 'Linux x86_64'}});
  g.chrome = {runtime: {lastError: null, sendNativeMessage: (name, msg, cb) => name === HOST ? realHost(msg, cb) :
    setTimeout(() => cb(undefined))}};
  load(g, 'native.js');
  assert.equal((await g.nativeFS.host(true)).version, meta.version);
});

test('Node.js with a known flaw: 26 before 26.15.1 only', () => {
  const g = context({navigator: {platform: 'Linux x86_64'}});
  g.chrome = {runtime: {lastError: null, sendNativeMessage: (n, m, cb) => setTimeout(() => cb(undefined))}};
  load(g, 'native.js');
  const {oldNode} = g.nativeFS;
  for (const v of ['26.0.0', '26.14.9', '26.15.0']) {
    assert.equal(oldNode(v), true, v);
  }
  for (const v of ['26.15.1', '26.16.0', '27.0.0', '24.12.0', '22.23.5', '', undefined]) {
    assert.equal(oldNode(v), false, String(v));
  }
});
