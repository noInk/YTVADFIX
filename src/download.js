'use strict';

const download = {};
window.download = download;

// select a proper audio track
// the audio merged with a video-only format: always the best one available (Fix 2026: the old
// "Always download HD quality audio" option is gone; it only saved a few MB on videos up to 480p).
// Same container as the video (AAC for MP4, Opus for WebM). With "opusmixing", MP4 videos (H.264,
// AV1) take the best Opus instead (the merged file is then saved as .mkv), or AAC if there is no
// Opus. The formats are sorted by bitrate, best first. Returns undefined when YouTube offers no
// separate audio at all.
download.guessAudio = (request, opusmixing = false) => {
  const v = request.format;
  const audios = request.formats.filter(a => a.mimeType.startsWith('audio/'));
  let as = [];
  if (v.container === 'mp4' && opusmixing) {
    as = audios.filter(o => /opus/i.test(o.mimeType));
  }
  if (as.length === 0) {
    as = audios.filter(o => o.mimeType.indexOf(v.container) !== -1);
    if (as.length === 0) {
      console.warn('Cannot detect proper audio stream');
      as = audios;
    }
  }
  return as[0];
};

/*
 * Fix 2026: every file of a job is a promise that can be cancelled through an AbortSignal.
 *
 * googlevideo throttles requests without a "range" parameter (to about playback speed), so every
 * file of known size is fetched in 10 MB ranges like yt-dlp does, 3 at a time. The ranges are
 * then either
 *  - joined in memory and saved as one file (default), or
 *  - for files larger than the part size (option "Large files", e.g. 1024 MB): collected in memory
 *    up to one part, the first saved as "Title.mp4", the others as "Title.mp4.chunk002"... and
 *    appended to the first one by the native host at the end, so that memory never holds more than about one part and a 4 GB file
 *    makes 4 files on disk instead of hundreds.
 */
download.CHUNK = 10 << 20;
download.PARALLEL = 3;
download.STALL = 30000; // ms without data before a connection is dropped and tried again
download.BACKOFF = 1000; // ms before the 2nd attempt of a range; doubled each time

// recent retries and link renewals, for "Copy diagnostics" in the options (kept in memory only)
download.events = [];
download.log = (...args) => {
  download.events.push(new Date().toISOString().slice(11, 19) + ' ' + args.join(' '));
  download.events.splice(0, download.events.length - 50);
};

/*
 * Part of a file, from a start to an end time (Fix 2026). YouTube's adaptive formats (video-only and
 * audio-only) come in pieces of a few seconds with an index of them: "initRange" is the header and
 * "indexRange" the index.
 *  - MP4/M4A: the header is ftyp + moov, the index a Segment Index box ("sidx"), the pieces are
 *    fragments (moof + mdat).
 *  - WebM (VP9, AV1, Opus): the header is the EBML header and the start of the Segment (SeekHead,
 *    Info, Tracks), the index the Cues element, the pieces are Clusters.
 * Only the header and the pieces that cover the chosen times are downloaded; FFmpeg then cuts at
 * the exact times (see common.js). The 360p format with audio included has no index.
 */
download.clippable = format => Boolean(format && format.initRange && format.indexRange &&
  /^(video|audio)\/(mp4|webm)/.test(format.mimeType || ''));

// the fragments listed by a sidx box: [{start, end (seconds), from, to (bytes, inclusive)}].
// `bytes` is the box itself, `offset` the position of its first byte in the file.
download.sidx = (bytes, offset) => {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = v.getUint32(0);
  const type = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (type !== 'sidx' || size > bytes.byteLength) {
    throw new Error('error_range_index');
  }
  const version = bytes[8];
  const timescale = v.getUint32(16);
  let p = 20;
  const big = (at) => v.getUint32(at) * 2 ** 32 + v.getUint32(at + 4);
  const earliest = version ? big(p) : v.getUint32(p);
  p += version ? 8 : 4;
  const first = version ? big(p) : v.getUint32(p);
  p += version ? 8 : 4;
  p += 2; // reserved
  const count = v.getUint16(p);
  p += 2;
  if (!timescale || p + count * 12 > size) {
    throw new Error('error_range_index');
  }
  let time = earliest;
  let pos = offset + size + first; // the fragments start right after the box (plus first_offset)
  const out = [];
  for (let i = 0; i < count; i += 1, p += 12) {
    const ref = v.getUint32(p);
    const duration = v.getUint32(p + 4);
    if (ref & 0x80000000) { // a reference to another index: not used by YouTube
      throw new Error('error_range_index');
    }
    const length = ref & 0x7fffffff;
    out.push({start: time / timescale, end: (time + duration) / timescale, from: pos, to: pos + length - 1});
    time += duration;
    pos += length;
  }
  return out;
};

/*
 * WebM: EBML elements are an ID and a size, both variable-length integers ("vint": the number of
 * leading zero bits of the first byte says how many more bytes follow).
 */
