// Options › 3 · Saving Options (Fix 2026.12.21.1): the file-name pattern and the name of FFmpeg's output
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {MB, tmpdir, context, load, downloadContext, googlevideo, format} from './lib.mjs';

const g = context();
load(g, 'data/pattern.js');
const {fill} = g.filePattern;
const details = {file_name: 'Live at Wembley (Official) - 2024 [4K]', author: 'Queen', video_id: 'abc123def45', published_date: ''};

test('pattern: every token replaced, [extension] dropped, empty pattern means [file_name]', () => {
  assert.equal(fill('[file_name].[extension]', details), 'Live at Wembley (Official) - 2024 [4K]');
  assert.equal(fill('[author] - [file_name] ([video_id])', details), 'Queen - Live at Wembley (Official) - 2024 [4K] (abc123def45)');
  assert.equal(fill('[file_name] [file_name]', {file_name: 'A'}), 'A A');
  assert.equal(fill('', details), details.file_name);
  assert.equal(fill('  ', details), details.file_name);
});

test('pattern: a token with no value goes with the separators before it, the title is never touched', () => {
  const v = {...details, file_name: 'Song -', video_resolution: '', audio_bitrate: 128};
  assert.equal(fill('[file_name] [video_resolution] [audio_bitrate]', v), 'Song - 128');
  assert.equal(fill('[file_name] - [published_date].[extension]', details), 'Live at Wembley (Official) - 2024 [4K]');
  assert.equal(fill('[published_date] - [file_name]', details), 'Live at Wembley (Official) - 2024 [4K]');
  assert.equal(fill('[file_name] [audio_bitrate]', {file_name: 'T', audio_bitrate: undefined}), 'T');
  assert.equal(fill('[file_name] [audio_bitrate]', {file_name: 'T', audio_bitrate: null}), 'T');
});

test('pattern: "$" in a title is kept as it is, brackets cannot become tokens', () => {
  assert.equal(fill('[file_name]', {file_name: '$uicideboy$ $& $1'}), '$uicideboy$ $& $1');
  assert.equal(fill('[file_name] [author]', {file_name: '[author]', author: 'X'}), '[author] X'); // kept, never read as a token
});

// the names download.get gives to the saved files
const names = async (request, extra = {}) => {
  const dir = tmpdir('pattern');
  const {g, download} = downloadContext(dir);
  g.fetch = googlevideo().fetch;
  const ds = await download.get(request, {doMerge: true, opusmixing: false, saveAs: false, diskParts: false, diskPartSize: 1024, ...extra});
  return Array.from(ds, d => path.basename(d.filename));
};
const V = format(137, 2 * MB);
const A = format(140, MB, {qualityLabel: undefined});
const req = (pattern, more) => ({videoId: 'abc123def45', filename: 'shown only', pattern, details, formats: [V, A], ...more});

test('names: video and its audio get the same name, with the video\'s resolution and the audio\'s bitrate', async () => {
  assert.deepEqual(await names(req('[file_name] [video_resolution] [audio_bitrate]', {format: V, dash: 'v'})), [
    'Live at Wembley (Official) - 2024 [4K] 1080p 128 - DASH_V.mp4',
    'Live at Wembley (Official) - 2024 [4K] 1080p 128 - DASH_A.mp4'
  ]);
});

test('names: audio alone has no resolution, video without merging has no bitrate, no "undefined"', async () => {
  assert.deepEqual(await names(req('[file_name] [video_resolution] [audio_bitrate]', {format: A, dash: 'a'})),
    ['Live at Wembley (Official) - 2024 [4K] 128.mp4']);
  assert.deepEqual(await names(req('[file_name] [video_resolution] [audio_bitrate]', {format: V, dash: 'v'}), {doMerge: false}),
    ['Live at Wembley (Official) - 2024 [4K] 1080p - DASH_V.mp4']);
});

test('names: a part keeps its times after the name, an empty result falls back to the video ID', async () => {
  assert.deepEqual(await names(req('[file_name]', {format: A, dash: 'a', clipLabel: '1m00s-2m00s'})),
    ['Live at Wembley (Official) - 2024 [4K] - 1m00s-2m00s.mp4']);
  assert.deepEqual(await names(req('[published_date]', {format: A, dash: 'a'})), ['abc123def45.mp4']);
});

test('names: an older request with the name already filled still works', async () => {
  assert.deepEqual(await names({videoId: 'x', filename: 'Clip [audio_bitrate]', format: A, formats: [A], dash: 'a'}), ['Clip 128.mp4']);
});

// ffmpeg.resolve: a free name for FFmpeg's output
const resolver = (files, sep = '/') => {
  const c = context({navigator: {platform: sep === '\\' ? 'Win32' : 'Linux'}});
  load(c, 'ffmpeg.js');
  c.nativeFS = {dir: async () => ({code: 0, files}), failed: o => !o || o.code !== 0};
  return (p, n, e) => c.ffmpeg.resolve(p, n, e);
};

