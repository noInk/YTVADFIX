'use strict';

/* Fix 2026.12.21.1: after an update (or a reload of the extension), Firefox runs this script again
   in the YouTube tabs already open, while what the previous version had added to the page stays:
   its download panel and its page button no longer work (their scripts are gone), so a click on a
   format stayed on "Starting…" until the panel was closed. They are removed here; the button is
   added again below, and the panel opens again from it. */
document.querySelectorAll('.iaextractor-webx-iframe, .iaextractor-new-button').forEach(e => e.remove());

/* close panel on reload */
{
  // Fix 2026: remove the panel right here, without depending on a round trip through the background
  // (that round trip could fail after the page had been left idle for a long time)
  const removePanels = () => [...document.querySelectorAll('.iaextractor-webx-iframe')]
    .forEach(p => p.remove());
  const close = () => {
    removePanels();
    chrome.runtime.sendMessage({
      method: 'close-panel'
    }, () => chrome.runtime.lastError);
  };
  document.addEventListener('spfrequest', close);
  window.addEventListener('yt-navigate-start', close);

  // the panel's "X" asks to be closed with postMessage; only our own extension pages are obeyed
  const origin = new URL(chrome.runtime.getURL('/')).origin;
  window.addEventListener('message', e => {
    if (e.origin === origin && e.data && e.data.iaextractor === 'close-panel') {
      removePanels();
    }
    // the panel's arrow: the panel goes to the left half of the player or back to the right.
    // There is only one panel per page (data/inject/panel.js removes the old one), so its window
    // is not compared with e.source (in Firefox's content scripts the two can be different
    // wrappers of the same window). Set on the element itself, so it does not depend on
    // styles.css having been reloaded. The background does the same (common.js, "panel-side").
    if (e.origin === origin && e.data && e.data.iaextractor === 'panel-side') {
      for (const p of document.querySelectorAll('.iaextractor-webx-iframe')) {
        p.style.left = e.data.left === true ? '0' : '';
      }
    }
  });
}

/* Fix 2026: is the video of this page a live stream still on air? Asked by the popup and before
   opening the download panel. The page's player knows (getVideoData().isLive, true only while the
   stream is on air, false for an ended stream). Only trusted when the player shows this page's video
   (YouTube changes pages without reloading); otherwise, or if the player cannot tell, "unknown" and
   nothing is blocked. */
{
  const pageVideoId = () => {
    try {
      const u = new URL(location.href);
      return u.searchParams.get('v') || (/^\/(?:shorts|live)\/([\w-]{11})/.exec(u.pathname) || [])[1] || '';
    }
    catch (e) {
      return '';
    }
  };
  const liveStatus = () => {
    const videoId = pageVideoId();
    const players = [document.getElementById('movie_player'), ...document.querySelectorAll('.html5-video-player')]
      .filter((p, i, list) => p && list.indexOf(p) === i);
    for (const p of players) {
      try {
        // Firefox: the player's methods belong to the page, reached through wrappedJSObject
        const data = (p.wrappedJSObject || p).getVideoData();
        if (data && videoId && data.video_id === videoId) {
          return {videoId, known: true, live: data.isLive === true};
        }
      }
      catch (e) {}
    }
    return {videoId, known: false, live: false};
  };
  chrome.runtime.onMessage.addListener((request, sender, response) => {
    if (request.method === 'live-status') {
      response(liveStatus());
    }
  });

  /* the download panel's "from the player" button: the time the player is at, in seconds, only
     for this page's video and not during an ad; null otherwise. Asked and answered with
     postMessage, and only our own extension pages get an answer. */
  const currentTime = () => {
    const videoId = pageVideoId();
    const players = [document.getElementById('movie_player'), ...document.querySelectorAll('.html5-video-player')]
      .filter((p, i, list) => p && list.indexOf(p) === i);
    for (const p of players) {
      try {
        const api = p.wrappedJSObject || p;
        const data = api.getVideoData();
        if (data && videoId && data.video_id === videoId) {
          const t = Number(api.getCurrentTime());
          return Number.isFinite(t) && t >= 0 ? t : null;
        }
      }
      catch (e) {}
    }
    // the player cannot tell: its <video>, unless it is showing an ad
    const v = document.querySelector('.html5-video-player:not(.ad-showing) video.html5-main-video');
    return v && Number.isFinite(v.currentTime) ? v.currentTime : null;
  };
  const origin = new URL(chrome.runtime.getURL('/')).origin;
  window.addEventListener('message', e => {
    if (e.origin === origin && e.source && e.data && e.data.iaextractor === 'current-time') {
      e.source.postMessage({
        iaextractor: 'current-time',
        time: currentTime()
      }, origin);
    }
  });
}

/* appeding button */
function prepare(button, ...cnames) {
  button.title = 'Detect all possible download links';
  button.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    chrome.runtime.sendMessage({
      method: 'display-panel'
    });
  });
  button.classList.add(...cnames);
  button.classList.remove('yt-uix-clickcard-target', 'pause-resume-autoplay');
}

// desktop UI (2022+ layout: ytd-watch-metadata; older layout kept as fallback)
{
  const SELECTORS = [
    'ytd-watch-metadata #actions #top-level-buttons-computed',
    'ytd-watch-metadata #top-level-buttons-computed',
    'ytd-watch-metadata #actions-inner #menu',
    'ytd-video-primary-info-renderer #top-level-buttons-computed',
    'ytd-video-primary-info-renderer #top-level-buttons'
  ];
  const insert = () => {
    if (location.pathname !== '/watch') {
      return true;
    }
    for (const selector of SELECTORS) {
      const parent = document.querySelector(selector);
      // YouTube keeps hidden copies of some containers around; only use a visible one
      if (parent && parent.getClientRects().length) {
        if (parent.querySelector('.iaextractor-new-button') === null) {
          try {
            const button = document.createElement('div');
            button.setAttribute('role', 'button');
            prepare(button, 'iaextractor-new-button');
            parent.appendChild(button);
          }
          catch (e) {
            console.error('error while inserting the button', e);
          }
        }
        return true;
      }
    }
    return false;
  };
  // YouTube re-renders the action bar while navigating, so keep checking for a short while
  let timer;
  const observe = () => {
    clearInterval(timer);
    let n = 0;
    timer = setInterval(() => {
      n += 1;
      if ((insert() && n > 10) || n > 40) {
        clearInterval(timer);
      }
    }, 500);
  };
  window.addEventListener('yt-navigate-finish', observe);
  window.addEventListener('yt-page-data-updated', observe);
  document.addEventListener('DOMContentLoaded', observe);
  // run again in a page already loaded (after an update): put the button back now
  if (document.readyState !== 'loading') {
    observe();
  }
}
// mobile
{
  const observe = () => {
    const top = document.querySelector('.slim-video-action-bar-actions') ||
      document.querySelector('.slim-video-metadata-actions');
    if (top && top.querySelector('.iaextractor-new-button') === null) {
      const button = document.createElement('div');
      button.setAttribute('role', 'button');
      prepare(button, 'iaextractor-new-button', 'iaextractor-mobile');
      top.appendChild(button);
    }
  };
  window.addEventListener('state-navigateend', () => setTimeout(observe, 500));
  if (document.readyState !== 'loading') {
    setTimeout(observe, 500);
  }
}