download.ebml = (bytes, at) => {
  const vint = (p, keepMarker) => {
    const first = bytes[p];
    let length = 1;
    while (length <= 8 && !(first & (0x80 >> (length - 1)))) {
      length += 1;
    }
    if (length > 8 || p + length > bytes.length) {
      throw new Error('error_range_index');
    }
    let value = keepMarker ? first : first & (0xff >> length);
    let unknown = value === (0xff >> length);
    for (let i = 1; i < length; i += 1) {
      value = value * 256 + bytes[p + i];
      unknown = unknown && bytes[p + i] === 0xff;
    }
    return {value, length, unknown: !keepMarker && unknown};
  };
  const id = vint(at, true);
  const size = vint(at + id.length, false);
  const data = at + id.length + size.length;
  return {id: id.value, at, sizeAt: at + id.length, sizeLength: size.length, data,
    size: size.unknown ? Infinity : size.value, end: size.unknown ? Infinity : data + size.value};
};
const ebmlUint = (bytes, e) => {
  let v = 0;
  for (let i = e.data; i < e.end; i += 1) {
    v = v * 256 + bytes[i];
  }
  return v;
};
// the children of an element (or of the bytes from `from` to `to`), stopping at the end of the bytes
const ebmlChildren = (bytes, from, to) => {
  const out = [];
  for (let p = from; p < Math.min(to, bytes.length);) {
    const e = download.ebml(bytes, p);
    out.push(e);
    if (e.end === Infinity) {
      break;
    }
    p = e.end;
  }
  return out;
};
const EBML = {
  HEADER: 0x1A45DFA3, SEGMENT: 0x18538067, SEEKHEAD: 0x114D9B74, INFO: 0x1549A966, TIMESCALE: 0x2AD7B1,
  CUES: 0x1C53BB6B, CUEPOINT: 0xBB, CUETIME: 0xB3, POSITIONS: 0xB7, CLUSTERPOS: 0xF1, VOID: 0xEC
};

/*
 * The clusters listed by the Cues of a WebM file: [{start, end (seconds), from, to (bytes,
 * inclusive)}], like download.sidx. `head` is the file's header (initRange), `cues` the Cues
 * element (indexRange), `length` the size of the file, `duration` its length in seconds (the end
 * of the last cluster). Also returns the header made ready to be followed by only some clusters:
 * the Segment of unknown size (it no longer holds the whole file) and the SeekHead blanked out
 * (it points to the Cues, which are not downloaded).
 */
download.cues = (head, cues, length, duration) => {
  const top = ebmlChildren(head, 0, head.length);
  const segment = top.find(e => e.id === EBML.SEGMENT);
  if (!top.length || top[0].id !== EBML.HEADER || !segment) {
    throw new Error('error_range_index');
  }
  const children = ebmlChildren(head, segment.data, head.length);
  const info = children.find(e => e.id === EBML.INFO);
  const scale = info && info.end <= head.length ?
    ebmlUint(head, ebmlChildren(head, info.data, info.end).find(e => e.id === EBML.TIMESCALE) || {data: 0, end: 0}) : 0;
  const ns = scale || 1000000; // nanoseconds per time unit (1 ms by default)
  const index = download.ebml(cues, 0);
  if (index.id !== EBML.CUES || index.end > cues.length) {
    throw new Error('error_range_index');
  }
  const points = [];
  for (const point of ebmlChildren(cues, index.data, index.end)) {
    if (point.id !== EBML.CUEPOINT) {
      continue;
    }
    const items = ebmlChildren(cues, point.data, point.end);
    const time = items.find(e => e.id === EBML.CUETIME);
    const positions = items.find(e => e.id === EBML.POSITIONS);
    const position = positions && ebmlChildren(cues, positions.data, positions.end).find(e => e.id === EBML.CLUSTERPOS);
    if (time && position) {
      points.push({time: ebmlUint(cues, time) * ns / 1e9, from: segment.data + ebmlUint(cues, position)});
    }
  }
  points.sort((a, b) => a.from - b.from);
  const list = points.filter((p, i) => i === 0 || p.from !== points[i - 1].from);
  if (!list.length || list[0].from < head.length) {
    throw new Error('error_range_index');
  }
  const fragments = list.map((p, i) => ({
    start: p.time,
    end: i + 1 < list.length ? list[i + 1].time : (duration || Infinity),
    from: p.from,
    to: (i + 1 < list.length ? list[i + 1].from : length) - 1
  }));
  // the header, ready for some clusters only
  const out = head.slice();
  out[segment.sizeAt] = 0xff >> (segment.sizeLength - 1); // unknown size: all value bits set
  out.fill(0xff, segment.sizeAt + 1, segment.sizeAt + segment.sizeLength);
  const seek = children.find(e => e.id === EBML.SEEKHEAD);
  if (seek && seek.end <= head.length) {
    const total = seek.end - seek.at;
    out.fill(0, seek.at, seek.end);
    out[seek.at] = EBML.VOID;
    if (total - 2 < 0x7f) {
      out[seek.at + 1] = 0x80 | (total - 2);
    }
    else { // 8-byte size
      out[seek.at + 1] = 0x01;
      let v = total - 9;
      for (let i = 8; i >= 2; i -= 1, v = Math.floor(v / 256)) {
        out[seek.at + i] = v % 256;
      }
    }
  }
  return {fragments, head: out};
};

