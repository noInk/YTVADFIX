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
