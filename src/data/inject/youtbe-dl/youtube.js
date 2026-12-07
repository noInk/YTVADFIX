/*
 * YouTube stream extractor
 *
 * The bundled ytdl-core 4.8.3 (2021) stopped working: the web player's formats now need
 * signature + "n" deciphering through heavily obfuscated player JS, plus PO tokens.
 *
 * This replacement asks the InnerTube "player" endpoint directly, pretending to be
 * clients that still return plain, already-signed URLs (no JS player, no PO token).
 * Client definitions mirror yt-dlp (yt_dlp/extractor/youtube/_base.py, December 2026):
 *   - visionos      -> default JS-less client in yt-dlp (all codecs, up to 4K)
 *   - ios_producer  -> fallback (H.264 / AAC only), e.g. for "made for kids" videos
 *
 * If YouTube breaks it again, the first thing to check is the clientVersion /
 * userAgent values below against the current yt-dlp source.
 *
 * examples:
 *  https://www.youtube.com/watch?v=jNQXAC9IVRw -> short, muxed + adaptive
 *  https://www.youtube.com/watch?v=dQw4w9WgXcQ -> adaptive up to 1080p
 */
'use strict';

{
  const API = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';

  const CLIENTS = {
    visionos: {
      id: 101,
      client: {
        clientName: 'VISIONOS',
        clientVersion: '1.02',
        deviceMake: 'Apple',
        deviceModel: 'RealityDevice17,1',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 ' +
          '(KHTML, like Gecko) Version/26.0 Safari/605.1.15',
        osName: 'visionOS',
        osVersion: '26.5.23O471'
      }
    },
    ios_producer: {
      id: 92,
      client: {
        clientName: 'IOS_PRODUCER',
        clientVersion: '0.147.945',
        deviceMake: 'Apple',
        deviceModel: 'iPhone16,2',
        userAgent: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
        osName: 'iPhone',
        osVersion: '18.3.2.22D82'
      }
    }
  };
  const ORDER = ['visionos', 'ios_producer'];

  // audio bitrate (kbps) of muxed formats; YouTube does not report it for them
  const MUXED_AUDIO = {
    17: 24, 18: 96, 22: 192, 36: 32, 43: 128, 59: 128, 78: 128
  };

  const getVideoID = href => {
    if (/^[\w-]{11}$/.test(href)) {
      return href;
    }
    const u = new URL(href);
    let id = u.searchParams.get('v');
    if (!id) {
      const m = /^\/(?:shorts|embed|v|live)\/([\w-]{11})/.exec(u.pathname) ||
        (u.hostname === 'youtu.be' ? /^\/([\w-]{11})/.exec(u.pathname) : null);
      id = m ? m[1] : null;
    }
    if (!id || /^[\w-]{11}$/.test(id) === false) {
      throw Error('Cannot find a YouTube video ID in this page');
    }
    return id;
  };

  // The watch page gives us a visitor ID (helps avoid the "confirm you're not a bot" wall)
  // and some metadata the app clients do not always return.
  const getPage = async id => {
    try {
      const r = await fetch('https://www.youtube.com/watch?v=' + id + '&hl=en', {
        credentials: 'include',
        cache: 'no-store'
      });
      const body = await r.text();
      const pick = re => {
        const m = re.exec(body);
        return m ? m[1] : '';
      };
      return {
        visitorData: pick(/"VISITOR_DATA":"([^"]+)"/) || pick(/"visitorData":"([^"]+)"/),
        publishDate: pick(/"publishDate":"([^"]+)"/) || pick(/"uploadDate":"([^"]+)"/)
      };
    }
    catch (e) {
      console.warn('Cannot fetch watch page', e);
      return {};
    }
  };

  const player = async (id, name, visitorData) => {
    const {client} = CLIENTS[name];
    const headers = {
      'Content-Type': 'application/json',
      'X-YouTube-Client-Name': String(CLIENTS[name].id),
      'X-YouTube-Client-Version': client.clientVersion,
      'User-Agent': client.userAgent,
      // read by common.js (webRequest) to fix Origin / User-Agent and strip cookies
      'X-Iaextractor-Ua': client.userAgent
    };
    if (visitorData) {
      headers['X-Goog-Visitor-Id'] = visitorData;
    }
    const r = await fetch(API, {
      method: 'POST',
      credentials: 'omit', // these clients do not support cookies
      cache: 'no-store',
      headers,
      body: JSON.stringify({
        context: {
          client: Object.assign({}, client, {
            hl: 'en',
            timeZone: 'UTC',
            utcOffsetMinutes: 0
          })
        },
        videoId: id,
        playbackContext: {
          contentPlaybackContext: {
            html5Preference: 'HTML5_PREF_WANTS'
          }
        },
        contentCheckOk: true,
        racyCheckOk: true
      })
    });
    if (!r.ok) {
      throw Error(`YouTube API error ${r.status} (${name})`);
    }
    return r.json();
  };

  // seconds to wait before the URLs are usable (pre-roll ads); same logic as yt-dlp
  const waitSeconds = pr => {
    let wait = 0;
    const renderers = [];
    for (const p of pr.adPlacements || []) {
      try {
        const r = p.adPlacementRenderer;
        if (r.config.adPlacementConfig.kind === 'AD_PLACEMENT_KIND_START') {
          renderers.push(r.renderer.instreamVideoAdRenderer);
        }
      }
      catch (e) {}
    }
    for (const s of pr.adSlots || []) {
      try {
        const r = s.adSlotRenderer;
        if (r.adSlotMetadata.triggerEvent !== 'SLOT_TRIGGER_EVENT_BEFORE_CONTENT') {
          continue;
        }
        const content = r.fulfillmentContent.fulfilledLayout.playerBytesAdLayoutRenderer.renderingContent;
        renderers.push(content.instreamVideoAdRenderer);
        for (const l of content.playerBytesSequentialLayoutRenderer?.sequentialLayouts || []) {
          renderers.push(l.playerBytesAdLayoutRenderer?.renderingContent?.instreamVideoAdRenderer);
        }
      }
      catch (e) {}
    }
    for (const r of renderers.filter(Boolean)) {
      let duration = null;
      try {
        duration = parseInt(new URLSearchParams(r.playerVars).get('length_seconds'));
      }
      catch (e) {}
      if (r.skipOffsetMilliseconds !== undefined) {
        duration = r.skipOffsetMilliseconds / 1000;
      }
      if (duration && !isNaN(duration)) {
        wait += duration;
      }
    }
    return Math.ceil(wait);
  };

  const status = pr => (pr.playabilityStatus || {}).status;
  const reason = pr => {
    const p = pr.playabilityStatus || {};
    return p.reason || (p.messages && p.messages[0]) || p.status || 'Unknown error';
  };

  const normalize = (f, availableAt, client) => {
    const mimeType = f.mimeType || '';
    const container = mimeType.split(';')[0].split('/')[1] || '';
    const codecs = (/codecs="([^"]+)"/.exec(mimeType) || [])[1] || '';
    const isVideo = mimeType.startsWith('video/');
    const isMuxed = isVideo && codecs.indexOf(',') !== -1;

    let audioBitrate = null;
    if (isMuxed) {
      audioBitrate = MUXED_AUDIO[f.itag] || 96;
    }
    else if (!isVideo) {
      const kbps = (f.averageBitrate || f.bitrate || 0) / 1000;
      const rates = [32, 48, 64, 96, 128, 160, 192, 256, 320];
      const ds = rates.map(v => Math.abs(v - kbps));
      audioBitrate = rates[ds.indexOf(Math.min(...ds))];
    }

    return Object.assign({}, f, {
      container,
      codecs,
      audioBitrate,
      hasVideo: isVideo,
      hasAudio: !isVideo || isMuxed,
      qualityLabel: f.qualityLabel || (isVideo && f.height ? f.height + 'p' : null),
      isLive: false,
      isHLS: false,
      isDashMPD: false,
      availableAt,
      client
    });
  };

  window.getFullInfo = async href => {
    const id = getVideoID(href);
    const page = await getPage(id);

    let pr;
    let client;
    const errors = [];
    for (const name of ORDER) {
      try {
        const r = await player(id, name, page.visitorData);
        if (r.videoDetails && r.videoDetails.videoId && r.videoDetails.videoId !== id) {
          errors.push(`${name}: wrong video returned`);
          continue;
        }
        const formats = [
          ...(r.streamingData?.formats || []),
          ...(r.streamingData?.adaptiveFormats || [])
        ].filter(f => f.url);
        if (status(r) === 'OK' && formats.length) {
          pr = r;
          client = name;
          break;
        }
        errors.push(`${name}: ${reason(r)}`);
        // do not hammer the API when the video is plainly unavailable
        if (['LOGIN_REQUIRED', 'ERROR'].includes(status(r)) && /private|removed|terminated|does not exist/i.test(reason(r))) {
          break;
        }
      }
      catch (e) {
        errors.push(e.message);
      }
    }
    // Fix 2026: for "Copy diagnostics" (kept in the background page's memory only)
    const diag = text => {
      try {
        if (window.download && window.download.log) {
          window.download.log(text);
        }
        else {
          chrome.runtime.sendMessage({method: 'diag-log', text}, () => chrome.runtime.lastError);
        }
      }
      catch (e) {}
    };
    if (!pr) {
      diag('extract failed: ' + errors.join(' | '));
      console.warn('YouTube extraction failed', errors);
      throw Error(errors[0] ? errors[0].replace(/^\w+: /, '') : 'Unable to extract download links');
    }

    diag('extract ok via ' + client + (errors.length ? ' (after: ' + errors.join(' | ') + ')' : ''));
    const details = pr.videoDetails || {};
    if (details.isLive || details.isLiveContent && !details.lengthSeconds) {
      // a stream still on air has no complete file yet; once it has ended it is an ordinary video
      const e = Error('This live stream is still on air: it can be downloaded once it has ended');
      e.live = true; // checked by the popup and the background (Fix 2026)
      throw e;
    }

    const availableAt = Date.now() + waitSeconds(pr) * 1000;

    let formats = [
      ...(pr.streamingData.formats || []),
      ...(pr.streamingData.adaptiveFormats || [])
    ].filter(f => f.url)
      // drop DRC (dynamic range compressed) duplicates
      .filter(f => !f.isDrc)
      // multi-language audio: keep the original (or the default) track only
      .filter((f, i, list) => {
        if (!f.audioTrack) {
          return true;
        }
        const same = list.filter(o => o.itag === f.itag && o.audioTrack);
        const keep = same.find(o => /original/i.test(o.audioTrack.displayName || '')) ||
          same.find(o => o.audioTrack.audioIsDefault) || same[0];
        return keep === f;
      })
      .map(f => normalize(f, availableAt, client))
      .filter(f => f.mimeType.startsWith('video/') || f.mimeType.startsWith('audio/'));

    // same ordering as before: video (muxed first, then by quality) then audio (by bitrate)
    formats = formats.sort((a, b) => {
      const av = a.mimeType.startsWith('video/');
      const bv = b.mimeType.startsWith('video/');
      if (av !== bv) {
        return av ? -1 : 1;
      }
      if (av) {
        if (a.audioBitrate && !b.audioBitrate) {
          return -1;
        }
        if (!a.audioBitrate && b.audioBitrate) {
          return 1;
        }
        if (a.qualityLabel && b.qualityLabel && a.qualityLabel !== b.qualityLabel) {
          return parseInt(b.qualityLabel) - parseInt(a.qualityLabel);
        }
        return b.bitrate - a.bitrate;
      }
      return b.audioBitrate - a.audioBitrate || b.bitrate - a.bitrate;
    });

    const micro = (pr.microformat || {}).playerMicroformatRenderer || {};
    return {
      client,
      formats,
      videoDetails: {
        title: details.title || micro.title?.simpleText || id,
        author: {
          name: details.author || micro.ownerChannelName || ''
        },
        videoId: id,
        lengthSeconds: details.lengthSeconds,
        publishDate: micro.publishDate || page.publishDate || 'NA'
      }
    };
  };
}