// the fragments that cover [start, end] seconds: their bytes, and the time the first one starts
download.pick = (fragments, start, end) => {
  const list = fragments.filter(f => f.end > start && f.start < end);
  if (!list.length) {
    throw new Error('error_range_outside');
  }
  return {
    from: list[0].from,
    to: list[list.length - 1].to,
    start: list[0].start,
    count: list.length
  };
};

const cancelledError = () => {
  const e = new Error('cancelled');
  e.cancelled = true;
  return e;
};
const lastError = () => chrome.runtime.lastError;

// start a download; same file-name fallbacks as the original extension, except when the user
// closed the "Save as" dialog: that cancels the job (Fix 2026; it used to reopen the dialog twice)
download.save = options => new Promise((resolve, reject) => {
  chrome.downloads.download(options, id => {
    const error = lastError();
    if (options.saveAs && error && /cancel/i.test(error.message || '')) {
      return reject(cancelledError());
    }
    if (error || !id) {
      options.filename = options.filename.replace(/\s/g, '-');
      chrome.downloads.download(options, id => {
        if (lastError() || !id) {
          delete options.filename;
          chrome.downloads.download(options, id => {
            if (lastError() || !id) {
              reject(new Error(lastError() ? lastError().message : 'error_6'));
            }
            else {
              resolve(id);
            }
          });
        }
        else {
          resolve(id);
        }
      });
    }
    else {
      resolve(id);
    }
  });
});

// resolves with the DownloadItem once the download is complete
download.wait = (id, signal) => new Promise((resolve, reject) => {
  let over = false;
  const stop = () => {
    over = true;
    chrome.downloads.onChanged.removeListener(observe);
  };
  const settle = item => {
    if (over) {
      return;
    }
    if (item.state === 'complete' || (item.state && item.state.current === 'complete')) {
      stop();
      chrome.downloads.search({id}, ([d]) => d ? resolve(d) : reject(new Error('error_5')));
    }
    else if (item.state === 'interrupted' || (item.state && item.state.current === 'interrupted')) {
      stop();
      reject(new Error('error_6'));
    }
  };
  const observe = d => {
    if (d.id === id && d.state) {
      settle(d);
    }
  };
  chrome.downloads.onChanged.addListener(observe);
  // a blob download may already be over before the listener was added
  chrome.downloads.search({id}, ([d]) => d && settle(d));
  if (signal) {
    const abort = () => {
      if (!over) {
        stop();
        reject(cancelledError());
      }
    };
    if (signal.aborted) {
      abort();
    }
    signal.addEventListener('abort', abort, {once: true});
  }
});

/*
 * "Large files" (Fix 2026): the parts are joined only into a file with a video or audio extension,
 * the same list as the Helper (YTVADFIX-native, src/host.js), which refuses any other target, and
 * only from parts named "*.chunkNNN". So a name chosen in the "Save as" dialog without such an
 * extension (possible in the Linux dialog) stops the download right after its first 10 MB,
 * instead of after the whole download; that first piece is then removed through Firefox, like any
 * download that fails (download.discard).
 */
download.JOINABLE = /\.(mp4|m4a|m4v|webm|weba|mkv|mka|opus|ogg|oga|mp3|aac|3gp|mov|flv|ts)$/i;
download.PART_NAME = /\.chunk\d{3,}$/i;
download.joinable = filename => download.JOINABLE.test(String(filename).split(/[\\/]/).pop());

// cancel downloads, delete their files and drop them from the downloads list
download.discard = ids => Promise.all(ids.map(id => new Promise(resolve => {
  chrome.downloads.cancel(id, () => {
    lastError();
    chrome.downloads.removeFile(id, () => {
      lastError();
      chrome.downloads.erase({id}, () => {
        lastError();
        resolve();
      });
    });
  });
})));

// the error shown when YouTube keeps refusing a file's link (HTTP 403/410), also after renewing it
download.refused = (status, failure) => 'YouTube refused the download link (HTTP ' + status +
  ') and a new one did not help' + (failure ? ' (' + failure + ')' : '') + '; try again in a few minutes';

