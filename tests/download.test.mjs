// download.get: ranges, memory and disk modes, "Save as", cancel, and network trouble
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {MB, delay, intact, tmpdir, downloadContext, googlevideo, format, messages} from './lib.mjs';
import {hostLog} from './fakehost.mjs';

const VSIZE = 45 * MB + 123;
const ASIZE = 3 * MB + 7;
const prefs = (extra = {}) => ({doMerge: true, opusmixing: false, saveAs: false, diskParts: false, diskPartSize: 1024, ...extra});
const merge = () => {
  const v = format(137, VSIZE);
  const a = format(140, ASIZE);
  return {format: v, formats: [v, a], dash: 'v', filename: 'Clip', videoId: 'dQw4w9WgXcQ'};
};
const files = dir => fs.readdirSync(dir).filter(f => f !== 'Chosen').sort();

test('video + audio in memory: both files intact, progress never goes back', async () => {
  const dir = tmpdir('memory');
  const {g, download} = downloadContext(dir);
  g.fetch = googlevideo().fetch;
  const pcs = [];
  const ds = await download.get(merge(), prefs(), p => pcs.push(p.current / p.total), undefined);
  assert.equal(ds.length, 2);
  assert.ok(intact(ds[0].filename, VSIZE));
  assert.ok(intact(ds[1].filename, ASIZE));
  assert.ok(pcs.every((p, i) => !i || p >= pcs[i - 1]), 'monotonic progress');
  assert.deepEqual({...ds.trouble}, {parts: 0, renewals: 0}, 'nothing to summarise');
  assert.equal(pcs.at(-1), 1);
});

for (const native of ['host', 'legacy']) {
  test('large files: parts joined by the ' + (native === 'host' ? 'native host' : 'old native client 1.x') + ' into one intact file, no parts left', async () => {
    const dir = tmpdir('disk-' + native);
    const {g, download, dl} = downloadContext(dir, {native});
    g.fetch = googlevideo().fetch;
    const v = format(137, 250 * MB + 123);
    const ds = await download.get({format: v, formats: [v], dash: 'a', filename: 'Big'}, prefs({diskParts: true, diskPartSize: 100}));
    assert.ok(intact(ds[0].filename, 250 * MB + 123));
    assert.deepEqual(files(dir), ['Big.mp4']);
    assert.equal(Object.keys(dl.items).length, 1, 'only the final file stays in the downloads list');
  });
}

test('cancel: rejected as cancelled, nothing left on disk or in the downloads list', async () => {
  const dir = tmpdir('cancel');
  const {g, download, dl} = downloadContext(dir);
  g.fetch = googlevideo(() => null, {wait: 10}).fetch;
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), 100);
  await assert.rejects(download.get(merge(), prefs(), () => {}, ctl.signal), e => e.cancelled === true);
  await delay(100);
  assert.deepEqual(files(dir), []);
  assert.equal(Object.keys(dl.items).length, 0);
});

test('"Save as": one dialog per download, opened after the first 10 MB with the native host', async () => {
  const dir = tmpdir('saveas');
  let requested = 0;
  let atDialog = -1;
  const {g, download, dl} = downloadContext(dir, {onDownload: o => o.saveAs && (atDialog = requested)});
  const gv = googlevideo();
  g.fetch = async (...a) => {
    requested += 1;
    return gv.fetch(...a);
  };
  const ds = await download.get(merge(), prefs({saveAs: true}));
  assert.deepEqual(dl.dialogs, ['Clip - DASH_V.mp4']);
  assert.ok(atDialog <= 3, 'dialog after the first ranges, not at the end (' + atDialog + ' requests)');
  assert.ok(intact(ds[0].filename, VSIZE), 'video intact');
  assert.equal(path.dirname(ds[0].filename), dl.chosen);
  assert.deepEqual(fs.readdirSync(dl.chosen), ['Clip - DASH_V.mp4'], 'no parts left in the chosen folder');
});

