/* globals download, ffmpeg, locale */
'use strict';

// AAC post processing (Fix 2026): default re-encoding command, and lossless copy for audio that already is AAC
const AAC_DEFAULT = '-loglevel error -i %input -map 0:a -c:a aac -b:a 256k %output';
// the default until 2026.12.13.1: settings that still have it, unchanged, get the new one
const AAC_OLD = '-loglevel error -i %input -map 0:a -c:a aac -b:a 215k %output';
const AAC_COPY = '-loglevel error -i %input -map 0:a -c:a copy %output';
// a part of a single file, cut without re-encoding (the times are added by clipArgs)
const CUT_COPY = '-loglevel error -i %input -map 0 -c copy %output';

// "2h08m21s", "2m05s": the times of a part, in its file name (Fix 2026)
const clipLabel = seconds => {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor(s % 3600 / 60);
  const pad = n => String(n).padStart(2, '0');
  return (h ? h + 'h' + pad(m) : m) + 'm' + pad(s % 60) + 's';
};
// FFmpeg arguments for a part: each input is read from the chosen start ("-ss" before "-i", counted
// from the first fragment downloaded, which starts at or before it: FFmpeg goes back to the nearest
// key frame, so nothing is re-encoded) and the output lasts until the chosen end ("-t").
// MP4 and M4A outputs hide the frames before the start (an edit list), so they start at the exact
// time. WebM and MKV cannot: the video would start at its key frame, a second or more before the
// audio. For them (`matroska`) the part starts where the video's first fragment does (a key frame)
// for every input, so that video and audio start together, up to a few seconds early.
const clipArgs = (command, range, inputs, matroska = false) => {
  const dictionary = {};
  if (!range) {
    return [command, dictionary];
  }
  const video = inputs['%video'] || (matroska ? inputs['%input'] : undefined);
  const start = matroska && video && video.clipStart !== undefined ? Math.min(range.start, video.clipStart) : range.start;
  for (const [token, item] of Object.entries(inputs)) {
    const key = '%from_' + token.slice(1);
    command = command.replace('-i ' + token, '-ss ' + key + ' -i ' + token);
    dictionary[key] = Math.max(0, start - (item.clipStart || 0)).toFixed(3);
  }
  command = command.replace('%output', '-t %duration %output');
  dictionary['%duration'] = (range.end - start).toFixed(3);
  return [command, dictionary];
};
const MATROSKA = ['webm', 'mkv'];

/*
 * InnerTube player requests (see data/inject/youtbe-dl/youtube.js) must look like they come
 * from the emulated app client: its User-Agent, a youtube.com Origin and no browser cookies.
 * The request is tagged with "X-Iaextractor-Ua"; untagged requests are left alone.
 */
chrome.webRequest.onBeforeSendHeaders.addListener(d => {
  const marker = d.requestHeaders.find(h => h.name.toLowerCase() === 'x-iaextractor-ua');
  if (!marker) {
    return {};
  }
  const requestHeaders = d.requestHeaders.filter(h => [
    'x-iaextractor-ua', 'user-agent', 'origin', 'referer', 'cookie'
  ].includes(h.name.toLowerCase()) === false);
  requestHeaders.push({
    name: 'User-Agent',
    value: marker.value
  }, {
    name: 'Origin',
    value: 'https://www.youtube.com'
  });
  return {requestHeaders};
}, {
  urls: ['*://www.youtube.com/youtubei/v1/player*']
}, ['blocking', 'requestHeaders']);

function close(id, callback = () => {}) {
  chrome.tabs.executeScript(id, {
    'runAt': 'document_start',
    'code': `
      [...document.querySelectorAll('.iaextractor-webx-iframe')].forEach(p => p.parentNode.removeChild(p));
    `
  }, callback);
}

