// download.get for a part of a file (Fix 2026): the sidx index, the fragments picked for the chosen
// times, and only those bytes downloaded (plus the header)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {MB, content, tmpdir, downloadContext, googlevideo, format} from './lib.mjs';

// a sidx box: refs = [[size, duration], ...]
const sidx = ({version = 0, timescale = 1000, earliest = 0, first = 0, refs}) => {
  const size = 12 + 8 + (version ? 16 : 8) + 4 + refs.length * 12;
  const b = new Uint8Array(size);
  const v = new DataView(b.buffer);
  v.setUint32(0, size);
  b.set([...'sidx'].map(c => c.charCodeAt(0)), 4);
  b[8] = version;
  v.setUint32(12, 1);
  v.setUint32(16, timescale);
  let p = 20;
  if (version) {
    v.setUint32(p + 4, earliest);
    v.setUint32(p + 12, first);
    p += 16;
  }
  else {
    v.setUint32(p, earliest);
    v.setUint32(p + 4, first);
    p += 8;
  }
  v.setUint16(p + 2, refs.length);
  p += 4;
  for (const [length, duration] of refs) {
    v.setUint32(p, length);
    v.setUint32(p + 4, duration);
    v.setUint32(p + 8, 0x90000000);
    p += 12;
  }
  return b;
};

test('sidx: fragments with their times and bytes (version 0 and 1)', () => {
  const {download} = downloadContext(tmpdir('sidx'));
  for (const version of [0, 1]) {
    const box = sidx({version, timescale: 90000, earliest: 0, refs: [[1000, 450000], [2000, 450000], [1500, 225000]]});
    const f = download.sidx(box, 700);
    const start = 700 + box.length;
    assert.deepEqual(JSON.parse(JSON.stringify(f)), [
      {start: 0, end: 5, from: start, to: start + 999},
      {start: 5, end: 10, from: start + 1000, to: start + 2999},
      {start: 10, end: 12.5, from: start + 3000, to: start + 4499}
    ]);
  }
  assert.throws(() => download.sidx(new Uint8Array(40), 0), /error_range_index/);
});

test('pick: the fragments that cover the chosen times', () => {
  const {download} = downloadContext(tmpdir('pick'));
  const f = [0, 1, 2, 3, 4].map(i => ({start: i * 5, end: i * 5 + 5, from: 1000 + i * 100, to: 1099 + i * 100}));
  assert.deepEqual({...download.pick(f, 7, 13)}, {from: 1100, to: 1299, start: 5, count: 2});
  assert.deepEqual({...download.pick(f, 10, 15)}, {from: 1200, to: 1299, start: 10, count: 1}, 'a fragment that ends at the start is not needed');
  assert.deepEqual({...download.pick(f, 0, 99)}, {from: 1000, to: 1499, start: 0, count: 5});
  assert.throws(() => download.pick(f, 30, 40), /error_range_outside/);
});

test('part of a video and its audio: header + the needed fragments only, intact, with where they start', async () => {
  const dir = tmpdir('part');
  const {g, download} = downloadContext(dir);
  // 2 s fragments of 1 MB for the video (60 s), 0.5 MB for the audio; header 700 bytes
  const box = (n, size) => sidx({timescale: 1000, refs: Array.from({length: n}, () => [size, 2000])});
  const vbox = box(30, MB);
  const abox = box(30, MB / 2);
  const layout = b => ({initEnd: 699, indexStart: 700, indexEnd: 699 + b.length, data: 700 + b.length});
  const vl = layout(vbox);
  const al = layout(abox);
  const fmt = (itag, l, size) => format(itag, l.data + 30 * size, {
    initRange: {start: '0', end: String(l.initEnd)},
    indexRange: {start: String(l.indexStart), end: String(l.indexEnd)}
  });
  const v = fmt(137, vl, MB);
  const a = fmt(140, al, MB / 2);
  const server = googlevideo(({start, end, url}) => {
    const itag = url.searchParams.get('itag');
    const [l, b] = itag === '137' ? [vl, vbox] : [al, abox];
    if (start === l.indexStart && end === l.indexEnd) {
      return {ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => b.buffer.slice(0)};
    }
    return null;
  });
  g.fetch = server.fetch;
  const request = {format: v, formats: [v, a], dash: 'v', filename: 'Clip - 0m09s-0m15s', videoId: 'dQw4w9WgXcQ', range: {start: 9, end: 15}};
  const pcs = [];
  const ds = await download.get(request, {doMerge: true, opusmixing: false, saveAs: false, diskParts: false, diskPartSize: 1024},
    p => pcs.push(p.current / p.total));
  assert.equal(ds.length, 2);
  // 9-15 s: fragments 4..7 (8-10, 10-12, 12-14, 14-16 s), starting at 8 s
  for (const [d, l, size] of [[ds[0], vl, MB], [ds[1], al, MB / 2]]) {
    assert.equal(d.clipStart, 8);
    const got = fs.readFileSync(d.filename);
    const from = l.data + 4 * size;
    const want = Buffer.concat([Buffer.from(content(0, l.initEnd + 1)), Buffer.from(content(from, 4 * size))]);
    assert.equal(got.length, want.length);
    assert.ok(got.equals(want), 'header + 4 fragments, byte for byte');
  }
  assert.match(ds[0].filename, /Clip - 0m09s-0m15s - DASH_V\.mp4$/);
  // nothing outside the header, the index and those fragments was asked
  for (const r of server.log) {
    const l = new URL(r.url).searchParams.get('itag') === '137' ? vl : al;
    const size = l === vl ? MB : MB / 2;
    const ok = r.end <= l.indexEnd || (r.start >= l.data + 4 * size && r.end < l.data + 8 * size);
    assert.ok(ok, `unexpected range ${r.start}-${r.end}`);
  }
  assert.ok(pcs.every((p, i) => !i || p >= pcs[i - 1]), 'monotonic progress');
  assert.equal(pcs.at(-1), 1);
});

