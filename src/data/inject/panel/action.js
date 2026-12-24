/* globals build, items, busy, clip, clippable */
'use strict';

const args = new URLSearchParams(location.search);

const s = document.getElementById('youtube');
s.onload = () => {
  window.getFullInfo(args.get('href')).then(o => {
    build(o);
    if (o.formats.length === 0) {
      items.setAttribute('pack', 'center');
      items.setAttribute('align', 'center');
      items.textContent = 'No Link Available for This Video';
    }
  }).catch(e => {
    document.body.dataset.loading = false;
    items.setAttribute('pack', 'center');
    items.setAttribute('align', 'center');
    items.textContent = e.message;
    console.warn(e);
  });
};
s.src = '../youtbe-dl/youtube.js';

document.addEventListener('click', e => {
  const cmd = e.target.dataset.cmd;
  // cancel a running download of this format (Fix 2026)
  if (cmd === 'cancel-job') {
    e.preventDefault();
    e.stopPropagation();
    const a = e.target.closest('a');
    if (a && a.format && a.dataset.busy === 'true') {
      e.target.dataset.pending = 'true';
      chrome.runtime.sendMessage({
        method: 'cancel-job',
        videoId: items.o.videoDetails.videoId,
        itag: a.format.itag
      }, () => {
        chrome.runtime.lastError;
        delete e.target.dataset.pending;
      });
    }
    return;
  }
  if (cmd === 'toggle-toolbar') {
    e.preventDefault();
    const item = e.target.parentNode;
    [...items.querySelectorAll('a')]
      .filter(a => a !== item)
      .forEach(a => a.dataset.toolbar = 'false');
    item.dataset.toolbar =
    document.body.dataset.integration =
      item.dataset.toolbar === 'false';
    return;
  }
  else if (cmd === 'panel-side') {
    // Fix 2026: ask the page (data/inject/button.js) to move this panel to the other half of the
    // player. Only this panel, until it is closed: the panel is not reloaded, nothing is saved.
    const left = document.body.dataset.side !== 'left';
    window.parent.postMessage({
      iaextractor: 'panel-side',
      left
    }, '*');
    chrome.runtime.sendMessage({
      method: 'panel-side',
      left
    }, () => chrome.runtime.lastError);
    document.body.dataset.side = left ? 'left' : 'right';
    e.target.title = left ? 'Move the panel back to the right half of the player' :
      'Move the panel to the left half of the player, until it is closed (what you typed stays)';
  }
  else if (cmd === 'close-me') {
    // Fix 2026: ask the page's content script directly (works even if the background round trip
    // fails), and keep the background path as a fallback
    window.parent.postMessage({
      iaextractor: 'close-panel'
    }, '*');
    chrome.runtime.sendMessage({
      method: 'close-panel'
    }, () => chrome.runtime.lastError);
  }
  else if (cmd === 'download-with-tdm') {
    const item = document.querySelector('.item[data-toolbar=true]');
    if (item) {
      let id = 'pabnknalmhfecdheflmcaehlepmhjlaa';

      let link = 'https://chrome.google.com/webstore/detail/pabnknalmhfecdheflmcaehlepmhjlaa';
      if (navigator.userAgent.indexOf('Firefox') !== -1) {
        id = 'jid0-dsq67mf5kjjhiiju2dfb6kk8dfw@jetpack';
        link = 'https://addons.mozilla.org/firefox/addon/turbo-download-manager/';
      }
      else if (navigator.userAgent.indexOf('OPR') !== -1) {
        id = 'lejgoophpfnabjcnfbphcndcjfpinbfk';
        link = 'https://addons.opera.com/extensions/details/turbo-download-manager/';
      }
      else if (navigator.userAgent.indexOf('Edg/') !== -1) {
        id = 'mkgpbehnmcnadhklbcigfbehjfnpdblf';
        link = 'https://microsoftedge.microsoft.com/addons/detail/mkgpbehnmcnadhklbcigfbehjfnpdblf';
      }

      chrome.storage.local.get({
        pattern: '[file_name].[extension]',
        fullwidth: false,
        nameChars: ''
      }, prefs => {
        const o = document.getElementById('items').o;
        const {format} = item;
        // Fix 2026.12.22.1: within 200 bytes too, shortened directly (no question: Turbo Download
        // Manager saves it, in its own folder); the extension always follows whole
        let pattern = prefs.pattern;
        let values = {
          ...filePattern.details(o.videoDetails),
          download_date: filePattern.today(),
          part: '',
          video_resolution: format.qualityLabel,
          audio_bitrate: format.audioBitrate,
          format: filePattern.codecs(format)
        };
        // Options › 3 "Characters from the title", before measuring
        [pattern, values] = filePattern.applyMode(pattern, values, filePattern.nameMode(prefs));
        const filename = (filePattern.fit(pattern, values).trim() || o.videoDetails.videoId) + '.' + format.container;
        const job = {
          threads: 3,
          filename
        };
        job[Array.isArray(format.url) ? 'links' : 'link'] = format.url;
        chrome.runtime.sendMessage(id, {
          method: 'add-jobs',
          jobs: [job]
        }, resp => {
          if (!resp) {
            chrome.tabs.create({
              url: link
            });
          }
        });
      });
    }
  }
  // do not load audio or video files inside the iframe
  const a = e.target.closest('a');
  if (a) {
    if (a.format) {
      e.stopPropagation();
      e.preventDefault();
      // already downloading: ignore further clicks until the job is over
      if (a.dataset.busy === 'true') {
        return;
      }
      // a part is set and this format cannot be downloaded in part (Fix 2026)
      if (clip.range && !clippable(a.format)) {
        return;
      }
      const range = clip.range;
      a.jobId = 0;
      busy.start(a);

      const o = document.getElementById('items').o;

      chrome.storage.local.get({
        pattern: '[file_name].[extension]'
      }, prefs => {
        const {format, dash} = a;
        // the name is built by the background from the pattern, with the resolution and the bitrate
        // of the files it saves (Fix 2026.12.21.1); `filename` is only shown in the lists
        const details = filePattern.details(o.videoDetails);
        const filename = filePattern.fill(prefs.pattern, {...details, download_date: filePattern.today(), part: '',
          video_resolution: format.qualityLabel,
          audio_bitrate: format.audioBitrate, format: filePattern.codecs(format)}).trim() || o.videoDetails.videoId;
        const request = {
          method: 'download',
          videoId: o.videoDetails.videoId,
          filename,
          pattern: prefs.pattern,
          details,
          format,
          dash,
          range,
          formats: o.formats
        };
        const send = () => chrome.runtime.sendMessage(request, r => {
          const error = chrome.runtime.lastError;
          // the same format is already downloading (e.g. started from the popup):
          // stay busy, "job-end" will release it
          if (r && r.busy) {
            busy.sync(a, r.job);
            return;
          }
          if (r && r.jobId) {
            a.jobId = r.jobId;
          }
          busy.end(a, r && r.error ? r.error : (error && !r ? error.message : ''), r && r.warning, r && r.cancelled);
        });
        // Fix 2026.12.22.1: a name that has to be shortened is shown first, to change it or cancel
        chrome.runtime.sendMessage({...request, method: 'name-check'}, async n => {
          if (chrome.runtime.lastError || !n) {
            n = {};
          }
          if (n.reason) {
            const typed = await self.namePrompt(n);
            if (typed === null) {
              busy.end(a, '', '', true);
              return;
            }
            request.name = typed;
          }
          send();
        });
      });
    }
  }
});
