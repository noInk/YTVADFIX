/* globals locale */
'use strict';
let tab;

// loads the YouTube extractor once (Quick Download, and the check of a live stream that may have ended)
let extractorReady;
const extractor = () => extractorReady = extractorReady || (window.getFullInfo ? Promise.resolve() : new Promise((resolve, reject) => {
  const s = document.getElementById('youtube');
  s.onload = () => resolve();
  s.onerror = () => reject(new Error('Cannot load the YouTube extractor'));
  s.src = '/data/inject/youtbe-dl/youtube.js';
}));

function quickDownload() {
  return new Promise((resolve, reject) => {
    const next = () => window.getFullInfo(tab.url).then(info => chrome.storage.local.get({
      doMerge: true,
      ffmpeg: '',
      pattern: '[file_name].[extension]'
    }, prefs => {
      const format = document.querySelector('[name=format]:checked').id;
      const quality = document.querySelector('[name=quality]:checked').id;
      const audio = format === 'audio-m4a' || format === 'audio-opus';
      let formats;
      // audio only (Fix 2026): AAC (M4A) or Opus; "Small" picks the lowest bitrate, anything else the highest.
      // Being audio-only, the download also goes through "Post processing" (e.g. MP3/AAC conversion).
      if (audio) {
        const codec = format === 'audio-m4a' ? 'mp4a' : 'opus';
        formats = info.formats
          .filter(o => o.mimeType.startsWith('audio/') && o.mimeType.indexOf(codec) !== -1)
          .sort((a, b) => (b.averageBitrate || b.bitrate) - (a.averageBitrate || a.bitrate));
        if (quality === 'small') {
          formats.reverse();
        }
      }
      else {
        formats = info.formats.filter(o => o.container === format)
          .filter(o => o.mimeType.startsWith('video/'))
          .filter(o => o.audioBitrate || (prefs.ffmpeg && prefs.doMerge))
          .sort((a, b) => b.bitrate - a.bitrate);
      }
      if (formats.length) {
        if (audio) {
          // already sorted
        }
        else if (quality === '1080p') {
          formats = [
            formats.filter(o => o.qualityLabel === '1080p').shift(),
            ...formats
          ].filter(o => o);
        }
        else if (quality === '720p') {
          formats = [
            formats.filter(o => o.qualityLabel === '720p').shift(),
            formats.filter(o => o.qualityLabel === '1080p').shift(),
            ...formats
          ].filter(o => o);
        }
        else if (quality === 'high') {
          formats = [
            formats.filter(o => o.qualityLabel === '480p').shift(),
            formats.filter(o => o.qualityLabel === '360p').shift(),
            formats.filter(o => o.qualityLabel === '720p').shift(),
            formats.filter(o => o.qualityLabel === '1080p').shift(),
            ...formats
          ].filter(o => o);
        }
        else if (quality === 'medium') {
          formats = [
            formats.filter(o => o.qualityLabel === '240p').shift(),
            formats.filter(o => o.qualityLabel === '360p').shift(),
            formats.filter(o => o.qualityLabel === '480p').shift(),
            formats.filter(o => o.qualityLabel === '720p').shift(),
            formats.filter(o => o.qualityLabel === '1080p').shift(),
            ...formats
          ].filter(o => o);
        }
        else if (quality === 'small') {
          formats = formats.reverse();
        }
        // the name is built by the background from the pattern, with the resolution and the bitrate
        // of the files it saves (Fix 2026.12.21.1); `filename` is only shown in the lists
        const details = filePattern.details(info.videoDetails);
        const filename = filePattern.fill(prefs.pattern, {...details, download_date: filePattern.today(), part: '',
          video_resolution: formats[0].qualityLabel,
          audio_bitrate: formats[0].audioBitrate, format: filePattern.codecs(formats[0])}).trim() || info.videoDetails.videoId;

        const dash = audio ? 'a' : (formats[0].audioBitrate ? '' : 'v');
        qbusy.own = {id: 0, itag: formats[0].itag, dash};
        qbusy.render();
        const request = {
          method: 'download',
          videoId: info.videoDetails.videoId,
          filename,
          pattern: prefs.pattern,
          details,
          format: formats[0],
          dash,
          quick: true,
          formats: info.formats
        };
        // Fix 2026.12.22.1: a name that has to be shortened is shown first, to change it or cancel
        chrome.runtime.sendMessage({...request, method: 'name-check'}, async n => {
          if (chrome.runtime.lastError || !n) {
            n = {};
          }
          if (n.reason) {
            const typed = await self.namePrompt(n);
            if (typed === null) {
              return resolve({cancelled: true});
            }
            request.name = typed;
          }
          // the reply arrives when the whole job (download + merging) is over (Fix 2026)
          chrome.runtime.sendMessage(request, r => resolve(r || {error: chrome.runtime.lastError ? chrome.runtime.lastError.message : ''}));
        });
      }
      else {
        reject(new Error('error_7'));
      }
    })).catch(reject);
    extractor().then(next, reject);
  });
}