test('part with times outside the video: clear error, nothing left', async () => {
  const dir = tmpdir('outside');
  const {g, download} = downloadContext(dir);
  const box = sidx({timescale: 1000, refs: [[MB, 2000], [MB, 2000]]});
  const v = format(140, 700 + box.length + 2 * MB, {
    initRange: {start: '0', end: '699'},
    indexRange: {start: '700', end: String(699 + box.length)}
  });
  g.fetch = googlevideo(({start}) => start === 700 ?
    {ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => box.buffer.slice(0)} : null).fetch;
  await assert.rejects(download.get({format: v, formats: [v], dash: 'a', filename: 'Clip', videoId: 'x', range: {start: 10, end: 20}},
    {doMerge: true, saveAs: false, diskParts: false}), /error_range_outside/);
  assert.deepEqual(fs.readdirSync(dir).filter(f => f !== 'Chosen'), []);
});

// WebM (Fix 2026): EBML elements, a header (EBML header + start of the Segment: SeekHead, Info,
// Tracks) and Cues that point to the clusters
const vint = n => { // size as an 8-byte vint, like YouTube's files
  const b = [0x01];
  for (let i = 6; i >= 0; i -= 1) {
    b.push(Math.floor(n / 256 ** i) % 256);
  }
  return b;
};
const el = (id, body) => {
  const idBytes = [];
  for (let v = id; v; v = Math.floor(v / 256)) {
    idBytes.unshift(v % 256);
  }
  return [...idBytes, ...vint(body.length), ...body];
};
const uint = (id, v) => {
  const b = [];
  do {
    b.unshift(v % 256);
    v = Math.floor(v / 256);
  } while (v);
  return el(id, b);
};
// clusters: [[time in ms, size], ...]; returns the file's header, Cues, where the clusters start
const webm = (clusters, scale = 1000000) => {
  const seekHead = el(0x114D9B74, el(0x4DBB, [...uint(0x53AB, 0x1C53BB6B), ...uint(0x53AC, 999)]));
  const info = el(0x1549A966, [...uint(0x2AD7B1, scale), ...el(0x4489, [0x47, 0x6a, 0x60, 0])]);
  const tracks = el(0x1654AE6B, el(0xAE, uint(0xD7, 1)));
  const segmentBody = [...seekHead, ...info, ...tracks];
  const ebml = el(0x1A45DFA3, uint(0x4282, 0x7765)); // DocType "we" (enough here)
  const segmentHeader = [0x18, 0x53, 0x80, 0x67, ...vint(123456789)];
  const head = new Uint8Array([...ebml, ...segmentHeader, ...segmentBody]);
  const segmentData = ebml.length + segmentHeader.length;
  // the Cues come right after the header; then the clusters, at positions counted from segmentData
  const build = cuesLength => {
    let pos = head.length + cuesLength - segmentData;
    const points = clusters.map(([time, size]) => {
      const p = el(0xBB, [...uint(0xB3, time), ...el(0xB7, [...uint(0xF7, 1), ...uint(0xF1, pos)])]);
      pos += size;
      return p;
    });
    return new Uint8Array(el(0x1C53BB6B, points.flat()));
  };
  let cues = build(0);
  cues = build(cues.length);
  cues = build(cues.length);
  return {head, cues, data: head.length + cues.length, segmentData};
};

