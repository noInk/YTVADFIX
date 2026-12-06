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
 *    appended to the first one by the native client at the end, so that memory never holds more than about one part and a 4 GB file
 *    makes 4 files on disk instead of hundreds.
 */
download.CHUNK = 10 << 20;
download.PARALLEL = 3;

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

download.get = (request, prefs, progress = () => {}, signal) => {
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

  // fetch ranges (3 at a time) and return them as one Blob, in order
  const fetchRanges = async (urls, format) => {
    const key = Math.random();
    const one = async href => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          const r = await fetch(href, {
            credentials: 'omit',
            signal: ctl.signal
          });
          if (!r.ok) {
            throw Error('HTTP ' + r.status);
          }
          // count bytes while they arrive, so the percentage moves inside each range
          const expected = Number(r.headers && r.headers.get('content-length')) || 0;
          if (r.body && r.body.getReader && expected) {
            const reader = r.body.getReader();
            const chunks = [];
            let received = 0;
            for (;;) {
              const {done, value} = await reader.read();
              if (done) {
                break;
              }
              chunks.push(value);
              received += value.length;
              stat.partials.set(key + href, Math.min(received / expected, 0.99));
              report();
            }
            return new Blob(chunks);
          }
          return await r.blob();
        }
        catch (e) {
          stat.partials.delete(key + href);
          if (ctl.signal.aborted) {
            throw cancelledError();
          }
          if (attempt === 3) {
            throw Error('Download failed (' + e.message + ')');
          }
          await sleep(1000 * attempt);
        }
      }
    };
    const blobs = new Array(urls.length);
    await pool(urls.length, async i => {
      blobs[i] = await one(urls[i]);
      stat.partials.delete(key + urls[i]);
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
  // "Save as" dialog appears, if enabled); the others as "<name>.chunk002"... and the native client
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
    for (let k = 0, n = 1; k < bounds.length; k += 1, n += 1) {
      const blob = await fetchRanges(urls.slice(bounds[k], bounds[k + 1] === undefined ? urls.length : bounds[k + 1]), format);
      check();
      items.push(await saveBlob(blob, n === 1 ? {
        filename,
        saveAs: ask,
        conflictAction: 'uniquify'
      } : {
        filename: filename + '.chunk' + String(n).padStart(3, '0'),
        saveAs: false,
        conflictAction: 'uniquify'
      }));
    }
    check();
    const [first, ...rest] = items;
    if (rest.length) {
      const r = await window.nativeFS.join(rest.map(d => d.filename), first.filename);
      if (window.nativeFS.failed(r)) {
        throw Error('Cannot join the downloaded parts (' + (r.error || 'native client') + ')');
      }
      // the appended parts are deleted by the native client; drop them from the downloads list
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

  const file = async (format, name, ask) => {
    const filename = name
      .replace(/[`~!@#$%^&*()|+=?;:'",<>{}[\]\\/]/gi, '_')
      .replace(/[\\/:*?"<>|]/g, '_')
      .substring(0, 240);
    let urls = format.url;
    const length = Number(format.contentLength);
    if (typeof urls === 'string' && /\.googlevideo\.com\//.test(urls) && length > 0) {
      urls = [];
      for (let start = 0; start < length; start += download.CHUNK) {
        const u = new URL(format.url);
        u.searchParams.set('range', start + '-' + (Math.min(start + download.CHUNK, length) - 1));
        urls.push(u.href);
      }
    }
    // register the ranges before any await, so video and audio are both counted from the start
    // and the progress cannot reach 100% while one of them has not started
    if (Array.isArray(urls)) {
      stat.total += urls.length;
    }
    // YouTube may require waiting for the (unseen) pre-roll ad before the URLs work
    if (format.availableAt && format.availableAt > Date.now()) {
      await sleep(format.availableAt - Date.now());
    }
    check();
    // unknown size or not on googlevideo: let the download manager fetch it directly
    if (!Array.isArray(urls)) {
      const id = await download.save({url: urls, filename, saveAs: ask});
      created.push(id);
      return download.wait(id, ctl.signal);
    }
    // "Large files": files bigger than one part are saved in parts and joined (needs native client 1.x).
    // "Always ask": the first 10 MB are saved first, so the dialog opens right away; the rest follows
    // in one part (or in parts of the chosen size for large files) and is appended by the native client.
    const partMB = Math.min(2048, Math.max(100, Number(prefs.diskPartSize) || 1024));
    const perPart = Math.max(1, Math.floor(partMB * 1024 * 1024 / download.CHUNK));
    const big = prefs.diskParts && urls.length > perPart;
    const early = ask && urls.length > 1;
    if ((big || early) && window.nativeFS && await window.nativeFS.ping()) {
      return disk(urls, format, filename, big ? perPart : urls.length, ask);
    }
    return memory(urls, format, filename, ask);
  };

  const jobs = [];
  // also used by data/options/ffmpeg.js to get FFmpeg's executable
  jobs.push(file(request.format, request.filename
    .replace('[video_resolution]', request.format.qualityLabel)
    .replace('[audio_bitrate]', request.format.audioBitrate) +
    (request.dash === 'v' ? ' - DASH_V' : '') +
    (request.format.container ? '.' + request.format.container : ''), saveAs));
  // no separate audio for this video: save the video alone, the caller warns (Fix 2026)
  let noAudio = false;
  const aInfo = doMerge && request.dash === 'v' ? download.guessAudio(request, opusmixing) : undefined;
  if (doMerge && request.dash === 'v' && !aInfo) {
    noAudio = true;
  }
  if (aInfo) {
    jobs.push(file(aInfo, request.filename
      .replace('[video_resolution]', aInfo.qualityLabel)
      .replace('[audio_bitrate]', aInfo.audioBitrate) + ' - DASH_A.' + aInfo.container, false));
  }

  return Promise.all(jobs).then(ds => {
    ds.noAudio = noAudio;
    return ds;
  }, async e => {
    // stop the other file, then remove whatever this job already saved
    ctl.abort();
    await Promise.allSettled(jobs);
    await download.discard(created.splice(0));
    throw signal && signal.aborted ? cancelledError() : e;
  });
};