document.addEventListener('click', e => {
  const cmd = e.target.dataset.cmd;
  if (cmd === 'more') {
    document.body.dataset.settings = document.body.dataset.settings === 'false';
    e.preventDefault();
  }
  else {
    if (!e.target.closest('#settings')) {
      document.body.dataset.settings = false;
    }
  }
});
document.addEventListener('click', e => {
  const cmd = e.target.dataset.cmd || e.target.closest('div').dataset.cmd;
  if (cmd === 'display-panel') {
    if (document.body.dataset.video !== 'true') {
      return;
    }
    chrome.tabs.query({
      active: true,
      currentWindow: true
    }, ([tab]) => {
      chrome.runtime.sendMessage({
        method: 'display-panel',
        tabId: tab.id,
        tabUrl: tab.url
      }, () => window.close());
    });
  }
  else if (cmd === 'open-options') {
    chrome.runtime.openOptionsPage();
  }
  else if (cmd === 'open-youtube') {
    chrome.tabs.create({
      url: 'https://www.youtube.com/'
    }, () => window.close());
  }
  else if (cmd === 'cancel-job') {
    const div = qbusy.div();
    if (div.dataset.busy === 'true' && qbusy.own) {
      e.target.dataset.pending = 'true';
      chrome.runtime.sendMessage({
        method: 'cancel-job',
        videoId: videoIdOf(tab.url),
        itag: qbusy.own.itag
      }, () => {
        chrome.runtime.lastError;
        delete e.target.dataset.pending;
      });
    }
  }
  else if (cmd === 'quick-download') {
    if (qbusy.div().dataset.busy === 'true') {
      return;
    }
    qbusy.reset();
    qbusy.set('starting', locale.get('pp_7'));
    quickDownload().then(
      r => {
        if (r.busy) {
          qbusy.track(r.job);
        }
        else {
          qbusy.ended(r.jobId || (qbusy.own && qbusy.own.id), r.error, r.cancelled, r.warning);
        }
      },
      error => {
        chrome.runtime.sendMessage({
          method: 'error',
          error: error.message || error
        });
        qbusy.ended(0, locale.get(error.message || String(error)));
      }
    );
  }
});