test('WebM Cues: clusters with their times and bytes; header ready for some clusters only', () => {
  const {download} = downloadContext(tmpdir('cues'));
  const w = webm([[0, 1000], [5000, 2000], [10000, 1500]]);
  const length = w.data + 4500;
  const {fragments, head} = download.cues(w.head, w.cues, length, 12.5);
  assert.deepEqual(JSON.parse(JSON.stringify(fragments)), [
    {start: 0, end: 5, from: w.data, to: w.data + 999},
    {start: 5, end: 10, from: w.data + 1000, to: w.data + 2999},
    {start: 10, end: 12.5, from: w.data + 3000, to: length - 1}
  ]);
  // other time units (TimecodeScale): 1 unit = 0.5 ms
  const half = webm([[0, 10], [4000, 10]], 500000);
  assert.equal(download.cues(half.head, half.cues, half.data + 20, 0).fragments[1].start, 2);
  // the header: same length, Segment of unknown size, the SeekHead turned into a Void of the same
  // length, the rest unchanged
  assert.equal(head.length, w.head.length);
  const segment = download.ebml(head, download.ebml(head, 0).end);
  assert.equal(segment.id, 0x18538067);
  assert.equal(segment.size, Infinity);
  const first = download.ebml(head, segment.data);
  const original = download.ebml(w.head, segment.data);
  assert.equal(first.id, 0xEC);
  assert.equal(first.end, original.end);
  assert.deepEqual([...head.slice(first.end)], [...w.head.slice(original.end)]);
  // not a WebM header, or not Cues
  assert.throws(() => download.cues(new Uint8Array(64), w.cues, length, 0), /error_range_index/);
  assert.throws(() => download.cues(w.head, new Uint8Array([0xBB, 0x80]), length, 0), /error_range_index/);
});

test('part of a WebM video and its Opus audio: changed header + the needed clusters only', async () => {
  const dir = tmpdir('part-webm');
  const {g, download} = downloadContext(dir);
  // 5 s clusters of 1 MB (video) and 0.25 MB (audio), 60 s
  const build = size => {
    const w = webm(Array.from({length: 12}, (_, i) => [i * 5000, size]));
    return {...w, size, length: w.data + 12 * size};
  };
  const V = build(MB);
  const A = build(MB / 4);
  const fmt = (itag, w, mimeType) => format(itag, w.length, {
    mimeType, container: 'webm', approxDurationMs: '60000',
    initRange: {start: '0', end: String(w.head.length - 1)},
    indexRange: {start: String(w.head.length), end: String(w.data - 1)}
  });
  const v = fmt(248, V, 'video/webm; codecs="vp9"');
  const a = fmt(251, A, 'audio/webm; codecs="opus"');
  const server = googlevideo(({start, end, url}) => {
    const w = url.searchParams.get('itag') === '248' ? V : A;
    const reply = b => ({ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)});
    if (start === 0 && end === w.head.length - 1) {
      return reply(w.head);
    }
    if (start === w.head.length && end === w.data - 1) {
      return reply(w.cues);
    }
    return null;
  });
  g.fetch = server.fetch;
  const request = {format: v, formats: [v, a], dash: 'v', filename: 'Clip - 0m12s-0m22s', videoId: 'dQw4w9WgXcQ', range: {start: 12, end: 22}};
  const ds = await download.get(request, {doMerge: true, opusmixing: false, saveAs: false, diskParts: false, diskPartSize: 1024}, () => {});
  assert.equal(ds.length, 2);
  assert.match(ds[1].filename, /DASH_A\.webm$/, 'the Opus audio goes with the WebM video');
  // 12-22 s: clusters 2..4 (10-15, 15-20, 20-25 s), starting at 10 s
  for (const [d, w] of [[ds[0], V], [ds[1], A]]) {
    assert.equal(d.clipStart, 10);
    const got = fs.readFileSync(d.filename);
    const head = download.cues(w.head, w.cues, w.length, 60).head;
    const want = Buffer.concat([Buffer.from(head), Buffer.from(content(w.data + 2 * w.size, 3 * w.size))]);
    assert.ok(got.equals(want), 'changed header + 3 clusters, byte for byte');
  }
  assert.match(ds[0].filename, /Clip - 0m12s-0m22s - DASH_V\.webm$/);
  for (const r of server.log) {
    const w = new URL(r.url).searchParams.get('itag') === '248' ? V : A;
    assert.ok(r.end < w.data || (r.start >= w.data + 2 * w.size && r.end < w.data + 5 * w.size), `unexpected range ${r.start}-${r.end}`);
  }
});
