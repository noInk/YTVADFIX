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
        const filename = prefs.pattern
          .replace('[file_name]', info.videoDetails.title)
          .replace('.[extension]', '')
          .replace('[extension]', '')
          .replace('[author]', info.videoDetails.author.name)
          .replace('[video_id]', info.videoDetails.videoId)
          .replace('[published_date]', info.videoDetails.publishDate);

        const dash = audio ? 'a' : (formats[0].audioBitrate ? '' : 'v');
        qbusy.dash = dash;
        qbusy.itag = formats[0].itag;
        qbusy.set('starting', 'Starting…');
        // the reply arrives when the whole job (download + merging) is over (Fix 2026)
        chrome.runtime.sendMessage({
          method: 'download',
          videoId: info.videoDetails.videoId,
          filename,
          format: formats[0],
          dash,
          formats: info.formats
        }, r => resolve(r || {error: chrome.runtime.lastError ? chrome.runtime.lastError.message : ''}));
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
    if (div.dataset.busy === 'true' && qbusy.itag) {
      e.target.dataset.pending = 'true';
      chrome.runtime.sendMessage({
        method: 'cancel-job',
        videoId: videoIdOf(tab.url),
        itag: qbusy.itag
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
    qbusy.jobId = 0;
    qbusy.set('starting', locale.get('pp_7'));
    quickDownload().then(
      r => {
        if (r.busy) {
          qbusy.sync(r.job);
        }
        else {
          if (r.jobId) {
            qbusy.jobId = r.jobId;
          }
          qbusy.end(r.error, r.cancelled, r.warning);
        }
      },
      error => {
        chrome.runtime.sendMessage({
          method: 'error',
          error: error.message || error
        });
        qbusy.end(locale.get(error.message || String(error)));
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
  progress(current, total) {
    if (current >= total) {
      qbusy.set('finishing', qbusy.dash === 'v' ? 'Merging…' : 'Saving…', 100);
    }
    else {
      const pc = Math.floor(current / total * 100);
      qbusy.set('downloading', pc + '%', pc);
    }
  },
  jobId: 0,
  sync(job) {
    const div = qbusy.div();
    const over = ['done', 'error', 'warning', 'cancelled'].includes(div.dataset.state);
    if (over && job.id === qbusy.jobId) {
      return;
    }
    if (job.dash !== undefined) {
      qbusy.dash = job.dash;
    }
    if (job.itag) {
      qbusy.itag = job.itag;
    }
    if (div.dataset.busy !== 'true' || over) {
      qbusy.set('starting', 'Starting…', 0);
    }
    if (job.id) {
      qbusy.jobId = job.id;
    }
    if (job.progress) {
      qbusy.progress(job.progress.current, job.progress.total);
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
    qbusy.sync({
      id: request.jobId,
      progress: request.progress
    });
  }
  else if (request.method === 'job-end' && qbusy.div().dataset.busy === 'true' &&
    (!qbusy.jobId || qbusy.jobId === request.jobId)) {
    qbusy.jobId = request.jobId;
    qbusy.end(request.error, request.cancelled, request.warning);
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
        const job = r.jobs && r.jobs[0];
        const div = qbusy.div();
        if (!div) { // the tile was turned off ("Live now")
          return;
        }
        if (job) {
          qbusy.sync(job);
        }
        else if (div.dataset.busy === 'true' && qbusy.jobId && !['done', 'error', 'warning', 'cancelled'].includes(div.dataset.state)) {
          const e = (r.ended || []).find(e => e.id === qbusy.jobId);
          if (e) {
            qbusy.end(e.error, e.cancelled, e.warning);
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

