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
  assert.equal(fill('[file_name].[extension]', details), 'Live at Wembley (Official) - 2024 _4K_');
  assert.equal(fill('[author] - [file_name] ([video_id])', details), 'Queen - Live at Wembley (Official) - 2024 _4K_ (abc123def45)');
  assert.equal(fill('[file_name] [file_name]', {file_name: 'A'}), 'A A');
  assert.equal(fill('', details), details.file_name.replace('[4K]', '_4K_'));
  assert.equal(fill('  ', details), details.file_name.replace('[4K]', '_4K_'));
});

test('pattern: a token with no value goes with the separators before it, the title is never touched', () => {
  const v = {...details, file_name: 'Song -', video_resolution: '', audio_bitrate: 128};
  assert.equal(fill('[file_name] [video_resolution] [audio_bitrate]', v), 'Song - 128');
  assert.equal(fill('[file_name] - [published_date].[extension]', details), 'Live at Wembley (Official) - 2024 _4K_');
  assert.equal(fill('[published_date] - [file_name]', details), 'Live at Wembley (Official) - 2024 _4K_');
  assert.equal(fill('[file_name] [audio_bitrate]', {file_name: 'T', audio_bitrate: undefined}), 'T');
  assert.equal(fill('[file_name] [audio_bitrate]', {file_name: 'T', audio_bitrate: null}), 'T');
});

test('pattern: "$" in a title is kept as it is, brackets cannot become tokens', () => {
  assert.equal(fill('[file_name]', {file_name: '$uicideboy$ $& $1'}), '$uicideboy$ $& $1');
  assert.equal(fill('[file_name] [author]', {file_name: '[author]', author: 'X'}), '_author_ X');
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
    'Live at Wembley _Official_ - 2024 _4K_ 1080p 128 - DASH_V.mp4',
    'Live at Wembley _Official_ - 2024 _4K_ 1080p 128 - DASH_A.mp4'
  ]);
});

test('names: audio alone has no resolution, video without merging has no bitrate, no "undefined"', async () => {
  assert.deepEqual(await names(req('[file_name] [video_resolution] [audio_bitrate]', {format: A, dash: 'a'})),
    ['Live at Wembley _Official_ - 2024 _4K_ 128.mp4']);
  assert.deepEqual(await names(req('[file_name] [video_resolution] [audio_bitrate]', {format: V, dash: 'v'}), {doMerge: false}),
    ['Live at Wembley _Official_ - 2024 _4K_ 1080p - DASH_V.mp4']);
});

test('names: a part keeps its times after the name, an empty result falls back to the video ID', async () => {
  assert.deepEqual(await names(req('[file_name]', {format: A, dash: 'a', clipLabel: '1m00s-2m00s'})),
    ['Live at Wembley _Official_ - 2024 _4K_ - 1m00s-2m00s.mp4']);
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
    'Live at Wembley _Official_ - 2024 _4K_ H.264-AAC - DASH_V.mp4',
    'Live at Wembley _Official_ - 2024 _4K_ H.264-AAC - DASH_A.mp4'
  ]);
  assert.deepEqual(await names(req('[file_name] - [format]', {format: A, dash: 'a'})), ['Live at Wembley _Official_ - 2024 _4K_ - AAC.mp4']);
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
  assert.deepEqual(await names(req('[part] [file_name]', part)), ['1m00s-2m30s Live at Wembley _Official_ - 2024 _4K_.mp4']);
  assert.deepEqual(await names(req('[file_name]', part)), ['Live at Wembley _Official_ - 2024 _4K_ - 1m00s-2m30s.mp4']);
  assert.deepEqual(await names(req('[file_name] - [part]', {format: A, dash: 'a'})), ['Live at Wembley _Official_ - 2024 _4K_.mp4']);
  const today = g.filePattern.today();
  assert.deepEqual(await names(req('[download_date] [file_name]', {format: A, dash: 'a'})), [today + ' Live at Wembley _Official_ - 2024 _4K_.mp4']);
});