// Fix 2026: "download complete" notifications show the file (or the downloads folder); the others
// (FFmpeg missing, not converted...) open the options
const doneNotifications = new Map(); // notification id -> Firefox download id (or 0 for FFmpeg files)
chrome.notifications.onClicked.addListener(id => {
  if (doneNotifications.has(id)) {
    const downloadId = doneNotifications.get(id);
    if (downloadId) {
      chrome.downloads.show(downloadId);
    }
    else {
      chrome.downloads.showDefaultFolder();
    }
    chrome.notifications.clear(id);
    doneNotifications.delete(id);
  }
  else {
    chrome.runtime.openOptionsPage();
  }
});
chrome.notifications.onClosed.addListener(id => doneNotifications.delete(id));

// Fix 2026, option "Also say what was retried" (Misc, off by default): one line added to the
// download-complete notification, only if some parts had to be downloaded again or a link renewed
function summary(prefs, trouble) {
  if (!prefs.notifySummary || !trouble || (!trouble.parts && !trouble.renewals)) {
    return '';
  }
  const said = [];
  if (trouble.parts) {
    said.push(chrome.i18n.getMessage(trouble.parts === 1 ? 'message_13' : 'message_14', [String(trouble.parts)]));
  }
  if (trouble.renewals) {
    said.push(chrome.i18n.getMessage(trouble.renewals === 1 ? 'message_15' : 'message_16', [String(trouble.renewals)]));
  }
  return '\n' + said.join(', ');
}
function notifyDone(jobId, result, trouble) {
  chrome.storage.local.get({
    notification: true,
    notifyDone: true,
    notifySummary: false
  }, prefs => {
    if (!prefs.notification || !prefs.notifyDone || !result) {
      return;
    }
    const name = result.file.split(/[\\/]/).pop();
    const id = 'done-' + jobId;
    doneNotifications.set(id, result.downloadId || 0);
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: '/data/icons/48.png',
      title: locale.get('message_6'),
      message: name + '\n' + result.detail + ' ' + locale.get('message_10') + summary(prefs, trouble),
      isClickable: true
    });
  });
}

function notify(request) {
  chrome.storage.local.get({
    notification: true
  }, prefs => {
    if (prefs.notification) {
      const message = locale.get(request.error || request.message || request);
      const optns = Object.assign({
        type: 'basic',
        iconUrl: '/data/icons/48.png',
        title: locale.get('title'),
        message
      }, {
        // requireInteraction: request.requireInteraction,
        isClickable: request.isClickable
      });
      chrome.notifications.create(optns);
    }
  });
}

// running downloads, keyed by "videoId:itag" (Fix 2026). Lives in the background so that the
// popup (which closes) and the in-page panel both see the same state and cannot start duplicates.
const jobs = new Map();
// Fix 2026.12.21.1: an update that arrives while downloads are running waits for them (installing it
// restarts the extension and stops every download); it is installed once none is left
let updateWaiting = false;
const installUpdate = () => {
  if (updateWaiting && jobs.size === 0) {
    chrome.runtime.reload();
  }
};
if (chrome.runtime.onUpdateAvailable) {
  chrome.runtime.onUpdateAvailable.addListener(() => {
    updateWaiting = true;
    installUpdate();
  });
}
// finished jobs are kept for a minute so a page that missed the "job-end" message still learns the result
const ended = new Map();
let jobSeq = 0;
// AbortController of every running job (kept apart: "jobs" entries are sent to the pages)
const jobControllers = new Map(); // not "controllers": that name is a deprecated, Firefox-only window property
const broadcast = msg => chrome.runtime.sendMessage(msg, () => chrome.runtime.lastError);

// the toolbar icon follows the "Theme" option: "auto" leaves it to Firefox, which picks the icon for
// light or dark toolbars (theme_icons in the manifest); "light" and "dark" force one of the two
{
  const ICONS = {
    light: {16: '/data/icons/16.png', 32: '/data/icons/32.png', 64: '/data/icons/64.png'},
    dark: {16: '/data/icons/dark/16.png', 32: '/data/icons/dark/32.png', 64: '/data/icons/dark/64.png'}
  };
  const ba = chrome.browserAction;
  const apply = theme => {
    if (ba && ba.setIcon) {
      ba.setIcon({path: ICONS[theme] || null}); // null: back to the manifest's (theme-aware) icon
    }
  };
  chrome.storage.local.get({theme: 'auto'}, prefs => {
    if (ICONS[prefs.theme]) {
      apply(prefs.theme);
    }
  });
  chrome.storage.onChanged.addListener(changes => {
    if (changes.theme) {
      apply(changes.theme.newValue);
    }
  });
}