// busy state of the "Quick Download" button (Fix 2026). The job itself runs in the background,
// so closing and reopening the popup shows it again instead of allowing a second download.
const qbusy = {
  dash: '',
  div: () => document.querySelector('[data-cmd="quick-download"]') ||
    document.querySelector('[data-cmd="open-youtube"]'),
  set(state, text, pc) {
    // locale.js fills the labels on DOMContentLoaded; do not let it overwrite ours
    if (document.readyState === 'loading') {
      return document.addEventListener('DOMContentLoaded', () => qbusy.set(state, text, pc));
    }
    const div = qbusy.div();
    div.dataset.busy = 'true';
    div.dataset.state = state;
    if (pc !== undefined) {
      div.style.setProperty('--progress', pc + '%');
    }
    div.querySelector('span').textContent = text;
  },
  // Every download of this video is shown together (Fix 2026): one progress for all of them, weighted
  // by size (the 10 MB ranges of every file are added up), with "· 2 downloads" when there are more;
  // the tile ends when the last one does, with the worst result. Before, each progress message moved
  // the tile to the download it came from, so with two downloads it jumped between their percentages.
  running: new Map(), // job id -> {id, itag, dash, quick, progress}
  results: new Map(), // job id -> {error, cancelled, warning}, of the downloads that ended meanwhile
  own: null, // the download started by Quick Download: {id, itag, dash}; the only one "✕ Cancel" stops
  // when one download has arrived while others are still downloading, "Merging…" or "Saving…" is
  // shown for a moment before the common percentage comes back
  flash: null, // {text, until}
  FLASH: 3000,
  reset() {
    qbusy.running.clear();
    qbusy.results.clear();
    qbusy.own = null;
    qbusy.flash = null;
  },
  track(job) {
    if (!job || !job.id || qbusy.results.has(job.id)) {
      return;
    }
    const old = qbusy.running.get(job.id) || {};
    const entry = Object.assign({}, old, job, {progress: job.progress || old.progress || null});
    const arrived = p => Boolean(p && p.total && p.current >= p.total);
    // only when others are still downloading (otherwise "Merging…"/"Saving…" stays anyway): one
    // timer per download that arrives, none for the progress messages that follow
    if (arrived(entry.progress) && !arrived(old.progress) &&
      [...qbusy.running.values()].some(j => j.id !== entry.id && !arrived(j.progress))) {
      qbusy.flash = {
        id: entry.id,
        text: entry.dash === 'v' ? 'Merging…' : 'Saving…',
        until: Date.now() + qbusy.FLASH
      };
      setTimeout(() => qbusy.render(), qbusy.FLASH + 50);
    }
    if (entry.quick || (qbusy.own && !qbusy.own.id && qbusy.own.itag === entry.itag)) {
      qbusy.own = {id: entry.id, itag: entry.itag, dash: entry.dash};
    }
    qbusy.running.set(job.id, entry);
    qbusy.render();
  },
  render() {
    const div = qbusy.div();
    if (!div) {
      return;
    }
    if (['done', 'error', 'warning', 'cancelled'].includes(div.dataset.state)) {
      if (qbusy.running.size === 0) {
        return;
      }
      qbusy.results.clear(); // a new download after the last result: start over
    }
    const jobs = [...qbusy.running.values()];
    if (qbusy.own && !qbusy.own.id) {
      jobs.push({dash: qbusy.own.dash, progress: null}); // Quick Download, before its first message
    }
    // "✕ Cancel" only while Quick Download's own download is still downloading (not while FFmpeg works)
    const mine = qbusy.own && qbusy.own.id && qbusy.running.get(qbusy.own.id);
    const own = Boolean(qbusy.own && (!qbusy.own.id ||
      (mine && !(mine.progress && mine.progress.total && mine.progress.current >= mine.progress.total))));
    if (own) {
      div.dataset.own = 'true';
    }
    else {
      delete div.dataset.own;
    }
    if (jobs.length === 0) {
      return;
    }
    // the percentage and the number are those of the downloads still downloading: one that has
    // arrived (being merged or saved) leaves them, after "Merging…"/"Saving…" for a moment
    const fetching = jobs.filter(j => !(j.progress && j.progress.total && j.progress.current >= j.progress.total));
    const more = fetching.length > 1 ? ' · ' + fetching.length + ' downloads' : '';
    let current = 0;
    let total = 0;
    for (const j of fetching) {
      if (j.progress && j.progress.total) {
        current += j.progress.current;
        total += j.progress.total;
      }
    }
    const fetched = fetching.length === 0;
    if (fetched) {
      qbusy.set('finishing', jobs.some(j => j.dash === 'v') ? 'Merging…' : 'Saving…', 100);
    }
    else if (total === 0) {
      qbusy.set('starting', 'Starting…' + more, 0);
    }
    else {
      const pc = Math.min(99, Math.floor(current / total * 100));
      const flash = qbusy.flash && qbusy.flash.until > Date.now() ? qbusy.flash.text : '';
      // the number of downloads only next to the percentage, so the longer words still fit the tile
      qbusy.set('downloading', flash || pc + '%' + more, pc);
    }
  },
  // a download of this video ended: when it was the last one, the tile shows the worst result
  // (an error, then a warning, then done; "Cancelled" only when every one was cancelled)
  ended(id, error, cancelled, warning) {
    if (id) {
      qbusy.running.delete(id);
      qbusy.results.set(id, {error, cancelled, warning});
      if (qbusy.flash && qbusy.flash.id === id) {
        qbusy.flash = null; // it has been merged or saved meanwhile
      }
    }
    else {
      qbusy.results.set('quick', {error, cancelled, warning}); // Quick Download failed before starting
    }
    if (qbusy.own && (!id || qbusy.own.id === id || !qbusy.own.id)) {
      qbusy.own = null;
    }
    if (qbusy.running.size) {
      return qbusy.render();
    }
    const all = [...qbusy.results.values()];
    qbusy.results.clear();
    const failed = all.find(r => r.error);
    const warned = all.find(r => r.warning);
    const done = all.some(r => !r.error && !r.cancelled);
    delete qbusy.div().dataset.own;
    if (failed) {
      qbusy.end(failed.error);
    }
    else if (warned) {
      qbusy.end(null, false, warned.warning);
    }
    else if (done || all.length === 0) {
      qbusy.end();
    }
    else {
      qbusy.end(null, true);
    }
  },
  // warning: the file is saved, but not merged/converted (no FFmpeg) or without sound (no audio on YouTube)
  end(error, cancelled, warning) {
    const div = qbusy.div();
    if (['done', 'error', 'warning', 'cancelled'].includes(div.dataset.state)) {
      return;
    }
    qbusy.set(error ? 'error' : (cancelled ? 'cancelled' : (warning ? 'warning' : 'done')),
      error ? 'Error' : (cancelled ? 'Cancelled' : (warning ? '⚠ Saved' : '✓ Done')));
    div.title = error || warning || '';
    if (error || cancelled || warning) {
      setTimeout(() => {
        delete div.dataset.busy;
        delete div.dataset.state;
        div.style.removeProperty('--progress');
        div.title = '';
        div.querySelector('span').textContent = locale.get('pp_1');
      }, error || warning ? 6000 : 3000);
    }
    else {
      setTimeout(() => window.close(), 1500);
    }
  }
};