// refresh(itag): optional, resolves with that format read again from YouTube (new link), used when
// the link expires during a long download
// the audio saved with a video: the usual one (Opus for WebM, AAC for MP4) if it has one; a part of
// the video needs an audio with an index too, otherwise the first audio that has one (Fix 2026)
// Fix 2026.12.23.1: only the characters that must go. Windows forbids \ / : * ? " < > | (and "/"
// is a folder everywhere), Firefox's downloads.download refuses "%" (since Firefox 129) and control
// characters: those become "_". Invisible direction marks (U+200E, U+200F, U+202A-U+202E,
// U+2066-U+2069), which can hide a file's real extension, are left out, and so are dots and spaces
// at the start (Firefox drops them). downloads.download also refuses other invisible characters
// that titles often hold (Firefox bug 2030811): no-break and other Unicode spaces become a plain
// space (U+00A0, U+1680, U+2000-U+200A, U+202F, U+205F, U+3000), and the soft hyphen, zero-width
// space, word joiner and byte order mark are left out (U+00AD, U+200B, U+2060, U+FEFF). Everything else stays as in the title: ( ) [ ] ' , ! & + = ; ~
// @ # $ ^ { } ` are valid on Windows, macOS and Linux, and FFmpeg gets the names without a shell.
// (Until 2026.12.22.1, as in the original add-on, all of them became "_": "(Official) [4K]" was
// saved as "_Official_ _4K_".)
download.safeName = name => String(name)
  .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
  .replace(/[\u00ad\u200b\u2060\ufeff\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  .replace(/[\\/:*?"<>|%\u0000-\u001f\u007f-\u009f]/g, '_')
  .replace(/^[\s.]+/, '');

download.audioFor = (request, doMerge, opusmixing) => {
  const guessed = doMerge && request.dash === 'v' ? download.guessAudio(request, opusmixing) : undefined;
  return guessed && request.range && !download.clippable(guessed) ?
    request.formats.filter(f => f.mimeType.startsWith('audio/') && download.clippable(f))[0] : guessed;
};

// Fix 2026.12.22.1: the name of the files, before anything is downloaded. At most 200 bytes from the
// pattern (data/pattern.js, fit), the times of a part included; " - DASH_V", the extension and the
// rest follow it, whole. On Windows the whole path must also stay within 259 characters, in the
// folders known before the download: Firefox's (only its length, prefs.firefoxDirLength, from the
// last download of this extension) and the one of merged and converted files ("Save merged and
// converted files in").
// Not with "Always ask for download location": the folder is chosen in the dialog, which also lets
// the user change the name. request.name: a name the user typed when asked (no pattern).
download.naming = (request, prefs, aInfo) => {
  const fp = self.filePattern;
  // the same name for the video and its audio: the resolution of the video, the bitrate of the
  // audio, and no "undefined" when one of them is missing (Fix 2026.12.21.1)
  const vInfo = request.dash === 'a' ? null : request.format;
  const sound = request.dash === 'v' ? aInfo : request.format;
  const formatValues = {
    video_resolution: vInfo && vInfo.qualityLabel,
    audio_bitrate: sound && sound.audioBitrate,
    format: fp.codecs(request.format, request.dash === 'v' ? aInfo : null),
    download_date: fp.today(),
    part: request.clipLabel || ''
  };
  // the times of a part go where [part] is, or at the end of the name as before
  const partAtEnd = request.details && request.clipLabel && !/\[part\]/.test(request.pattern || '') ?
    ' - ' + request.clipLabel : '';
  const room = fp.MAX - fp.bytes(partAtEnd);
  // the room each folder leaves; the smallest wins. Below MIN_NAME the folder itself is too long:
  // a shorter name would not make the path fit, so the name is not cut for it (only the 200 bytes),
  // and the user is told to choose another folder
  let free = Infinity;
  let folder = '';
  let kind = '';
  if (prefs.os === 'win' && !prefs.saveAs) {
    const folders = [];
    const ff = prefs.firefoxDirLength || 0;
    if (ff) {
      folders.push([ff, fp.TAIL, 'firefox']);
    }
    if (prefs.savein || ff) {
      folders.push([prefs.savein || ff, fp.OUT_TAIL, prefs.savein ? 'savein' : 'firefox']);
    }
    for (const [dir, tail, k] of folders) {
      const room = fp.winRoom(dir, tail) - partAtEnd.length;
      if (room < free) {
        free = room;
        folder = k === 'savein' ? dir : ''; // Firefox's folder: not known, only its length
        kind = k;
      }
    }
  }
  const chars = free < fp.MIN_NAME ? Infinity : free;
  let pattern = request.details ? request.pattern : request.filename;
  let values = request.details ? {...request.details, ...formatValues} : formatValues;
  let typed = typeof request.name === 'string' ? request.name.trim() : '';
  // full-width look-alikes (Options › 3): before the name is measured, as they take 3 bytes
  // Options › 3 "Characters from the title" (Fix 2026.12.24.1): before the name is measured. A name
  // the user typed when asked gets the look-alikes too, but is never simplified: it is their text
  const mode = fp.nameMode(prefs);
  [pattern, values] = fp.applyMode(pattern || '', values, mode);
  if (mode === 'fullwidth') {
    typed = fp.fullwidth(typed);
  }
  const raw = fp.fill(pattern, values).trim();
  const base = (typed ? fp.fit(typed, {}, room, chars) : fp.fit(pattern, values, room, chars)).trim() ||
    request.videoId || 'video';
  return {
    name: base + partAtEnd,
    base,
    raw,
    partAtEnd,
    room,
    chars: chars === Infinity ? 0 : chars,
    // too long: the bytes (every system), the path (Windows), or the folder itself (Windows: not
    // even MIN_NAME characters left), with the folder that leaves the least room and which one it is
    reason: fp.bytes(raw) > room ? 'bytes' : raw.length > free ? (free < fp.MIN_NAME ? 'folder' : 'path') : '',
    folder,
    kind,
    fullwidth: mode === 'fullwidth',
    mode
  };
};

download.get = (request, prefs, progress = () => {}, signal, refresh) => {
  const {doMerge, opusmixing, saveAs} = prefs;
  // "Always ask for download location" (Fix 2026): one dialog per job, for the main file only (the video,
  // or the audio of an audio-only download). Its folder is where the merged/converted file goes;
  // the audio part of a merge and the parts of a large file are saved without asking.
  const ctl = new AbortController(); // stops every file of this job
  if (signal) {
    if (signal.aborted) {
      ctl.abort();
    }
    signal.addEventListener('abort', () => ctl.abort(), {once: true});
  }
  const created = []; // downloads started by this job (removed again on cancel/failure)
  const stat = {
    total: 0,
    current: 0,
    retried: new Set(), // parts that needed more than one attempt (for the optional summary)
    renewals: 0, // expired links renewed
    partials: new Map() // range in flight -> fraction received
  };
  let last = 0;
  const report = (force = false) => {
    if (force || Date.now() - last > 300) {
      last = Date.now();
      let partial = 0;
      stat.partials.forEach(v => partial += v);
      progress({
        total: stat.total,
        current: Math.min(stat.current + partial, stat.total - (force ? 0 : 0.01))
      });
    }
  };
  const check = () => {
    if (ctl.signal.aborted) {
      throw cancelledError();
    }
  };
  const sleep = ms => new Promise((resolve, reject) => {
    if (ctl.signal.aborted) {
      return reject(cancelledError());
    }
    const t = setTimeout(resolve, ms);
    ctl.signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(cancelledError());
    }, {once: true});
  });
  const pool = async (count, job) => {
    let index = 0;
    const worker = async () => {
      while (index < count) {
        const i = index;
        index += 1;
        check();
        await job(i);
      }
    };
    await Promise.all(Array.from({length: Math.min(download.PARALLEL, count)}, worker));
  };

  // fetch ranges (3 at a time) and return them as one Blob, in order. Each range is
  // {src, start, end}: src holds the file's current format (its URL can be renewed, see below).
  //
  // Fix 2026, robustness:
  //  - a range that fails is tried again up to 5 times (after 1, 2, 4, 8 s), and only for the
  //    bytes still missing: what arrived before the error is kept;
  //  - a connection that stops sending data for 30 s is dropped and tried again (it used to hang);
  //  - HTTP 403/410 means YouTube's link has expired (they last a few hours) or refuses that part
  //    of the file (some links stop past a point): the link is read again from YouTube (once for
  //    all the ranges in flight, at most 3 times per file) and the download goes on from where it was;
  //  - 404 and other client errors are not tried again.
  const ATTEMPTS = 5;
  const STALL = download.STALL;
  const fetchRanges = async (ranges, format) => {
    const key = Math.random();
    const one = async range => {
      if (range.data) { // already downloaded (the header of a part of a WebM file)
        return new Blob([range.data]);
      }
      const id = key + ':' + range.start;
      const chunks = [];
      let received = 0;
      const size = range.end - range.start + 1;
      for (let attempt = 1; ; attempt += 1) {
        const src = range.src;
        const href = src.url(range.start + received, range.end);
        const attemptCtl = new AbortController();
        const abort = () => attemptCtl.abort();
        ctl.signal.addEventListener('abort', abort, {once: true});
        let stalled = false;
        let timer;
        const watch = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            stalled = true;
            attemptCtl.abort();
          }, STALL);
        };
        try {
          watch();
          const r = await fetch(href, {
            credentials: 'omit',
            signal: attemptCtl.signal
          });
          if (!r.ok) {
            const e = Error('HTTP ' + r.status);
            e.status = r.status;
            throw e;
          }
          const expected = Number(r.headers && r.headers.get('content-length')) || 0;
          if (expected && expected !== size - received) {
            throw Error('unexpected size (' + expected + ' bytes instead of ' + (size - received) + ')');
          }
          if (r.body && r.body.getReader) {
            // count bytes while they arrive, so the percentage moves inside each range
            const reader = r.body.getReader();
            for (;;) {
              const {done, value} = await reader.read();
              if (done) {
                break;
              }
              watch();
              chunks.push(value);
              received += value.length;
              stat.partials.set(id, Math.min(received / size, 0.99));
              report();
            }
          }
          else {
            const b = new Uint8Array(await r.arrayBuffer());
            chunks.push(b);
            received += b.length;
          }
          if (received !== size) {
            throw Error('connection closed early (' + received + ' of ' + size + ' bytes)');
          }
          clearTimeout(timer);
          ctl.signal.removeEventListener('abort', abort);
          stat.partials.delete(id);
          return new Blob(chunks);
        }
        catch (e) {
          clearTimeout(timer);
          ctl.signal.removeEventListener('abort', abort);
          if (ctl.signal.aborted) {
            throw cancelledError();
          }
          const error = stalled ? Error('no data for ' + Math.round(STALL / 1000) + ' s') : e;
          // expired or refused link: renew it, then go on (not counted as an attempt)
          if ((e.status === 403 || e.status === 410) && await src.renew(href, e.status, range.start + received)) {
            attempt -= 1;
            continue;
          }
          if (e.status === 403 || e.status === 410) {
            throw Error(download.refused(e.status, src.failure));
          }
          if (e.status && e.status !== 429 && e.status < 500) {
            throw Error('Download failed (' + error.message + ')');
          }
          if (attempt >= ATTEMPTS) {
            throw Error('Download failed after ' + ATTEMPTS + ' attempts (' + error.message + ')');
          }
          download.log('retry itag ' + format.itag + ' at ' + Math.round(range.start / 1048576) + ' MB: ' + error.message);
          stat.retried.add(format.itag + ':' + range.start);
          await sleep(download.BACKOFF * 2 ** (attempt - 1) + Math.floor(Math.random() * download.BACKOFF / 2));
        }
      }
    };
    const blobs = new Array(ranges.length);
    await pool(ranges.length, async i => {
      blobs[i] = await one(ranges[i]);
      stat.current += 1;
      report(stat.current === stat.total);
    });
    check();
    return new Blob(blobs, {
      type: format.mimeType
    });
  };
  // save a Blob through the download manager and wait until it is on disk
  const saveBlob = async (blob, options) => {
    const url = URL.createObjectURL(blob);
    try {
      const id = await download.save(Object.assign({url}, options));
      created.push(id);
      return await download.wait(id, ctl.signal);
    }
    finally {
      // the download manager has finished copying it: release the memory
      URL.revokeObjectURL(url);
    }
  };

  // fetch the ranges in memory and save them as one file
  const memory = async (urls, format, filename, ask) => saveBlob(await fetchRanges(urls, format), {
    filename,
    saveAs: ask
  });

  // large files: collect the ranges in memory up to one part, save each part to disk, free the
  // memory, go on with the next part. The first part is saved under the final name (where the only
  // "Save as" dialog appears, if enabled); the others as "<name>.chunk002"... and the native host
  // appends them to the first one at the end, so the first part is never copied again.
  // With "Always ask", the first part is a single 10 MB range, so that the dialog opens right away
  // instead of after the first (large) part.
  const disk = async (urls, format, filename, perPart, ask) => {
    const items = [];
    const bounds = [];
    for (let start = ask ? 1 : 0; start < urls.length; start += perPart) {
      bounds.push(start);
    }
    if (ask) {
      bounds.unshift(0);
    }
    const sizes = [];
    for (let k = 0, n = 1; k < bounds.length; k += 1, n += 1) {
      const blob = await fetchRanges(urls.slice(bounds[k], bounds[k + 1] === undefined ? urls.length : bounds[k + 1]), format);
      check();
      sizes.push(blob.size);
      items.push(await saveBlob(blob, n === 1 ? {
        filename,
        saveAs: ask,
        conflictAction: 'uniquify'
      } : {
        filename: filename + '.chunk' + String(n).padStart(3, '0'),
        saveAs: false,
        conflictAction: 'uniquify'
      }));
      // more parts to come: the first one must be a file they can be joined into (see JOINABLE)
      if (n === 1 && bounds.length > 1 && !download.joinable(items[0].filename)) {
        throw new Error('error_join_name');
      }
    }
    check();
    const [first, ...rest] = items;
    if (rest.length) {
      // only files that Firefox saved for this download, as they were saved: each one still in the
      // downloads list, complete, at the same path, with the size written, and the parts named
      // "*.chunkNNN"; otherwise nothing is joined (and the host is not asked)
      const same = await Promise.all(items.map((d, i) => new Promise(resolve => {
        chrome.downloads.search({id: d.id}, found => {
          lastError();
          const x = found && found[0];
          const size = x && (typeof x.fileSize === 'number' && x.fileSize >= 0 ? x.fileSize : x.bytesReceived);
          resolve(Boolean(x) && x.state === 'complete' && x.exists !== false && x.filename === d.filename &&
            size === sizes[i] && (i === 0 ? download.joinable(x.filename) : download.PART_NAME.test(x.filename)));
        });
      })));
      if (!same.every(Boolean)) {
        throw new Error('error_join_check');
      }
      const r = await window.nativeFS.join(rest.map(d => d.filename), first.filename);
      if (window.nativeFS.failed(r)) {
        throw Error('Cannot join the downloaded parts (' + (r.error || 'native host') + ')');
      }
      // the appended parts are deleted by the native host; drop them from the downloads list
      const ids = rest.map(d => d.id);
      await Promise.all(ids.map(id => new Promise(resolve => chrome.downloads.erase({id}, () => {
        lastError();
        resolve();
      }))));
      ids.forEach(id => created.includes(id) && created.splice(created.indexOf(id), 1));
    }
    // the first part, now the whole file, keeps its entry in Firefox's downloads list
    return {
      id: first.id,
      filename: first.filename,
      mime: format.mimeType.split(';')[0]
    };
  };

  // a file's current link. renew(failedHref) reads the link again from YouTube when the one that
  // failed is still the current one (ranges failing together share one renewal), at most 3 times
  const source = format => {
    const src = {
      format,
      renewals: 0,
      pending: null,
      failure: '',
      url(from, to) {
        const u = new URL(src.format.url);
        u.searchParams.set('range', from + '-' + to);
        return u.href;
      },
      // status and offset: only for the diagnostics
      async renew(failedHref, status, offset) {
        if (typeof refresh !== 'function') {
          return false;
        }
        // another range has renewed it meanwhile: just try again with the new link
        const base = href => {
          const u = new URL(href);
          u.searchParams.delete('range');
          return u.href;
        };
        if (!src.pending && base(failedHref) !== base(src.format.url)) {
          return true;
        }
        if (!src.pending) {
          if (src.renewals >= 3) {
            src.failure = src.failure || 'renewed 3 times already';
            return false;
          }
          src.renewals += 1;
          src.pending = (async () => {
            try {
              const why = (status ? ' after HTTP ' + status : '') +
                (offset >= 0 ? ' at ' + (offset / 1048576).toFixed(1) + ' MB' : '');
              const f = await refresh(src.format.itag);
              if (!f || !f.url || Number(f.contentLength) !== Number(src.format.contentLength)) {
                src.failure = 'YouTube no longer offers the same file';
                download.log('link renewal itag ' + src.format.itag + ' failed: ' + src.failure);
                return false;
              }
              // the same link again would fail the same way
              if (base(f.url) === base(src.format.url)) {
                src.failure = 'YouTube gave the same link again';
                download.log('link renewal itag ' + src.format.itag + why + ' failed: ' + src.failure);
                return false;
              }
              src.format = Object.assign({}, src.format, {url: f.url});
              download.log('link renewed itag ' + src.format.itag + why);
              stat.renewals += 1;
              if (f.availableAt && f.availableAt > Date.now()) {
                await sleep(f.availableAt - Date.now());
              }
              return true;
            }
            catch (e) {
              if (ctl.signal.aborted) {
                throw cancelledError();
              }
              src.failure = e.message;
              download.log('link renewal itag ' + src.format.itag + ' failed: ' + e.message);
              return false;
            }
            finally {
              src.pending = null;
            }
          })();
        }
        return src.pending;
      }
    };
    return src;
  };

  // a few bytes of a file (its index), with the same retries and link renewal as the ranges
  const head = async (src, from, to) => {
    for (let attempt = 1; ; attempt += 1) {
      check();
      const href = src.url(from, to);
      try {
        const r = await fetch(href, {credentials: 'omit', signal: ctl.signal});
        if (!r.ok) {
          const e = Error('HTTP ' + r.status);
          e.status = r.status;
          throw e;
        }
        const b = new Uint8Array(await r.arrayBuffer());
        if (b.length !== to - from + 1) {
          throw Error('connection closed early');
        }
        return b;
      }
      catch (e) {
        if (ctl.signal.aborted) {
          throw cancelledError();
        }
        if ((e.status === 403 || e.status === 410) && await src.renew(href, e.status, from)) {
          continue;
        }
        if (e.status === 403 || e.status === 410) {
          throw Error(download.refused(e.status, src.failure));
        }
        if ((e.status && e.status !== 429 && e.status < 500) || attempt >= 5) {
          throw Error('Download failed (' + e.message + ')');
        }
        await sleep(download.BACKOFF * 2 ** (attempt - 1));
      }
    }
  };

  const file = async (format, name, ask) => {
    // Fix 2026.12.22.1: no cut here any more (it was at 240 characters, after " - DASH_V" and the
    // extension, which a long pattern lost); the name is already within 200 bytes (data/pattern.js)
    const filename = download.safeName(name);
    let urls = format.url;
    const length = Number(format.contentLength);
    if (typeof urls === 'string' && /\.googlevideo\.com\//.test(urls) && length > 0) {
      const src = source(format);
      urls = [];
      for (let start = 0; start < length; start += download.CHUNK) {
        urls.push({
          src,
          start,
          end: Math.min(start + download.CHUNK, length) - 1
        });
      }
    }
    // only a part of the file: one placeholder now, the real ranges once the index is read
    const clip = request.range && Array.isArray(urls) && download.clippable(format);
    // register the ranges before any await, so video and audio are both counted from the start
    // and the progress cannot reach 100% while one of them has not started
    if (Array.isArray(urls)) {
      stat.total += clip ? 1 : urls.length;
    }
    // YouTube may require waiting for the (unseen) pre-roll ad before the URLs work
    if (format.availableAt && format.availableAt > Date.now()) {
      await sleep(format.availableAt - Date.now());
    }
    check();
    let clipStart;
    if (clip) {
      const src = urls[0].src;
      const initEnd = Number(format.initRange.end);
      const indexStart = Number(format.indexRange.start);
      const indexEnd = Number(format.indexRange.end);
      const index = await head(src, indexStart, indexEnd);
      let fragments;
      let header; // WebM: the header changed for some clusters only (see download.cues)
      if (/webm/.test(format.mimeType)) {
        const read = download.cues(await head(src, 0, initEnd), index, length,
          Number(format.approxDurationMs) / 1000 || 0);
        fragments = read.fragments;
        header = read.head;
      }
      else {
        fragments = download.sidx(index, indexStart);
      }
      const part = download.pick(fragments, request.range.start, request.range.end);
      clipStart = part.start;
      download.log('part itag ' + format.itag + ': ' + part.count + ' fragments from ' + part.start.toFixed(1) + ' s, ' +
        Math.round((part.to - part.from + 1) / 1048576) + ' MB');
      // the header, then the fragments (no index: it would list the whole file)
      urls = [header ? {src, start: 0, end: initEnd, data: header} : {src, start: 0, end: initEnd}];
      for (let start = part.from; start <= part.to; start += download.CHUNK) {
        urls.push({src, start, end: Math.min(start + download.CHUNK - 1, part.to)});
      }
      stat.total += urls.length - 1;
      report();
    }
    // unknown size or not on googlevideo: let the download manager fetch it directly
    if (!Array.isArray(urls)) {
      const id = await download.save({url: urls, filename, saveAs: ask});
      created.push(id);
      // where the user chose (Fix 2026.12.21.1), as for the other files below
      return Object.assign(await download.wait(id, ctl.signal), {asked: Boolean(ask)});
    }
    // "Large files": files bigger than one part are saved in parts and joined (needs the native host, or the old native client 1.x).
    // "Always ask": the first 10 MB are saved first, so the dialog opens right away; the rest follows
    // in one part (or in parts of the chosen size for large files) and is appended by the native host.
    const partMB = Math.min(2048, Math.max(100, Number(prefs.diskPartSize) || 1024));
    const perPart = Math.max(1, Math.floor(partMB * 1024 * 1024 / download.CHUNK));
    const big = prefs.diskParts && urls.length > perPart;
    const early = ask && urls.length > 1;
    const saved = (big || early) && window.nativeFS && await window.nativeFS.ping() ?
      await disk(urls, format, filename, big ? perPart : urls.length, ask) :
      await memory(urls, format, filename, ask);
    if (clip) {
      saved.clipStart = clipStart; // where this part starts in the video, for FFmpeg's cut
    }
    // saved where the user chose in the "Save as" dialog: merged and converted files go there too
    saved.asked = Boolean(ask);
    return saved;
  };

  // no separate audio for this video: save the video alone, the caller warns (Fix 2026)
  let noAudio = false;
  const aInfo = download.audioFor(request, doMerge, opusmixing);
  if (doMerge && request.dash === 'v' && !aInfo) {
    noAudio = true;
  }
  const {name} = download.naming(request, prefs, aInfo);

  const jobs = [];
  // also used by data/options/ffmpeg.js to get FFmpeg's executable
  jobs.push(file(request.format, name +
    (request.dash === 'v' ? ' - DASH_V' : '') +
    // a part of a single file is cut by FFmpeg into "Title - 1m00s-2m30s.mp4" (Fix 2026)
    (request.range && request.dash !== 'v' ? ' - PART' : '') +
    (request.format.container ? '.' + request.format.container : ''), saveAs));
  if (aInfo) {
    jobs.push(file(aInfo, name + ' - DASH_A.' + aInfo.container, false));
  }

  return Promise.all(jobs).then(ds => {
    ds.noAudio = noAudio;
    ds.trouble = {
      parts: stat.retried.size,
      renewals: stat.renewals
    };
    return ds;
  }, async e => {
    // stop the other file, then remove whatever this job already saved
    ctl.abort();
    await Promise.allSettled(jobs);
    await download.discard(created.splice(0));
    throw signal && signal.aborted ? cancelledError() : e;
  });
};
