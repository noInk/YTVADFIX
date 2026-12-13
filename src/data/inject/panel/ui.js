'use strict';

const tItem = document.getElementById('template-item');
const tPage = document.getElementById('template-page');
const items = document.getElementById('items');
const toolbar = document.getElementById('toolbar');

function page() {
  toolbar.textContent = '';
  const a = items.querySelector('a:last-of-type');
  if (a) {
    const pages = Math.floor(
      a.getBoundingClientRect().left / window.innerWidth
    ) + 1;
    for (let i = 1; i <= pages; i += 1) {
      const item = document.importNode(tPage.content, true);
      item.querySelector('label').textContent = i;
      item.querySelector('label').setAttribute('for', 'page-' + i);
      item.querySelector('input').id = 'page-' + i;
      item.querySelector('input').checked = i === 1;
      toolbar.appendChild(item);
    }
  }
}
window.addEventListener('resize', page);

function size(o) {
  const format = (bytes, si) => {
    const thresh = si ? 1000 : 1024;
    if (Math.abs(bytes) < thresh) {
      return bytes + ' B';
    }
    const units = ['kB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    let u = -1;
    do {
      bytes /= thresh;
      u += 1;
    }
    while (Math.abs(bytes) >= thresh && u < units.length - 1);
    return bytes.toFixed(1) + units[u];
  };

  const next = s => {
    const bytes = Number(s);
    if (isNaN(bytes)) {
      return 0;
    }
    else {
      return format(bytes, false);
    }
  };
  if (o.contentLength) {
    return Promise.resolve(next(o.contentLength));
  }
  else {
    const controller = new AbortController();
    const signal = controller.signal;
    return fetch(o.url, {
      signal
    }).then(response => {
      controller.abort();
      return next(response.headers.get('Content-Length'));
    });
  }
}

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

// human readable description of a format: same resolution/container can come in several codecs
// (e.g. "MP4 1080p" as H.264 and as AV1), so the codec is what tells them apart (Fix 2026)
const CODECS = [
  [/^avc1/, 'H.264', 'plays everywhere'],
  [/^(av01|av1)/, 'AV1', 'smallest files, needs recent devices/players'],
  [/^(vp09|vp9)/, 'VP9', 'efficient, modern browsers/players'],
  [/^(hev1|hvc1)/, 'HEVC', 'efficient, limited support'],
  [/^mp4a/, 'AAC', 'plays everywhere'],
  [/^opus/, 'Opus', 'efficient, modern players'],
  [/^vorbis/, 'Vorbis', ''],
  [/^ec-3/, 'E-AC-3', ''],
  [/^ac-3/, 'AC-3', '']
];
const codecOf = c => {
  const v = (c || '').trim().toLowerCase();
  const m = CODECS.find(([re]) => re.test(v));
  return m ? {name: m[1], note: m[2]} : {name: v.split('.')[0].toUpperCase() || '?', note: ''};
};
const kbps = f => Math.round((f.averageBitrate || f.bitrate || 0) / 1000);
// the audio merged with a video-only format (same rule as download.guessAudio)
let opusmixing = false;
let mergeMkv = false;
chrome.storage.local.get({
  opusmixing: false,
  mergeMkv: false
}, prefs => {
  opusmixing = prefs.opusmixing;
  mergeMkv = prefs.mergeMkv;
});
const bestAudio = (format, formats) => {
  const audios = (formats || []).filter(f => f.mimeType.startsWith('audio/'));
  const opus = format.container === 'mp4' && opusmixing ? audios.find(f => /opus/i.test(f.mimeType)) : undefined;
  return opus || audios.find(f => f.container === format.container) || audios[0];
};
const describe = (format, formats) => {
  const codecs = (format.codecs || '').split(',').map(c => c.trim()).filter(Boolean);
  const isVideo = format.mimeType.startsWith('video/');
  const hasAudio = !isVideo || Boolean(format.audioBitrate);
  const tags = [];
  const tips = [];
  const quality = format.qualityLabel || '';
  if (isVideo) {
    const v = codecOf(codecs[0]);
    tags.push({text: v.name, kind: 'codec'});
    // qualityLabel may already contain the frame rate ("1080p60") and "HDR"
    if (format.fps > 30 && /p\d/.test(quality) === false) {
      tags.push({text: format.fps + 'fps'});
    }
    const hdr = /HDR/i.test(quality) || /smpte2084|arib-std-b67/i.test(JSON.stringify(format.colorInfo || ''));
    if (hdr && /HDR/i.test(quality) === false) {
      tags.push({text: 'HDR', kind: 'hdr'});
    }
    tips.push('Video: ' + v.name + (v.note ? ' (' + v.note + ')' : '') + ' — ' + (codecs[0] || '?'));
    tips.push((format.width && format.height ? format.width + '×' + format.height + ', ' : '') +
      (format.fps ? format.fps + ' fps, ' : '') + (kbps(format) / 1000).toFixed(1) + ' Mbps');
    if (hasAudio) {
      const au = codecOf(codecs[1]);
      tags.push({text: '+ ' + au.name + ' ' + format.audioBitrate + 'k', kind: 'audio'});
      tips.push('Audio: ' + au.name + ' ' + format.audioBitrate + ' kbps (video and audio in one file)');
    }
    else {
      tags.push({text: 'video-only', kind: 'dim'});
      const best = bestAudio(format, formats);
      if (best) {
        const au = codecOf((best.codecs || '').split(',')[0]);
        const mkv = mergeMkv || best.container !== format.container;
        tips.push('Video only: merged with the best audio available, ' + au.name + ' ' + (kbps(best) || best.audioBitrate) +
          ' kbps (itag ' + best.itag + ')' + (mkv ? ', saved as .mkv' : '') + ', if "Combine" is on');
      }
      else {
        tips.push('Video only: YouTube offers no separate audio for this video, so it is saved without sound');
      }
    }
  }
  else {
    const au = codecOf(codecs[0]);
    // real average bitrate (audioBitrate is rounded to a standard value)
    tags.push({text: au.name + ' ' + (kbps(format) || format.audioBitrate) + 'k', kind: 'codec'});
    if (format.audioTrack && format.audioTrack.displayName) {
      tags.push({text: format.audioTrack.displayName.replace(/\s*original\s*/i, '').trim() || 'original', kind: 'dim'});
    }
    tips.push('Audio only: ' + au.name + (au.note ? ' (' + au.note + ')' : '') + ' — ' + (codecs[0] || '?'));
    tips.push(kbps(format) + ' kbps' + (format.audioSampleRate ? ', ' + Math.round(format.audioSampleRate / 100) / 10 + ' kHz' : '') +
      (format.audioChannels ? ', ' + (format.audioChannels === 2 ? 'stereo' : format.audioChannels + ' ch') : ''));
  }
  tips.push('itag ' + format.itag);
  // audio in an MP4 container is what players call M4A
  const container = (!isVideo && format.container === 'mp4' ? 'm4a' : format.container).toUpperCase();
  return {
    type: isVideo ? (hasAudio ? 'muxed' : 'video') : 'audio',
    title: container + (isVideo ? ' ' + quality : ' audio'),
    tags,
    tooltip: tips.join('\n')
  };
};

function build(o) {
  document.body.dataset.loading = false;
  o.formats.forEach(format => {
    let item = document.importNode(tItem.content, true);

    // label: container + resolution, then badges for codec, fps, HDR, audio (Fix 2026)
    const info = describe(format, o.formats);
    const label = item.querySelector('a > span:nth-child(2)');
    label.textContent = info.title;
    for (const t of info.tags) {
      const tag = document.createElement('span');
      tag.className = 'tag' + (t.kind ? ' ' + t.kind : '');
      tag.textContent = t.text;
      label.appendChild(tag);
    }
    item.querySelector('a').title = item.querySelector('a').dataset.info = info.tooltip;
    if (info.type === 'video') {
      item.querySelector('img').src = 'video-only.svg';
      item.querySelector('a').dash = 'v';
    }
    else if (info.type === 'audio') {
      item.querySelector('img').src = 'audio-only.svg';
      item.querySelector('a').dash = 'a';
    }

    item.querySelector('a').href = format.url;
    item.querySelector('a').download = o.videoDetails.title + '.' + format.container;
    item.querySelector('a').format = format;
    item.querySelector('a').dataset.itag = format.itag;

    // the size column (direct child: the label now contains badge spans too)
    const e = item.querySelector('a > span:last-child');
    if (Array.isArray(format.url)) {
      e.textContent = `Segments (${format.url.length})`;
    }
    else {
      size(format).then(
        size => e.textContent = size,
        () => e.textContent = 'NA'
      );
    }

    item = items.appendChild(item);
  });
  items.o = o;
  clip.update(); // times typed while the formats were loading

  page();

  // status "tick": ask the background periodically while the panel is visible
  const tick = () => {
    if (document.visibilityState !== 'visible') {
      return;
    }
    chrome.runtime.sendMessage({
      method: 'job-status',
      videoId: o.videoDetails.videoId
    }, r => {
      if (chrome.runtime.lastError || !r) {
        return;
      }
      for (const job of r.jobs || []) {
        const a = items.querySelector(`a[data-itag="${job.itag}"]`);
        if (a) {
          busy.sync(a, job);
        }
      }
      for (const e of r.ended || []) {
        const a = items.querySelector(`a[data-itag="${e.itag}"]`);
        if (a && a.dataset.busy === 'true' && a.jobId === e.id) {
          busy.end(a, e.error, e.warning, e.cancelled);
        }
      }
    });
  };
  tick();
  startTicker(tick);
}

document.addEventListener('change', e => {
  const id = /\d+/.exec(e.target.id);
  if (id) {
    items.style = `transform: translate(-${100 * (id[0] - 1)}%, 0)`;
  }
});

// busy state of a format while it is downloading / merging (Fix 2026)
const busy = {
  label(a) {
    const span = a.querySelector(':scope > span:last-child');
    if (span.dataset.original === undefined) {
      span.dataset.original = span.textContent;
    }
    return span;
  },
  start(a) {
    clearTimeout(a.busyTimer);
    a.dataset.busy = 'true';
    a.dataset.state = 'starting';
    a.style.setProperty('--progress', '0%');
    busy.label(a).textContent = 'Starting…';
  },
  progress(a, current, total) {
    a.dataset.busy = 'true';
    if (current >= total) {
      a.dataset.state = 'finishing';
      a.style.setProperty('--progress', '100%');
      busy.label(a).textContent = a.dash === 'v' ? 'Merging…' : 'Saving…';
    }
    else {
      const pc = Math.floor(current / total * 100);
      a.dataset.state = 'downloading';
      a.style.setProperty('--progress', pc + '%');
      busy.label(a).textContent = pc + '%';
    }
  },
  // show a job that is running in the background (started here, in the popup or in another tab)
  sync(a, job) {
    const over = ['done', 'error', 'warning', 'cancelled'].includes(a.dataset.state);
    // a late update of a job this item already finished showing: ignore it
    if (over && job.id === a.jobId) {
      return;
    }
    if (a.dataset.busy !== 'true' || over) {
      busy.start(a);
    }
    if (job.id) {
      a.jobId = job.id;
    }
    if (job.progress) {
      busy.progress(a, job.progress.current, job.progress.total);
    }
  },
  end(a, error, warning, cancelled) {
    if (['done', 'error', 'warning', 'cancelled'].includes(a.dataset.state)) {
      return;
    }
    const span = busy.label(a);
    // warning: the file is saved, but not merged/converted (no FFmpeg) or without audio (none on YouTube)
    a.dataset.state = error ? 'error' : (cancelled ? 'cancelled' : (warning ? 'warning' : 'done'));
    a.title = error || warning || a.dataset.info || '';
    span.textContent = error ? 'Error' : (cancelled ? 'Cancelled' : (warning ? '⚠ Saved' : '✓ Done'));
    clearTimeout(a.busyTimer);
    a.busyTimer = setTimeout(() => {
      delete a.dataset.busy;
      delete a.dataset.state;
      a.title = a.dataset.info || '';
      a.style.removeProperty('--progress');
      span.textContent = span.dataset.original;
    }, error || warning ? 6000 : 3000);
  }
};

const itemOf = request => {
  if (!items.o || (request.videoId && request.videoId !== items.o.videoDetails.videoId)) {
    return null;
  }
  return document.querySelector(`a[data-itag="${request.itag}"]`);
};
chrome.runtime.onMessage.addListener(request => {
  if (request.method === 'progress') {
    const a = itemOf(request);
    // also items this panel did not start (e.g. "Quick Download" from the popup)
    if (a) {
      busy.sync(a, {
        id: request.jobId,
        progress: request.progress
      });
    }
  }
  else if (request.method === 'job-end') {
    const a = itemOf(request);
    if (a && a.dataset.busy === 'true' && (!a.jobId || a.jobId === request.jobId)) {
      a.jobId = request.jobId;
      busy.end(a, request.error || '', request.warning || '', request.cancelled);
    }
  }
});

// only part of the video (Fix 2026): start and end times, for the MP4/M4A formats that have
// YouTube's index (video-only and audio-only); the others are greyed out while a part is set
// same as download.clippable: the video-only and audio formats, which come with an index of their pieces
const clippable = f => Boolean(f && f.initRange && f.indexRange && /^(video|audio)\/(mp4|webm)/.test(f.mimeType || ''));
/*
 * A time as YouTube shows it ("2:08:21", "8:21"), in seconds ("7701"), as in the file names and in
 * YouTube's "t=" links ("2h08m21s", "7701s"), the player's "2:08:21 / 2:13:01" (its first time), or
 * a link copied at the current time (its "t=" parameter). null when empty, NaN when not a time.
 */
const parseTime = text => {
  let t = String(text || '').replace(/\s+/g, '');
  if (!t) {
    return null;
  }
  const link = /[?&#]t=([^&#]+)/.exec(t);
  if (link) {
    t = link[1];
  }
  else if (t.includes('/')) {
    t = t.split('/')[0];
  }
  if (/^\d+(:[0-5]?\d){0,2}(\.\d+)?$/.test(t)) {
    return t.split(':').reduce((sum, n) => sum * 60 + Number(n), 0);
  }
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/i.exec(t);
  if (m && (m[1] || m[2] || m[3])) {
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  }
  return NaN;
};
const clip = {
  range: null, // {start, end} in seconds, or null for the whole video
  enabled: false, // "Download only part of a video" in the options (Misc), off by default
  update() {
    const from = document.getElementById('range-from');
    const to = document.getElementById('range-to');
    const length = Number(items.o && items.o.videoDetails.lengthSeconds) || Infinity;
    // option off: no fields, and whatever was typed in them is not used
    const start = clip.enabled ? parseTime(from.value) : null;
    const end = clip.enabled ? parseTime(to.value) : null;
    document.body.dataset.parts = clip.enabled;
    from.dataset.invalid = Number.isNaN(start) || start >= length;
    to.dataset.invalid = Number.isNaN(end);
    clip.range = null;
    if ((start !== null || end !== null) && !Number.isNaN(start) && !Number.isNaN(end)) {
      const s = start === null ? 0 : start;
      const e = end === null ? length : Math.min(end, length);
      if (e > s && Number.isFinite(e)) {
        clip.range = {start: s, end: e};
      }
      else if (s < length) {
        to.dataset.invalid = true; // the end comes before the start
      }
    }
    document.body.dataset.range = Boolean(clip.range);
    for (const a of items.querySelectorAll('a.item')) {
      const no = !clippable(a.format);
      a.dataset.norange = no;
      a.title = clip.range && no ? 'Only part of the video: available for the video-only and audio formats (this one has no index of its pieces)' :
        (a.dataset.info || '');
    }
  }
};
chrome.storage.local.get({
  partDownload: false
}, prefs => {
  clip.enabled = prefs.partDownload === true;
  clip.update();
});
chrome.storage.onChanged.addListener(changes => {
  if (changes.partDownload) {
    clip.enabled = changes.partDownload.newValue === true;
    clip.update();
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'range-from' || e.target.id === 'range-to') {
    clip.update();
  }
  // typing in a field clears the red mark of its clock
  const clock = document.querySelector('.range-now[data-field="' + e.target.id + '"]');
  if (clock) {
    delete clock.dataset.invalid;
  }
});
// a time the way YouTube shows it: 2:08:21, 8:21, 0:05 (with tenths of a second if there are any)
const formatTime = t => {
  const s = Math.floor(t);
  const pad = n => String(n).padStart(2, '0');
  const ms = pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) + (t % 1 ? String(t % 1).slice(1, 5) : '');
  return s >= 3600 ? Math.floor(s / 3600) + ':' + ms : ms.replace(/^0/, '');
};
// on leaving the field, show a valid time the way YouTube does (a pasted link with "t=7701" becomes "2:08:21")
document.addEventListener('change', e => {
  if (e.target.id === 'range-from' || e.target.id === 'range-to') {
    const t = parseTime(e.target.value);
    if (t !== null && !Number.isNaN(t)) {
      e.target.value = formatTime(t);
    }
  }
});
/* the clocks next to the start and the end: ask the YouTube page (data/inject/button.js) where the
   player is and put that time in their field, in whole seconds as YouTube shows it: the start
   rounded down and the end rounded up, so the second on screen is in the part. One question at a
   time: the answer goes to the clock that asked last. */
{
  let asking; // the clock waiting for an answer
  let timer;
  const fail = button => {
    button.dataset.invalid = true;
    button.title = 'The player\'s time could not be read (an ad, or another video in the player). Type the time instead.';
  };
  for (const button of document.querySelectorAll('.range-now')) {
    button.dataset.title = button.title;
    button.addEventListener('click', () => {
      clearTimeout(timer);
      asking = button;
      timer = setTimeout(() => { // no answer: the page was reloaded or the add-on updated
        fail(button);
        asking = undefined;
      }, 1000);
      window.parent.postMessage({
        iaextractor: 'current-time'
      }, '*');
    });
  }
  window.addEventListener('message', e => {
    if (e.source !== window.parent || !e.data || e.data.iaextractor !== 'current-time' || !asking) {
      return;
    }
    const button = asking;
    asking = undefined;
    clearTimeout(timer);
    const t = e.data.time;
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 0) {
      return fail(button);
    }
    delete button.dataset.invalid;
    button.title = button.dataset.title;
    const field = document.getElementById(button.dataset.field);
    field.value = formatTime(field.id === 'range-to' ? Math.ceil(t) : Math.floor(t));
    clip.update();
  });
}