// Fix 2026: downloads run here, in the background, so they go on and end with their notification even
// when YouTube moves to another video and the download panel closes with the page. The toolbar button
// shows it: a badge with the number of downloads running, and their progress in its tooltip; when the
// last one ends, "✓" (or "!" for an error, "⚠" for a warning) for a few seconds.
const badge = (() => {
  const ba = chrome.browserAction;
  let timer;
  let last = 0;
  let pending;
  const title = () => chrome.runtime.getManifest().name;
  const show = ended => {
    if (!ba) {
      return;
    }
    clearTimeout(timer);
    // white text on every badge colour; without it Firefox picks black on light colours (the orange)
    if (ba.setBadgeTextColor) {
      ba.setBadgeTextColor({color: '#ffffff'});
    }
    const running = [...jobs.values()];
    if (running.length) {
      ba.setBadgeText({text: String(running.length)});
      ba.setBadgeBackgroundColor({color: '#ff6c09'}); // the orange of the popup and the panel
      ba.setTitle({title: title() + '\n' + running.map(j => {
        const p = j.progress && j.progress.total ? Math.floor(j.progress.current / j.progress.total * 100) : 0;
        return (j.name || 'Download') + ': ' + (j.state === 'finishing' ? locale.get('badge_finishing') : p + '%');
      }).join('\n')});
    }
    else if (ended && !ended.cancelled) {
      ba.setBadgeText({text: ended.error ? '!' : ended.warning ? '⚠' : '✓'});
      ba.setBadgeBackgroundColor({color: ended.error ? '#b3261e' : ended.warning ? '#8d5a00' : '#2e7d32'});
      ba.setTitle({title: title()});
      timer = setTimeout(() => ba.setBadgeText({text: ''}), 8000);
    }
    else {
      ba.setBadgeText({text: ''});
      ba.setTitle({title: title()});
    }
  };
  return {
    // progress: at most once a second
    update() {
      const wait = 1000 - (Date.now() - last);
      if (wait <= 0) {
        last = Date.now();
        show();
      }
      else if (!pending) {
        pending = setTimeout(() => {
          pending = null;
          last = Date.now();
          show();
        }, wait);
      }
    },
    end(ended) {
      clearTimeout(pending);
      pending = null;
      show(ended);
    }
  };
})();

// only a part of the video, from a start to an end time in seconds (Fix 2026): checked, and its
// label ("1m00s-2m30s") set; returns the message of an error
const clipRange = request => {
  if (request.range) {
    const start = Number(request.range.start);
    const end = Number(request.range.end);
    if (!(start >= 0 && end > start)) {
      return 'error_range_times';
    }
    if (!download.clippable(request.format)) {
      return 'error_range_format';
    }
    request.range = {start, end};
    request.clipLabel = clipLabel(start) + '-' + clipLabel(end);
  }
  return '';
};
// "win" on Windows: whole paths there must stay within 259 characters (download.naming)
let platformOS = '';
// Fix 2026.12.22.1: of Firefox's download folder only its LENGTH is kept, in characters, never the
// folder itself (it holds e.g. the user's account name): "firefoxDirLength" in storage.local, an
// integer, 0 when unknown. It is an estimate for the check before a download (download.naming); it
// is corrected after each download, from the file Firefox has just saved, and written only when it
// changed. The final file is checked again with its real folder (fitOutput), so a stale value can
// only make the question before the download appear when not needed, or not appear once.
const dirLength = v => Number.isInteger(v) && v > 0 && v < 32768 ? v : 0;
const learnFirefoxDir = (file, stored) => {
  const length = dirLength(ffmpeg.parent(file).replace(/[\\/]+$/, '').length);
  if (length && length !== dirLength(stored)) {
    chrome.storage.local.set({firefoxDirLength: length});
  }
};
// the name of a merged or converted file, in its real folder: on Windows within 259 characters
// with "-99.opus" (the longest that FFmpeg's output may add), unless the folder leaves less than 20
// (too long: said before the download; a shorter name would not help)
const fitOutput = (root, leafname) => {
  if (platformOS !== 'win') {
    return leafname;
  }
  const free = self.filePattern.winRoom(root, self.filePattern.OUT_TAIL);
  return free >= self.filePattern.MIN_NAME && leafname.length > free ?
    self.filePattern.cut(leafname, free).replace(/[\s\-_,.]+$/, '') : leafname;
};
if (chrome.runtime.getPlatformInfo) {
  chrome.runtime.getPlatformInfo(info => platformOS = (info && info.os) || '');
}