// "Large files" joins the parts only into a video or audio file, and only files Firefox saved as
// they were saved (download.JOINABLE, the same list as the native host)
for (const [name, ok] of [['Concerto', false], ['Concerto.txt', false], ['Concerto.mkv', true], ['Concerto.MP4', true]]) {
  test('"Save as" + Large files, name typed in the dialog "' + name + '": ' + (ok ? 'joined' : 'stopped after the first 10 MB, nothing left'), async () => {
    const dir = tmpdir('saveas-name');
    let requested = 0;
    const {g, download, dl} = downloadContext(dir, {saveAsName: name});
    const gv = googlevideo();
    g.fetch = async (...a) => {
      requested += 1;
      return gv.fetch(...a);
    };
    hostLog.length = 0;
    const v = format(137, 250 * MB + 123);
    const job = download.get({format: v, formats: [v], dash: 'a', filename: 'Big'}, prefs({saveAs: true, diskParts: true, diskPartSize: 100}));
    if (ok) {
      const ds = await job;
      assert.ok(intact(ds[0].filename, 250 * MB + 123));
      assert.deepEqual(fs.readdirSync(dl.chosen), [name]);
      assert.deepEqual(files(dir), [], 'no parts left');
      assert.ok(hostLog.some(m => m.cmd === 'join'));
      return;
    }
    await assert.rejects(job, e => e.message === 'error_join_name');
    assert.ok(requested <= 3, 'stopped after the first ranges, not the whole file (' + requested + ' requests)');
    await delay(50);
    assert.deepEqual(fs.readdirSync(dl.chosen), [], 'the first 10 MB removed (through Firefox)');
    assert.deepEqual(files(dir), []);
    assert.equal(Object.keys(dl.items).length, 0);
    assert.ok(!hostLog.some(m => m.cmd === 'join'), 'the native host is never asked');
    assert.ok(messages.error_join_name.message.includes('.mp4'));
  });
}

for (const [what, change] of [
  ['moved or renamed', item => item.filename = item.filename + '.moved'],
  ['removed', item => item.exists = false],
  ['of another size', item => item.fileSize += 1]
]) {
  test('Large files: a part ' + what + ' after Firefox saved it: nothing joined, the host never asked', async () => {
    const dir = tmpdir('disk-check');
    let saved = 0;
    const {g, download, dl} = downloadContext(dir, {onDownload: (o, item) => {
      saved += 1;
      if (saved === 2) { // the second part: changed once Firefox has finished it
        const t = setInterval(() => {
          if (item.state === 'complete') {
            clearInterval(t);
            change(item);
          }
        }, 1);
      }
    }});
    g.fetch = googlevideo().fetch;
    hostLog.length = 0;
    const v = format(137, 250 * MB + 123);
    await assert.rejects(download.get({format: v, formats: [v], dash: 'a', filename: 'Big'}, prefs({diskParts: true, diskPartSize: 100})),
      e => e.message === 'error_join_check');
    assert.ok(!hostLog.some(m => m.cmd === 'join'));
    assert.equal(Object.keys(dl.items).length, 0, 'what this download saved is removed through Firefox');
  });
}

test('"Save as" without native host: still one dialog, at the end', async () => {
  const dir = tmpdir('saveas-nonative');
  const {g, download, dl} = downloadContext(dir, {native: false});
  g.fetch = googlevideo().fetch;
  const ds = await download.get(merge(), prefs({saveAs: true}));
  assert.equal(dl.dialogs.length, 1);
  assert.ok(intact(ds[0].filename, VSIZE));
});

test('closing the "Save as" dialog cancels the download and removes the audio part', async () => {
  const dir = tmpdir('saveas-close');
  const {g, download} = downloadContext(dir, {closeDialog: true});
  g.fetch = googlevideo().fetch;
  await assert.rejects(download.get(merge(), prefs({saveAs: true})), e => e.cancelled === true);
  await delay(100);
  assert.deepEqual(files(dir), []);
});

test('video-only format with no separate audio: video saved alone, flagged noAudio', async () => {
  const dir = tmpdir('noaudio');
  const {g, download} = downloadContext(dir);
  g.fetch = googlevideo().fetch;
  const v = format(137, VSIZE);
  const ds = await download.get({format: v, formats: [v], dash: 'v', filename: 'Clip'}, prefs());
  assert.equal(ds.length, 1);
  assert.equal(ds.noAudio, true);
});

// network trouble on a 35 MB file (4 ranges)
const SIZE = 35 * MB + 4321;
const trouble = async (hooks, {refresh, cancelAt} = {}) => {
  const dir = tmpdir('net');
  const {g, download} = downloadContext(dir);
  download.STALL = 300;
  download.BACKOFF = 20;
  const gv = googlevideo(hooks);
  g.fetch = gv.fetch;
  const f = format(140, SIZE);
  const ctl = new AbortController();
  if (cancelAt) {
    setTimeout(() => ctl.abort(), cancelAt);
  }
  const run = download.get({format: f, formats: [f], dash: 'a', filename: 'Song'}, prefs(), () => {}, ctl.signal, refresh);
  return {run, gv, dir, download};
};
const http = status => ({ok: false, status, headers: new Headers()});