// status "tick" interval, from the options page: 1-10 seconds, default 3 (Fix 2026)
const startTicker = tick => {
  let timer;
  const set = value => {
    const seconds = Math.min(10, Math.max(1, Number(value) || 3));
    clearInterval(timer);
    timer = setInterval(tick, seconds * 1000);
  };
  chrome.storage.local.get({
    statusInterval: 3
  }, prefs => set(prefs.statusInterval));
  chrome.storage.onChanged.addListener(changes => {
    if (changes.statusInterval) {
      set(changes.statusInterval.newValue);
    }
  });
};

const videoIdOf = url => {
  try {
    const u = new URL(url);
    return u.searchParams.get('v') ||
      (/^\/(?:shorts|live)\/([\w-]{11})/.exec(u.pathname) || [])[1] || '';
  }
  catch (e) {
    return '';
  }
};

chrome.runtime.onMessage.addListener(request => {
  if (!tab || !request.videoId || request.videoId !== videoIdOf(tab.url)) {
    return;
  }
  if (request.method === 'progress') {
    qbusy.track({
      id: request.jobId,
      itag: request.itag,
      dash: request.dash,
      progress: request.progress
    });
  }
  else if (request.method === 'job-end' && qbusy.running.has(request.jobId)) {
    qbusy.ended(request.jobId, request.error, request.cancelled, request.warning);
  }
});

