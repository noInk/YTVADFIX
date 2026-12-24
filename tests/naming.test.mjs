// Fix 2026.12.22.1: download.naming, the name checked before a download starts (panel, popup)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {MB, intact, tmpdir, downloadContext, googlevideo, format} from './lib.mjs';

const v = format(137, 3 * MB);
const a = format(140, MB);
const req = (extra = {}) => ({format: v, formats: [v, a], dash: 'v', videoId: 'dQw4w9WgXcQ', filename: 'x',
  pattern: '[file_name] - [video_id]', details: {file_name: 'Live at Wembley', video_id: 'dQw4w9WgXcQ'}, ...extra});
const base = {doMerge: true, opusmixing: false, saveAs: false, savein: '', firefoxDirLength: 0, os: 'linux'};

test('naming: a short name needs nothing, a long one says why and how it would be saved', () => {
  const {download} = downloadContext(tmpdir('naming1'));
  const n = download.naming(req(), base, a);
  assert.equal(n.reason, '');
  assert.equal(n.name, 'Live at Wembley - dQw4w9WgXcQ');
  const long = download.naming(req({details: {file_name: 'あ'.repeat(100), video_id: 'dQw4w9WgXcQ'}}), base, a);
  assert.equal(long.reason, 'bytes');
  assert.equal(long.room, 200);
  assert.match(long.base, /^あ+ - dQw4w9WgXcQ$/);
  assert.equal(long.raw, 'あ'.repeat(100) + ' - dQw4w9WgXcQ');
});

test('naming: Windows paths within 259 characters, in Firefox\'s folder and in "Save merged… in"', () => {
  const {download} = downloadContext(tmpdir('naming2'));
  const title = 'Live at Wembley Stadium 1986 (Full Concert, Remastered) '.repeat(3).trim();
  const win = {...base, os: 'win', firefoxDirLength: 'C:\\Users\\Someone\\Downloads'.length, savein: 'D:\\' + 'Videos\\'.repeat(14)};
  const n = download.naming(req({details: {file_name: title, video_id: 'dQw4w9WgXcQ'}}), win, a);
  assert.equal(n.reason, 'path');
  assert.equal(n.folder, win.savein);
  assert.ok(win.savein.length + 1 + n.name.length + 8 <= 259);
  assert.ok(win.firefoxDirLength + 1 + n.name.length + 24 <= 259);
  assert.ok(n.base.endsWith(' - dQw4w9WgXcQ') && !n.base.includes('…'), n.base);
  // the same on Linux: only the bytes count, and this title fits
  assert.equal(download.naming(req({details: {file_name: title, video_id: 'dQw4w9WgXcQ'}}), {...win, os: 'linux'}, a).reason, '');
  // "Always ask": the dialog chooses the folder and lets the user change the name
  assert.equal(download.naming(req({details: {file_name: title, video_id: 'dQw4w9WgXcQ'}}), {...win, saveAs: true}, a).reason, '');
});

test('naming: a name typed when asked is used as it is, the suffixes still follow it', async () => {
  const dir = tmpdir('naming3');
  const {g, download} = downloadContext(dir);
  g.fetch = googlevideo().fetch;
  const ds = await download.get(req({details: {file_name: 'あ'.repeat(100), video_id: 'dQw4w9WgXcQ'}, name: 'My concert [live]'}),
    {...base, diskParts: false, diskPartSize: 1024});
  const names = Array.from(ds, d => path.basename(d.filename));
  assert.deepEqual(names, ['My concert [live] - DASH_V.mp4', 'My concert [live] - DASH_A.mp4']);
  assert.ok(intact(ds[0].filename, 3 * MB));
  // still too long: shortened anyway, never without its extension
  const n = download.naming(req({name: 'x'.repeat(400)}), base, a);
  assert.equal(n.name.length, 200);
});