test('resolve: a title ending in "-" and digits keeps them', async () => {
  assert.equal(await resolver([])('/dl', 'Concert-2024', 'mp4'), '/dl/Concert-2024.mp4');
  assert.equal(await resolver(['Concert-2024.mp4'])('/dl', 'Concert-2024', 'mp4'), '/dl/Concert-2024-1.mp4');
});

test('resolve: only the whole name clashes, case aside', async () => {
  assert.equal(await resolver(['My Concert.mp4'])('/dl', 'Concert', 'mp4'), '/dl/Concert.mp4');
  assert.equal(await resolver(['concert.MP4', 'Concert-1.mp4'])('/dl', 'Concert', 'mp4'), '/dl/Concert-2.mp4');
  assert.equal(await resolver(['/dl/Concert.mp4'])('/dl', 'Concert', 'mp4'), '/dl/Concert-1.mp4');
});

test('resolve: no doubled separator after a folder that ends with one', async () => {
  assert.equal(await resolver([])('/home/me/Videos/', 'A', 'mp4'), '/home/me/Videos/A.mp4');
  assert.equal(await resolver([])('/', 'A', 'mp4'), '/A.mp4');
  const win = resolver([], '\\');
  assert.equal(await win('C:\\Videos\\', 'A', 'mp4'), 'C:\\Videos\\A.mp4');
  assert.equal(await win('C:\\', 'A', 'mp4'), 'C:\\A.mp4');
});