test('a range that fails with network errors is tried again', async () => {
  const {run, gv} = await trouble(({n, start}) => {
    if (n <= 2 && start % (10 * MB) === 0) {
      throw new TypeError('NetworkError when attempting to fetch resource.');
    }
  });
  const ds = await run;
  assert.ok(intact(ds[0].filename, SIZE));
  assert.equal(gv.log.length, 12);
  assert.deepEqual({...ds.trouble}, {parts: 4, renewals: 0}, 'summary: 4 parts retried');
});

test('a connection cut halfway resumes from the missing bytes only', async () => {
  const {run, gv} = await trouble(({start, n, signal}) => {
    if (start === 10 * MB && n === 1) {
      let sent = 0;
      return {ok: true, status: 200, headers: new Headers({'content-length': String(10 * MB)}), body: new ReadableStream({
        async pull(c) {
          if (sent >= 5 * MB) {
            return c.error(new TypeError('NetworkError: connection reset'));
          }
          const {content} = await import('./lib.mjs');
          c.enqueue(content(start + sent, MB));
          sent += MB;
        }
      })};
    }
  });
  const [d] = await run;
  assert.ok(intact(d.filename, SIZE));
  assert.ok(gv.log.some(r => r.start === 15 * MB), 'second request starts at 15 MB');
});

test('a stalled connection is dropped and tried again', async () => {
  const {run, gv} = await trouble(({start, n, signal}) => {
    if (start === 20 * MB && n === 1) {
      return {ok: true, status: 200, headers: new Headers({'content-length': String(10 * MB)}), body: new ReadableStream({
        pull: c => new Promise(r => signal.addEventListener('abort', () => {
          c.error(new DOMException('aborted', 'AbortError'));
          r();
        }))
      })};
    }
  });
  const [d] = await run;
  assert.ok(intact(d.filename, SIZE));
  assert.equal(gv.log.filter(r => r.start === 20 * MB).length, 2);
});

test('an expired link is renewed once for all ranges and the download goes on', async () => {
  let expire = 1;
  let ok = 0;
  let renewals = 0;
  const refresh = async itag => {
    renewals += 1;
    await delay(20);
    return format(itag, SIZE, {url: 'https://r1.googlevideo.com/videoplayback?itag=140&expire=2'});
  };
  const {run, download} = await trouble(({url}) => {
    if (Number(url.searchParams.get('expire')) < expire) {
      return http(403);
    }
    ok += 1;
    if (ok === 2) {
      expire = 2;
    }
  }, {refresh});
  const ds = await run;
  assert.ok(intact(ds[0].filename, SIZE));
  assert.equal(renewals, 1);
  assert.equal(ds.trouble.renewals, 1, 'summary: one renewal');
  assert.ok(download.events.some(e => /link renewed/.test(e)));
});

test('expired link that cannot be renewed: clear error, nothing left', async () => {
  const refresh = async () => {
    throw new Error('Sign in to confirm');
  };
  const {run, dir} = await trouble(() => http(403), {refresh});
  await assert.rejects(run, /refused the download link \(HTTP 403\) and a new one did not help \(Sign in to confirm\)/);
  await delay(50);
  assert.deepEqual(files(dir), []);
});

test('renewed link for a different file is refused', async () => {
  const refresh = async itag => format(itag, SIZE + 1, {url: 'https://r1.googlevideo.com/videoplayback?itag=140&expire=2'});
  const {run} = await trouble(({url}) => url.searchParams.get('expire') === '1' ? http(403) : null, {refresh});
  await assert.rejects(run, /no longer offers the same file/);
});

test('HTTP 404 is not tried again', async () => {
  const {run, gv} = await trouble(() => http(404));
  await assert.rejects(run, /HTTP 404/);
  assert.ok(gv.log.length <= 3);
});

test('HTTP 503 is tried 5 times, then fails', async () => {
  const {run} = await trouble(() => http(503));
  await assert.rejects(run, /after 5 attempts \(HTTP 503\)/);
});

test('cancel while waiting to try again', async () => {
  const {run, dir, download} = await trouble(() => http(503), {cancelAt: 60});
  download.BACKOFF = 10000;
  const t = Date.now();
  await assert.rejects(run, e => e.cancelled === true);
  assert.ok(Date.now() - t < 2000, 'stops at once');
  await delay(50);
  assert.deepEqual(files(dir), []);
});