test('naming: a folder too long for Windows is said as such, with which one it is', () => {
  const {download} = downloadContext(tmpdir('naming4'));
  const r = req({details: {file_name: 'Live at Wembley Stadium 1986', video_id: 'dQw4w9WgXcQ'}});
  const win = {...base, os: 'win', firefoxDirLength: 27};
  // 200 characters: 50 left, the name fits
  assert.equal(download.naming(r, {...win, savein: 'D:\\' + 'x'.repeat(197)}, a).reason, '');
  // 230: 20 left, a shorter name, still within 259
  const tight = download.naming(r, {...win, savein: 'D:\\' + 'x'.repeat(227)}, a);
  assert.equal(tight.reason, 'path');
  assert.equal(tight.chars, 20);
  // 250: not even 20 left: the folder, "Save merged… in"
  const folder = download.naming(r, {...win, savein: 'D:\\' + 'x'.repeat(247)}, a);
  // a shorter name would not make it fit: the name stays whole (only the 200 bytes count)
  assert.deepEqual([folder.reason, folder.kind, folder.chars, folder.base], ['folder', 'savein', 0, 'Live at Wembley Stadium 1986 - dQw4w9WgXcQ']);
  // Firefox's own folder too long (no "Save merged… in")
  const ff = download.naming(r, {...win, firefoxDirLength: 243}, a);
  assert.deepEqual([ff.reason, ff.kind, ff.folder], ['folder', 'firefox', ''], 'its length only, no folder');
  // a short name fits even a tight folder: nothing to ask
  assert.equal(download.naming(req({details: {file_name: 'Song', video_id: ''}}), {...win, savein: 'D:\\' + 'x'.repeat(220)}, a).reason, '');
});

// Fix 2026.12.23.1: Options › Misc "full-width look-alikes" (off by default)
test('naming: full-width look-alikes, measured before the 200-byte limit; off by default', async () => {
  const dir = tmpdir('naming5');
  const {g, download} = downloadContext(dir);
  const title = 'Song | Live: Part 2? "Best" <x> a/b\\c *';
  const r = req({pattern: '[file_name] - [video_id]', details: {file_name: title, video_id: 'dQw4w9WgXcQ'}});
  // off: the forbidden characters become "_" later, in safeName
  assert.equal(download.naming(r, base, a).base, title + ' - dQw4w9WgXcQ');
  // on: look-alikes in the name itself, and the prompt is told to count them so
  const on = download.naming(r, {...base, fullwidth: true}, a);
  assert.equal(on.base, 'Song ｜ Live： Part 2？ ＂Best＂ ＜x＞ a⧸b⧹c ＊ - dQw4w9WgXcQ');
  assert.equal(on.fullwidth, true);
  // 3 bytes each: a long title with many of them is measured as it will be saved
  const many = download.naming(req({details: {file_name: '|'.repeat(120), video_id: 'dQw4w9WgXcQ'}}), {...base, fullwidth: true}, a);
  assert.equal(many.reason, 'bytes');
  assert.ok(Buffer.byteLength(many.base) <= 200, String(Buffer.byteLength(many.base)));
  // the saved files: look-alikes kept, "%" still "_"
  g.fetch = googlevideo().fetch;
  const ds = await download.get(req({details: {file_name: 'Q&A | 100% live?', video_id: 'dQw4w9WgXcQ'}}),
    {...base, fullwidth: true, diskParts: false, diskPartSize: 1024});
  assert.deepEqual(Array.from(ds, d => path.basename(d.filename)),
    ['Q&A ｜ 100_ live？ - dQw4w9WgXcQ - DASH_V.mp4', 'Q&A ｜ 100_ live？ - dQw4w9WgXcQ - DASH_A.mp4']);
});

test('naming: "Letters, digits and spaces only"; a title with nothing left uses the video ID', () => {
  const {download} = downloadContext(tmpdir('naming6'));
  const r = req({pattern: '[author] - [file_name] - [video_id]', details: {author: 'Queen!', file_name: "Don't Stop (Live '86) | 4K", video_id: 'dQw4w9WgXcQ'}});
  const n = download.naming(r, {...base, nameChars: 'simple'}, a);
  assert.equal(n.base, 'Queen - Dont Stop Live 86 4K - dQw4w9WgXcQ');
  assert.equal(n.mode, 'simple');
  assert.equal(download.naming(req({pattern: '[file_name]', details: {file_name: '🎵🎶'}}), {...base, nameChars: 'simple'}, a).base, 'dQw4w9WgXcQ');
  // a name typed when asked is the user's: not simplified
  assert.equal(download.naming({...r, name: 'Mine (live)!'}, {...base, nameChars: 'simple'}, a).base, 'Mine (live)!');
});
