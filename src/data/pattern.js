/* File-name pattern of Options › 3 · Saving Options (Fix 2026.12.21.1), used by the download panel,
 * the popup and the background (download.js):
 *  - every [token] is replaced, not only the first one;
 *  - a token with no value (e.g. [published_date] when YouTube does not give it, [audio_bitrate]
 *    for a video without audio) is removed together with the spaces, "-", "_" or "," before it,
 *    instead of leaving "undefined" or " - ";
 *  - [extension] is always removed: the extension is added at the end of the name;
 *  - an empty pattern means [file_name];
 *  - [format] is the codecs of the file (e.g. "VP9-Opus"), [duration] the length of the video,
 *    [part] the times of "Only a part" (added at the end of the name when the pattern has no
 *    [part], as before), [download_date] the day of the download;
 *  - "[" and "]" in the values (a title like "[4K] Live") become "_", as the final clean-up of the
 *    name would do anyway, so that a title can never be read as a token.
 * The panel and the popup send the pattern and the video's details; the background (download.js)
 * fills them in one go with the resolution of the video and the bitrate of the audio it saves, so
 * that removing a missing token never touches the title. Tokens that are not in `values` stay as
 * they are. */
'use strict';

{
  const SEP = '[\\s\\-_,]*';
  const fill = (pattern, values) => {
    let s = String(pattern || '').trim() || '[file_name]';
    s = s.replace(/\.?\[extension\]/g, '');
    const text = {};
    for (const [k, v] of Object.entries(values)) {
      text[k] = v === undefined || v === null ? '' : String(v).trim().replace(/[[\]]/g, '_');
    }
    // first the tokens with no value, with their separators, while the name holds no values yet
    for (const k of Object.keys(text).filter(k => !text[k])) {
      s = s.replace(new RegExp('^\\[' + k + '\\]' + SEP), '').replace(new RegExp(SEP + '\\[' + k + '\\]', 'g'), '');
    }
    // then the others, in one pass (a replaced value is never read again)
    return s.replace(/\[(\w+)\]/g, (m, k) => text[k] ? text[k] : m);
  };
  // [format]: the codecs of the saved file, e.g. "VP9-Opus", "H.264-AAC", "AAC" ("+" would become
  // "_" in the file name); a video and its audio are given both (same names as the panel's labels)
  const CODECS = [
    [/^avc1/, 'H.264'], [/^(av01|av1)/, 'AV1'], [/^(vp09|vp9)/, 'VP9'], [/^(hev1|hvc1)/, 'HEVC'],
    [/^mp4a/, 'AAC'], [/^opus/, 'Opus'], [/^vorbis/, 'Vorbis'], [/^ec-3/, 'E-AC-3'], [/^ac-3/, 'AC-3']
  ];
  const codecs = (...formats) => {
    const names = [];
    for (const f of formats) {
      const m = /codecs="([^"]+)"/.exec((f && f.mimeType) || '');
      for (const c of m ? m[1].split(',') : []) {
        const v = c.trim().toLowerCase();
        const n = CODECS.find(([re]) => re.test(v));
        const name = n ? n[1] : v.split('.')[0].toUpperCase();
        if (name && !names.includes(name)) {
          names.push(name);
        }
      }
    }
    return names.join('-');
  };
  // [published_date], [download_date]: "2024-05-01" only (YouTube often adds the time, whose ":"
  // became "_" in the name), nothing when YouTube does not give it (it used to write "NA")
  const date = v => (/^(\d{4}-\d{2}-\d{2})/.exec(String(v || '')) || [])[1] || '';
  const today = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
  // [duration] and [part]: "2h08m21s", "4m05s", like the times of "Only a part"
  const time = seconds => {
    const s = Math.floor(Number(seconds) || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor(s % 3600 / 60);
    const pad = n => String(n).padStart(2, '0');
    return (h ? h + 'h' + pad(m) : m) + 'm' + pad(s % 60) + 's';
  };
  const duration = seconds => Number(seconds) > 0 ? time(seconds) : '';
  // the details of the video, from the extractor's videoDetails (panel and popup)
  const details = vd => ({
    file_name: vd.title,
    author: vd.author && vd.author.name,
    video_id: vd.videoId,
    published_date: date(vd.publishDate),
    duration: duration(vd.lengthSeconds)
  });
  self.filePattern = {fill, codecs, date, today, time, duration, details};
}