chrome.runtime.onMessage.addListener((request, sender, response) => {
  if (request.method === 'error' || request.method === 'message') {
    notify(request);
  }
  else if (request.method === 'display-panel') {
    const id = request.tabId || sender.tab.id;
    // Fix 2026: only on video pages (watch, shorts, live); not on the home page, searches... nor on
    // /embed/ pages (players embedded in other sites are not supported). /live/ stays: an ended live
    // stream is an ordinary video there; one still on air gets "can be downloaded once it has ended".
    const isVideoPage = url => /^https?:\/\/(www\.|m\.)?youtube\.com\/(watch\?(.*&)?v=|shorts\/|live\/)[\w-]{11}/
      .test(url || '');
    const tabUrl = (sender.tab && sender.tab.id === id && sender.tab.url) || request.tabUrl;
    if (tabUrl && !isVideoPage(tabUrl)) {
      notify({message: 'message_5'});
      return;
    }

    chrome.tabs.executeScript(id, {
      'runAt': 'document_start',
      'code': `!!document.querySelector('.iaextractor-webx-iframe')`
    }, rs => {
      const error = chrome.runtime.lastError;
      const r = rs && rs[0];
      if (error) {
        notify(error);
      }
      else if (r) {
        close(id);
      }
      else {
        // Fix 2026: a live stream still on air cannot be downloaded: at /live/… say so instead of opening
        // the panel; at /watch?v=… the panel opens and shows the same message (an ended stream, or no
        // answer from the page, opens it as usual)
        chrome.tabs.sendMessage(id, {
          method: 'live-status'
        }, s => {
          chrome.runtime.lastError;
          const open = () => chrome.tabs.executeScript(id, {
            'runAt': 'document_start',
            'file': '/data/inject/panel.js'
          });
          if (!s || !s.live || !/^https?:\/\/[^/]+\/live\//.test(tabUrl || '') || !window.getFullInfo) {
            return open();
          }
          // the player keeps saying "live" after the stream has ended (until the page is reloaded):
          // only YouTube's answer keeps the panel closed
          window.getFullInfo(s.videoId).then(open, e => e && e.live ? notify({message: 'message_12'}) : open());
        });
      }
    });
  }
  else if (request.method === 'notify') {
    notify(request);
  }
  // Fix 2026: "Copy diagnostics" in the options; events from the extractor in the popup/panel
  else if (request.method === 'diag-log') {
    // from the panel or the popup: they read YouTube with the cookies of their own window
    download.log(String(request.text || '').slice(0, 300) + (sender.tab && sender.tab.incognito ? ' (private window)' : ''));
  }
  else if (request.method === 'diagnostics') {
    response({
      events: download.events.slice(),
      ended: [...ended.values()].sort((a, b) => b.at - a.at).slice(0, 10).map(e =>
        new Date(e.at).toISOString().slice(11, 19) + ' itag ' + e.itag + ' (' + (e.dash || 'single') + ')' +
        (e.incognito ? ', private window' : '') + ': ' +
        (e.cancelled ? 'cancelled' : e.error ? 'error: ' + e.error : e.warning ? 'warning: ' + e.warning : 'done'))
    });
  }
  // Fix 2026.12.22.1: from the panel or the popup, before a download starts: the name it will get,
  // when it has to be shortened ({} otherwise), so that they can let the user change it. Reads only
  // this extension's settings; nothing is downloaded and the Helper is not asked.
  else if (request.method === 'name-check') {
    if (clipRange(request)) {
      response({});
      return;
    }
    chrome.storage.local.get({doMerge: true, opusmixing: false, saveAs: false, savein: '', firefoxDirLength: 0,
      fullwidth: false, nameChars: ''}, prefs => {
      prefs.os = platformOS;
      prefs.firefoxDirLength = dirLength(prefs.firefoxDirLength);
      const n = download.naming(request, prefs, download.audioFor(request, prefs.doMerge, prefs.opusmixing));
      response(n.reason && !prefs.saveAs ? n : {});
    });
    return true;
  }
  else if (request.method === 'download') {
    const rangeError = clipRange(request);
    if (rangeError) {
      response({error: locale.get(rangeError)});
      return;
    }
    if (request.range) {
      request.filename += ' - ' + request.clipLabel;
    }
    const key = (request.videoId || '') + ':' + request.format.itag;
    if (jobs.has(key)) {
      response({busy: true, job: jobs.get(key)});
      return;
    }
    ended.delete(key);
    const jobId = jobSeq += 1;
    const controller = new AbortController();
    jobControllers.set(key, controller);
    jobs.set(key, {
      id: jobId,
      videoId: request.videoId,
      itag: request.format.itag,
      dash: request.dash,
      name: String(request.filename || '').slice(0, 80),
      quick: Boolean(request.quick), // started by Quick Download: the popup's "✕ Cancel" stops it
      state: 'starting',
      progress: null
    });
    badge.update();
    chrome.storage.local.get({
      opusmixing: false,
      mergeMkv: false,
      doMerge: true,
      toAudio: true,
      toMP3: false,
      toAAC: false,
      aacReencode: false,
      diskParts: false,
      diskPartSize: 1024,
      notifyDone: true,
      remove: true,
      ffmpeg: '',
      savein: '',
      saveAs: false,
      firefoxDirLength: 0,
      fullwidth: false,
      nameChars: '',
      commands: {
        toMP3: '-loglevel error -i %input -q:a 0 %output',
        toAAC: AAC_DEFAULT,
        toAudio: '-loglevel error -i %input -acodec copy -vn %output',
        muxing: '-loglevel error -i %audio -i %video -acodec copy -vcodec copy %output'
      }
    }, prefs => {
      prefs.os = platformOS;
      prefs.firefoxDirLength = dirLength(prefs.firefoxDirLength);
      // the panel keeps the clicked item busy until this reply (Fix 2026)
      let finished = false;
      let result = null; // final file, for the "download complete" notification
      let trouble = null; // parts retried and links renewed, for the optional summary
      const finish = (error, warning) => {
        if (finished) {
          return;
        }
        finished = true;
        jobs.delete(key);
        jobControllers.delete(key);
        // a waiting update, once the last download is over (after its notification)
        if (updateWaiting) {
          setTimeout(installUpdate, 3000);
        }
        const cancelled = Boolean(error && error.cancelled);
        if (cancelled) {
          error = null;
        }
        // Fix 2026.12.19.1: a download started from a private window that YouTube keeps refusing (the
        // panel reads YouTube with the cookies of its own window; once, a new private session helped)
        const incognito = Boolean(sender.tab && sender.tab.incognito);
        if (error && incognito && /^YouTube refused the download link/.test(error.message || '')) {
          error = Error(error.message + '. ' + locale.get('error_private_refused'));
        }
        ended.set(key, {
          id: jobId,
          videoId: request.videoId,
          itag: request.format.itag,
          dash: request.dash,
          incognito,
          error: error ? locale.get(error.message || String(error)) : '',
          warning: warning || '',
          cancelled,
          at: Date.now()
        });
        badge.end({error, warning, cancelled});
        const reply = error ? {error: locale.get(error.message || String(error)), jobId} :
          (cancelled ? {cancelled: true, jobId} : {done: true, jobId, warning});
        broadcast(Object.assign({
          method: 'job-end',
          jobId,
          videoId: request.videoId,
          itag: request.format.itag
        }, reply));
        try {
          response(reply);
        }
        catch (e) {}
        // nothing to add after an error, a cancellation or a warning (already notified)
        if (!error && !cancelled && !warning) {
          notifyDone(jobId, result, trouble);
        }
      };
      const failed = e => {
        // a cancelled download is not an error worth a notification
        if (!e || !e.cancelled) {
          notify(e);
        }
        // failed while merging or converting: the options page checks FFmpeg and the native host
        // again next time instead of showing their last results (Fix 2026)
        if (jobs.has(key) && jobs.get(key).state === 'finishing' && !(e && e.cancelled)) {
          chrome.storage.local.remove('setupCheck');
        }
        finish(e);
      };

      const progress = progress => {
        const job = jobs.get(key);
        if (job) {
          job.progress = progress;
          job.state = progress.current >= progress.total ? 'finishing' : 'downloading';
          badge.update();
        }
        const msg = {
          method: 'progress',
          progress,
          jobId,
          videoId: request.videoId,
          itag: request.format.itag,
          dash: request.dash
        };
        if (sender.tab) {
          chrome.tabs.sendMessage(sender.tab.id, msg, () => chrome.runtime.lastError);
        }
        // extension pages (the in-page panel, the popup) also listen here; the panel only
        // updates the item it marked as busy (Fix 2026)
        chrome.runtime.sendMessage(msg, () => chrome.runtime.lastError);
      };

      // Fix 2026: YouTube's links expire after a few hours; during a long download an expired link
      // is read again (one request for video and audio together) and the download goes on.
      // A file that asks again gets a new reading from YouTube, not the link it was just given:
      // YouTube sometimes hands out a link that refuses every byte past a point of the file, and
      // only a new reading gives a different link (Fix 2026.12.19.1).
      let renewing = null; // {info, used: itags that already took their link from it}
      const refresh = request.videoId && window.getFullInfo ? itag => {
        if (!renewing || renewing.used.has(itag)) {
          const r = {info: window.getFullInfo(request.videoId), used: new Set()};
          renewing = r;
          r.info.catch(() => {}).then(() => setTimeout(() => {
            if (renewing === r) {
              renewing = null;
            }
          }, 10000));
        }
        const r = renewing;
        r.used.add(itag);
        return r.info.then(info => info.formats.find(f => f.itag === itag));
      } : undefined;
      download.get(request, prefs, progress, controller.signal, refresh).then(ds => {
        trouble = ds.trouble;
        // files are saved: from here on (FFmpeg) the job cannot be cancelled
        if (jobs.has(key)) {
          jobs.get(key).state = 'finishing';
          badge.update();
        }
        const vd = ds.length === 1 ? ds[0] : (ds.filter(o => o.mime.startsWith('video')).shift() || ds[0]);
        // Fix 2026.12.22.1: the real length of Firefox's download folder, from a file it has just
        // saved there, for the next names: not from one saved through "Save as" (the folder chosen
        // in the dialog), but with "Always ask" the audio of a merge is saved without asking, in
        // Firefox's folder, so it is learned from that one
        const unasked = ds.find(d => d && !d.asked && d.filename);
        if (unasked) {
          learnFirefoxDir(unasked.filename, prefs.firefoxDirLength);
        }
        // Fix 2026.12.21.1: a file saved through the "Save as" dialog: merged and converted files go
        // to the folder chosen there ("Save merged and converted files in" is for the other
        // downloads), and keep the name typed there (the audio's name, when shorter, used to win)
        const root = vd.asked ? ffmpeg.parent(vd.filename) : prefs.savein || ffmpeg.parent(vd.filename);
        let [leafname, extension] = ffmpeg.extract(vd.filename);
        const ad = ds.length > 1 ? ds.filter(d => d !== vd).shift() : undefined;
        // only the marker at the end (before a "(1)" Firefox may add): a title such as "Concert -
        // PART 2" keeps its words (Fix 2026.12.23.1; it used to lose the first " - PART")
        leafname = leafname.replace(/ - (?:DASH_V|DASH_A|PART)(\(\d+\))?$/, '$1');
        // Fix 2026.12.22.1: checked again with the folder where it really goes
        leafname = fitOutput(root, leafname);
        const range = request.range;
        const audioOnly = request.dash === 'a' || (request.format.mimeType || '').startsWith('audio/');

        // audio and video muxing
        if (ds.length === 2 && prefs.doMerge && !prefs.ffmpeg) {
          notify({
            message: 'message_2',
            isClickable: true,
            requireInteraction: true
          });
          window.setTimeout(() => chrome.runtime.openOptionsPage(), 2000);
          finish(null, locale.get('message_2'));
        }
        else if (ds.length === 2 && prefs.doMerge) {
          // video and audio in different containers: MP4 video with Opus audio ("opusmixing", or no
          // AAC on YouTube), or WebM video with AAC audio (no Opus on YouTube; WebM cannot hold AAC,
          // FFmpeg refuses it). Saved as MKV, which holds both; otherwise the video's container, unless
          // "Always save merged files as .mkv" is on, e.g. for H.264/AV1 + AAC in MKV (Fix 2026)
          if (prefs.mergeMkv || (ad.mime || '').split('/')[1] !== request.format.container) {
            extension = 'mkv';
          }
          ffmpeg.resolve(root, leafname, extension).then(output => {
            result = {
              file: output,
              detail: locale.get('message_7')
            };
            const [command, cut] = clipArgs(prefs.commands.muxing, range, {'%audio': ad, '%video': vd}, MATROSKA.includes(extension));
            return ffmpeg.convert(prefs.ffmpeg, command, Object.assign({
              '%audio': ad.filename,
              '%video': vd.filename,
              '%output': output
            }, cut));
          }).then(() => {
            if (prefs.remove) {
              return ffmpeg.remove([vd.filename, ad.filename]);
            }
          }).then(() => finish(), failed);
        }
        // post processing (Fix 2026): only for "audio-only" downloads; videos (with or without
        // audio) are never converted or deleted
        else if (ds.length === 1 && audioOnly && (prefs.toAudio || prefs.toMP3 || prefs.toAAC)) {
          if (!prefs.ffmpeg) {
            notify({
              message: 'message_4',
              isClickable: true
            });
            finish(null, locale.get('message_4'));
          }
          else {
            const codecs = ((request.format.codecs || '') + ' ' + (request.format.mimeType || '')).toLowerCase();
            const isAAC = codecs.indexOf('mp4a') !== -1;
            const isOpus = codecs.indexOf('opus') !== -1;
            const isVorbis = codecs.indexOf('vorbis') !== -1;
            let ext;
            let command;
            // Extract audio: lossless copy into the audio's own container (.m4a, .opus, .ogg)
            if (prefs.toAudio) {
              ext = isAAC ? 'm4a' : (isOpus ? 'opus' : (isVorbis ? 'ogg' : extension));
              command = prefs.commands.toAudio;
            }
            // MP3: always re-encoded
            else if (prefs.toMP3) {
              ext = 'mp3';
              command = prefs.commands.toMP3;
            }
            // AAC: copied when the audio already is AAC (unless "re-encode AAC too" is on, for devices
            // that have problems with low bitrates), otherwise re-encoded with the AAC command
            // (settings saved before this option existed have no "toAAC" command)
            else {
              ext = 'm4a';
              command = isAAC && !prefs.aacReencode ? AAC_COPY :
                (prefs.commands.toAAC && prefs.commands.toAAC !== AAC_OLD ? prefs.commands.toAAC : AAC_DEFAULT);
            }
            ffmpeg.resolve(root, leafname, ext).then(output => {
              result = {
                file: output,
                detail: locale.get('message_8') + ' ' + ext.toUpperCase() + '.'
              };
              const [args, cut] = clipArgs(command, range, {'%input': vd});
              return ffmpeg.convert(prefs.ffmpeg, args, Object.assign({
                '%input': vd.filename,
                '%output': output
              }, cut));
            }).then(() => {
              if (prefs.remove) {
                return ffmpeg.remove([vd.filename]);
              }
            }).then(() => finish(), failed);
          }
        }
        // a part of a single file (not merged, not converted): cut at the chosen times with FFmpeg;
        // without FFmpeg the downloaded fragments stay, a few seconds longer than asked (Fix 2026)
        else if (range && ds.length === 1) {
          const silent = ds.noAudio ? locale.get('message_11') : '';
          if (!prefs.ffmpeg) {
            result = {file: vd.filename, downloadId: vd.id, detail: locale.get('message_9')};
            notify({message: 'message_18'});
            finish(null, locale.get('message_18'));
          }
          else {
            ffmpeg.resolve(root, leafname, extension).then(output => {
              result = {
                file: output,
                detail: locale.get('message_17')
              };
              // a video alone in WebM starts at its key frame anyway; said here so the length is right
              const [args, cut] = clipArgs(CUT_COPY, range, {'%input': vd}, !audioOnly && MATROSKA.includes(extension));
              return ffmpeg.convert(prefs.ffmpeg, args, Object.assign({
                '%input': vd.filename,
                '%output': output
              }, cut));
            }).then(() => {
              if (prefs.remove) {
                return ffmpeg.remove([vd.filename]);
              }
            }).then(() => {
              if (silent) {
                notify({message: 'message_11'});
              }
              finish(null, silent);
            }, failed);
          }
        }
        // "Combine" is on but YouTube offers no separate audio: the video is saved without sound
        else if (ds.noAudio) {
          result = {
            file: vd.filename,
            downloadId: vd.id,
            detail: locale.get('message_9')
          };
          notify({
            message: 'message_11'
          });
          finish(null, locale.get('message_11'));
        }
        else {
          result = {
            file: vd.filename,
            downloadId: vd.id,
            detail: locale.get('message_9')
          };
          finish();
        }
      }).catch(failed);
    });
    return true;
  }
  // cancel a running download (not possible any more once FFmpeg is merging/converting)
  else if (request.method === 'cancel-job') {
    const key = request.key || (request.videoId + ':' + request.itag);
    const job = jobs.get(key);
    const controller = jobControllers.get(key);
    if (job && controller && job.state !== 'finishing') {
      controller.abort();
      response({ok: true});
    }
    else {
      response({ok: false});
    }
  }
  else if (request.method === 'job-status') {
    for (const [k, e] of ended) {
      if (Date.now() - e.at > 60000) {
        ended.delete(k);
      }
    }
    const mine = j => !request.videoId || j.videoId === request.videoId;
    response({
      jobs: [...jobs.values()].filter(mine),
      ended: [...ended.values()].filter(mine)
    });
  }
  //
  if (request.method === 'close-panel') {
    const id = request.tabId || sender.tab.id;
    close(id, response);
    return true;
  }
  // the panel's arrow (Fix 2026): left half of the player, or back to the right; the panel also
  // asks the page directly (data/inject/button.js), this is the same thing from here
  if (request.method === 'panel-side' && sender.tab) {
    const left = request.left === true ? '0' : '';
    chrome.tabs.executeScript(sender.tab.id, {
      'runAt': 'document_start',
      'code': `
        [...document.querySelectorAll('.iaextractor-webx-iframe')].forEach(p => p.style.left = '${left}');
      `
    }, () => chrome.runtime.lastError);
  }
});

// the project page (homepage_url, GitHub Pages): after installing it says how to set up FFmpeg;
// after an update it links to the changes, only with the option "faqs" on (off by default)
{
  const {onInstalled, getManifest} = chrome.runtime;
  const {version} = getManifest();
  const page = getManifest().homepage_url;
  onInstalled.addListener(({reason, previousVersion}) => {
    chrome.storage.local.get({
      'faqs': false
    }, prefs => {
      if ((reason === 'install' || (prefs.faqs && reason === 'update')) && previousVersion !== version) {
        chrome.tabs.create({
          url: page + '?version=' + version +
            (previousVersion ? '&p=' + previousVersion : '') +
            '&type=' + reason,
          active: reason === 'install'
        });
      }
    });
  });
}