// Fix 2026.12.19.1: some links refuse every byte past a point of the file (HTTP 403 at once, also
// for a tiny range); a new reading from YouTube gives a link that works
test('a link that refuses part of the file is replaced by a new reading, not by the same link', async () => {
  let readings = 0;
  const refresh = async itag => {
    readings += 1;
    await delay(10);
    // the first new reading is capped as well, the second works
    return format(itag, SIZE, {url: 'https://r1.googlevideo.com/videoplayback?itag=140&expire=1&cap=' + (readings === 1 ? 1 : 0)});
  };
  const {run, download} = await trouble(({url, start}) => {
    const capped = !url.searchParams.has('cap') || url.searchParams.get('cap') === '1';
    return capped && start >= 10 * MB ? http(403) : null;
  }, {refresh});
  const ds = await run;
  assert.ok(intact(ds[0].filename, SIZE));
  assert.equal(readings, 2);
  assert.ok(download.events.some(e => /link renewed itag 140 after HTTP 403 at 10\.0 MB/.test(e)), download.events.join(' | '));
});

test('a renewal that gives back the same link stops with a clear error', async () => {
  const refresh = async itag => format(itag, SIZE);
  const {run} = await trouble(({start}) => start >= 10 * MB ? http(403) : null, {refresh});
  await assert.rejects(run, /refused the download link \(HTTP 403\) and a new one did not help \(YouTube gave the same link again\)/);
});

test('"Save as": the video is marked as saved where the user chose, its audio is not', async () => {
  const dir = tmpdir('asked');
  const {g, download} = downloadContext(dir);
  g.fetch = googlevideo().fetch;
  const ds = await download.get(merge(), prefs({saveAs: true}));
  assert.deepEqual(Array.from(ds, d => d.asked), [true, false]);
  const plain = await download.get(merge(), prefs());
  assert.deepEqual(Array.from(plain, d => d.asked), [false, false]);
});

// Fix 2026.12.22.1: a long name keeps " - DASH_V", " - DASH_A" and the extension (they used to be cut
// at 240 characters, so the video and its audio could get the same name and no extension)
test('download: a long name keeps the suffixes and the extension, within 255 bytes', async () => {
  const dir = tmpdir('longname');
  const {g, download} = downloadContext(dir);
  g.fetch = googlevideo().fetch;
  const request = {...merge(), pattern: '[file_name] - [author] - [video_id] - [download_date]',
    details: {file_name: 'あ'.repeat(100), author: 'チ'.repeat(100), video_id: 'dQw4w9WgXcQ'}};
  const ds = await download.get(request, prefs());
  const names = ds.map(d => path.basename(d.filename));
  assert.match(names[0], /^あ+ - チ+ - dQw4w9WgXcQ - \d{4}-\d{2}-\d{2} - DASH_V\.mp4$/);
  assert.match(names[1], /^あ+ - チ+ - dQw4w9WgXcQ - \d{4}-\d{2}-\d{2} - DASH_A\.mp4$/);
  for (const n of names) {
    assert.ok(Buffer.byteLength(n + '.chunk001') <= 255, n);
  }
  assert.ok(intact(ds[0].filename, VSIZE) && intact(ds[1].filename, ASIZE));
});

// Fix 2026.12.23.1: only the characters that must go
test('download: safeName replaces only what Windows or Firefox refuse, the rest stays', () => {
  const {download} = downloadContext(tmpdir('safe'));
  const keep = "Artist - Song (Official Video) [4K] Rock & Roll! Don't stop, #1 + 2 = 3; ~@$^{}`";
  assert.equal(download.safeName(keep), keep);
  assert.equal(download.safeName('A\\B/C:D*E?F"G<H>I|J%K'), 'A_B_C_D_E_F_G_H_I_J_K');
  assert.equal(download.safeName('tab\there\nnew\u0000\u007f\u009f'), 'tab_here_new___');
  assert.equal(download.safeName('evil\u202Egpj.exe \u200Fmark\u2066x\u2069'), 'evilgpj.exe markx');
  assert.equal(download.safeName('...hidden'), 'hidden');
  assert.equal(download.safeName(' .hack//Sign'), 'hack__Sign');
  // refused by downloads.download (Firefox bug 2030811): Unicode spaces become spaces, the
  // invisible ones go; zero-width joiners in emoji (U+200D) and Japanese text stay
  assert.equal(download.safeName('Titre\u00a0: live\u202fmix\u3000東京'), 'Titre _ live mix 東京');
  assert.equal(download.safeName('soft\u00adhy\u200bphen\u2060x\ufeff'), 'softhyphenx');
  assert.equal(download.safeName('family 👨\u200d👩\u200d👧 カタカナ'), 'family 👨\u200d👩\u200d👧 カタカナ');
});