// persist
document.addEventListener('change', e => {
  const target = e.target;
  if (target.name === 'format' || target.name === 'quality') {
    chrome.storage.local.set({
      [target.name]: target.id
    });
  }
});
// init
chrome.tabs.query({
  active: true,
  currentWindow: true
}, ([t]) => {
  tab = t;
  const isYouTube = tab.url && tab.url.indexOf('youtube.com/') !== -1;
  // Fix 2026: Quick Download and the panel only make sense on a video page (not on the home page,
  // search results, channels...)
  const videoId = isYouTube ? videoIdOf(tab.url) : '';
  document.body.dataset.youtube = !!isYouTube;
  document.body.dataset.video = Boolean(videoId);
  if (isYouTube && !videoId) {
    const tile = document.querySelector('[data-cmd="open-youtube"]');
    tile.dataset.cmd = 'no-video';
    tile.title = locale.get('pp_11');
    document.querySelector('[data-cmd="display-panel"]').title = locale.get('pp_11');
  }
  if (isYouTube && videoId) {
    document.querySelector('[data-cmd="open-youtube"]').dataset.cmd = 'quick-download';
    // Fix 2026: a live stream still on air: Quick Download off with "Live now" (only if the page's player
    // says so for this very video; an ended stream stays downloadable). The Download Panel stays on at
    // /watch?v=… (it shows "This live stream is still on air…"), and goes off at /live/… too.
    chrome.tabs.sendMessage(tab.id, {
      method: 'live-status'
    }, s => {
      chrome.runtime.lastError;
      const div = qbusy.div();
      if (!s || !s.live || s.videoId !== videoId || div.dataset.busy === 'true') {
        return;
      }
      const onLivePage = /^\/live\//.test(new URL(tab.url).pathname);
      const panel = document.querySelector('[data-cmd="display-panel"]');
      const label = document.querySelector('[novideo=true]');
      div.dataset.cmd = 'no-video';
      div.title = locale.get(onLivePage ? 'pp_13' : 'pp_14');
      label.textContent = locale.get('pp_12');
      document.body.dataset.live = true;
      if (onLivePage) {
        panel.title = locale.get('pp_13');
        document.body.dataset.video = false;
      }
      // the page's player keeps saying "live" after the stream has ended, until the page is reloaded:
      // ask YouTube once (only now, only for a stream the player calls live); unless YouTube confirms it
      // is still on air, both tiles come back
      extractor().then(() => window.getFullInfo(tab.url)).then(() => false, e => Boolean(e && e.live)).then(onAir => {
        if (onAir || div.dataset.cmd !== 'no-video') {
          return;
        }
        div.dataset.cmd = 'quick-download';
        div.title = '';
        label.textContent = locale.get('pp_10');
        panel.title = '';
        document.body.dataset.live = false;
        document.body.dataset.video = true;
      });
    });
    if (videoId) {
      // status "tick": ask the background periodically while the popup is open
      const tick = () => chrome.runtime.sendMessage({
        method: 'job-status',
        videoId
      }, r => {
        if (chrome.runtime.lastError || !r) {
          return;
        }
        const div = qbusy.div();
        if (!div) { // the tile was turned off ("Live now")
          return;
        }
        const jobs = r.jobs || [];
        jobs.forEach(job => qbusy.track(job));
        // downloads that ended while no message reached the popup
        for (const id of [...qbusy.running.keys()]) {
          if (!jobs.some(j => j.id === id)) {
            const e = (r.ended || []).find(e => e.id === id);
            qbusy.ended(id, e && e.error, e && e.cancelled, e && e.warning);
          }
        }
      });
      tick();
      startTicker(tick);
    }
  }
});

chrome.storage.local.get({
  quality: 'highest',
  format: 'mp4'
}, prefs => {
  (document.getElementById(prefs.quality) || document.getElementById('highest')).checked = true;
  // FLV and 3GP are no longer offered by YouTube (Fix 2026)
  (document.getElementById(prefs.format) || document.getElementById('mp4')).checked = true;
});