test('[format]: the codecs of the saved file, a video and its audio get both', async () => {
  assert.equal(g.filePattern.codecs({mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"'}), 'H.264-AAC');
  assert.equal(g.filePattern.codecs({mimeType: 'video/webm; codecs="vp09.00.51.08"'}, {mimeType: 'audio/webm; codecs="opus"'}), 'VP9-Opus');
  assert.equal(g.filePattern.codecs({mimeType: 'video/mp4'}, null), '');
  assert.deepEqual(await names(req('[file_name] [format]', {format: V, dash: 'v'})), [
    'Live at Wembley (Official) - 2024 [4K] H.264-AAC - DASH_V.mp4',
    'Live at Wembley (Official) - 2024 [4K] H.264-AAC - DASH_A.mp4'
  ]);
  assert.deepEqual(await names(req('[file_name] - [format]', {format: A, dash: 'a'})), ['Live at Wembley (Official) - 2024 [4K] - AAC.mp4']);
});

test('[published_date]: the day only, nothing when YouTube gives none; [duration]; [download_date]', () => {
  const {date, duration, today, details: d} = g.filePattern;
  assert.equal(date('2024-05-01T07:00:00-07:00'), '2024-05-01');
  assert.equal(date('2024-05-01'), '2024-05-01');
  assert.equal(date('NA'), '');
  assert.equal(date(undefined), '');
  assert.equal(duration(7701), '2h08m21s');
  assert.equal(duration('245'), '4m05s');
  assert.equal(duration(0), '');
  assert.equal(today(new Date(2026, 0, 5)), '2026-01-05');
  assert.deepEqual({...d({title: 'T', author: {name: 'A'}, videoId: 'id', publishDate: 'NA', lengthSeconds: '61'})},
    {file_name: 'T', author: 'A', video_id: 'id', published_date: '', duration: '1m01s'});
  assert.equal(fill('[file_name] - [published_date]', d({title: 'T', author: {name: 'A'}, videoId: 'id', publishDate: 'NA'})), 'T');
});

test('[part]: the times go where the token is, at the end without it, and the token goes when there is no part', async () => {
  const part = {format: A, dash: 'a', clipLabel: '1m00s-2m30s'};
  assert.deepEqual(await names(req('[part] [file_name]', part)), ['1m00s-2m30s Live at Wembley (Official) - 2024 [4K].mp4']);
  assert.deepEqual(await names(req('[file_name]', part)), ['Live at Wembley (Official) - 2024 [4K] - 1m00s-2m30s.mp4']);
  assert.deepEqual(await names(req('[file_name] - [part]', {format: A, dash: 'a'})), ['Live at Wembley (Official) - 2024 [4K].mp4']);
  const today = g.filePattern.today();
  assert.deepEqual(await names(req('[download_date] [file_name]', {format: A, dash: 'a'})), [today + ' Live at Wembley (Official) - 2024 [4K].mp4']);
});

// Fix 2026.12.22.1: at most 200 bytes, the title and the author shortened first, never what follows
test('pattern: fit keeps the name within 200 bytes, short tokens whole', () => {
  const {fit, bytes} = g.filePattern;
  const all = '[file_name] - [author] - [published_date] - [duration] - [video_id] - [video_resolution] - ' +
    '[audio_bitrate] - [format] - [part] - [download_date]';
  const v = {file_name: 'あ'.repeat(100), author: 'B'.repeat(100), published_date: '2024-05-01', duration: '2h08m21s',
    video_id: 'dQw4w9WgXcQ', video_resolution: '2160p60 HDR', audio_bitrate: 160, format: 'VP9-Opus',
    part: '1h00m00s-2h08m21s', download_date: '2026-12-22'};
  const name = fit(all, v);
  assert.ok(bytes(name) <= 200, String(bytes(name)));
  assert.ok(name.endsWith(' - 2024-05-01 - 2h08m21s - dQw4w9WgXcQ - 2160p60 HDR - 160 - VP9-Opus - 1h00m00s-2h08m21s - 2026-12-22'), name);
  assert.match(name, /^あ+ - B+ - 2024/, 'both shortened, neither emptied');
  // short names are not touched; a CJK or emoji title alone is cut between characters
  assert.equal(fit('[file_name]', {file_name: 'Song'}), 'Song');
  assert.equal(fit('[file_name]', {file_name: 'A'.repeat(100)}), 'A'.repeat(100));
  assert.ok(bytes(fit('[file_name]', {file_name: 'あ'.repeat(100)})) <= 200);
  const emoji = fit('[file_name]', {file_name: '😀'.repeat(100)});
  assert.ok(bytes(emoji) <= 200 && /^(😀)+$/u.test(emoji), emoji);
  // text typed in the pattern: cut at the end, within the room left (e.g. for the times of a part)
  assert.ok(bytes(fit('x'.repeat(300) + ' [video_id]', v, 180)) <= 180);
});

test('pattern: fit with a token used more than once shortens it, never empties it', () => {
  const {fit, bytes} = g.filePattern;
  const title = '【歌枠】251 Chill BGM 作業用 SINGING STREAM vtuber karaoke shorts 初見さん歓迎 ゆったり雑談 歌ってみた 2026 冬';
  const five = '[file_name] - [file_name] - [file_name] - [file_name] - [file_name]';
  const name = fit(five, {file_name: title, video_id: 'Chfsf9kQZ5c'}, 186);
  assert.ok(bytes(name) <= 186, String(bytes(name)));
  const parts = name.split(' - ');
  assert.equal(parts.length, 5);
  assert.ok(parts.every(p => p === parts[0] && !p.includes('…') && p.length > 10), name);
  assert.ok(bytes(name) > 150, 'not cut more than needed: ' + bytes(name));
});

// Fix 2026.12.22.1: each token once in the pattern
test('pattern: repeated tokens found, Save keeps only the first, with its separators', () => {
  const {repeated, dedupe} = g.filePattern;
  assert.deepEqual(Array.from(repeated('[file_name] - [author] - [file_name] [video_id] [author]')), ['file_name', 'author']);
  assert.deepEqual(Array.from(repeated('[file_name] - [author]')), []);
  assert.equal(dedupe('[file_name] - [file_name] - [file_name] - [file_name] - [file_name]'), '[file_name]');
  assert.equal(dedupe('[file_name] - [author] - [file_name]'), '[file_name] - [author]');
  assert.equal(dedupe('[author] - [file_name] ([video_id]) [file_name]'), '[author] - [file_name] ([video_id])');
  assert.equal(dedupe('Concerts - [file_name] - live [file_name][file_name]'), 'Concerts - [file_name] - live');
  assert.equal(dedupe('[file_name] - [author]'), '[file_name] - [author]');
});

// Fix 2026.12.24.1: Options › 3 "Characters from the title"
test('pattern: "Letters, digits and spaces only" and the choice of mode', () => {
  const {simple, nameMode, applyMode} = g.filePattern;
  assert.equal(simple('【公式】米津玄師 - 地球儀 | Spinning Globe (Official Video) [4K] 🎵'), '公式 米津玄師 地球儀 Spinning Globe Official Video 4K');
  assert.equal(simple("Don't Stop Me Now (Live at Wembley '86)"), 'Dont Stop Me Now Live at Wembley 86');
  assert.equal(simple('Café – Ñandú, Привет! 1/2'), 'Café Ñandú Привет 1 2');
  assert.equal(simple('e\u0301te\u0301'), 'été', 'decomposed accents kept, as one letter');
  assert.equal(simple('🎵🎶'), '');
  // which mode: the menu, or the checkbox of 2026.12.23.1
  assert.equal(nameMode({}), 'title');
  assert.equal(nameMode({fullwidth: true}), 'fullwidth');
  assert.equal(nameMode({fullwidth: true, nameChars: 'simple'}), 'simple');
  assert.equal(nameMode({nameChars: 'title', fullwidth: true}), 'title');
  assert.equal(nameMode({nameChars: 'bogus'}), 'title');
  // only the title and the channel are simplified; the pattern and the other tokens stay
  const [p, v] = applyMode('[author] - [file_name] ([video_resolution], [published_date])',
    {author: 'Queen!', file_name: 'Live (1986)', video_resolution: '2160p60 HDR', published_date: '2024-05-01'}, 'simple');
  assert.equal(p, '[author] - [file_name] ([video_resolution], [published_date])');
  assert.deepEqual({...v}, {author: 'Queen', file_name: 'Live 1986', video_resolution: '2160p60 HDR', published_date: '2024-05-01'});
});
