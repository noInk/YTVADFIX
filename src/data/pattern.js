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
 * they are.
 * Fix 2026.12.22.1: `fit` keeps the name within 200 bytes (UTF-8): Linux allows 255 bytes per file
 * name, macOS and Windows 255 characters, and a CJK title of 100 characters is already 300 bytes.
 * The title and the author are shortened first (to a common size, with no "…"), so that the short tokens ([video_id],
 * [part], the dates…) stay whole; only text typed in the pattern itself can be cut at the end.
 * What the extension adds after it always stays whole: " - DASH_V", " - DASH_A", " - PART", the
 * extension, ".chunk001" and FFmpeg's "-1.mkv" (at most 223 bytes in all). */
'use strict';

{
  const SEP = '[\\s\\-_,]*';
  const fill = (pattern, values) => {
    let s = String(pattern || '').trim() || '[file_name]';
    s = s.replace(/\.?\[extension\]/g, '');
    const text = {};
    for (const [k, v] of Object.entries(values)) {
      // [ and ] stay (Fix 2026.12.23.1): the values are put in one pass and never read again as tokens
      text[k] = v === undefined || v === null ? '' : String(v).trim();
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
  // bytes in UTF-8, and a cut that never splits a character (e.g. an emoji)
  const bytes = s => {
    let n = 0;
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
    }
    return n;
  };
  const cut = (s, max) => {
    let n = 0;
    let out = '';
    for (const ch of String(s)) {
      n += bytes(ch);
      if (n > max) {
        break;
      }
      out += ch;
    }
    return out;
  };
  const TRAIL = /[\s\-_,.]+$/;
  const MAX = 200;
  // chars: also at most this many characters (UTF-16, as Windows counts them), for a path that
  // must stay within Windows' 259 characters (Fix 2026.12.22.1). Each character is at least one
  // byte, so a smaller byte limit also gives fewer characters.
  const fit = (pattern, values, max = MAX, chars = Infinity) => {
    let name = fitBytes(pattern, values, max);
    for (let i = 0; i < 6 && name.length > chars; i += 1) {
      name = fitBytes(pattern, values, Math.max(bytes(name) - (name.length - chars), 0));
    }
    return name;
  };
  const fitBytes = (pattern, values, max) => {
    const v = {...values};
    let name = fill(pattern, v);
    // the title and the author down to a common size, the longer one first, so that neither is
    // emptied while the other stays long
    for (let i = 0; i < 6 && bytes(name) > max; i += 1) {
      const keys = ['file_name', 'author'].filter(k => v[k] && String(v[k]).trim());
      if (!keys.length) {
        break;
      }
      const texts = keys.map(k => String(v[k]).trim());
      const sizes = texts.map(bytes);
      // a token used more than once in the pattern saves as many bytes each time it is cut (Fix
      // 2026.12.22.1: "[file_name] - [file_name]…" used to empty the title)
      const times = keys.map(k => pattern.split('[' + k + ']').length - 1 || 1);
      const over = bytes(name) - max;
      const saved = size => sizes.reduce((n, b, j) => b > size ? n + (b - size) * times[j] : n, 0);
      let size = Math.max(...sizes);
      while (size > 0 && saved(size) < over) {
        size -= 1;
      }
      keys.forEach((k, j) => {
        if (sizes[j] > size) {
          // just cut, no "…" (Fix 2026.12.22.1)
          v[k] = cut(texts[j], size).replace(TRAIL, '');
        }
      });
      name = fill(pattern, v);
    }
    // still too long: text typed in the pattern (or a filled name sent as it is), cut at the end
    return bytes(name) > max ? cut(name, max).replace(TRAIL, '') : name;
  };
  // Fix 2026.12.22.1: each token once. The Insert… menu offers a token only while it is not in the
  // pattern, and Save keeps only its first place: a later one goes with the space or "-" before it,
  // as a token with no value does
  const TOKENS = ['file_name', 'author', 'published_date', 'duration', 'video_id', 'video_resolution',
    'audio_bitrate', 'format', 'part', 'download_date'];
  const repeated = pattern => TOKENS.filter(k => String(pattern || '').split('[' + k + ']').length > 2);
  const dedupe = pattern => {
    let s = String(pattern || '');
    for (const k of repeated(s)) {
      const end = s.indexOf('[' + k + ']') + k.length + 2;
      s = s.slice(0, end) + s.slice(end).replace(new RegExp(SEP + '\\[' + k + '\\]', 'g'), '');
    }
    return s.trim();
  };
  // Fix 2026.12.22.1: Windows allows 259 characters for a whole path. What a folder leaves for a
  // name, when `tail` more characters follow the name (download.js: " - DASH_V.webm.chunk1000" in
  // Firefox's folder, "-99.opus" for FFmpeg's output); below MIN_NAME the folder itself is too long
  const WIN_PATH = 259;
  const TAIL = 24;
  const OUT_TAIL = 8;
  const MIN_NAME = 20;
  // dir: a folder, or only its length in characters (Firefox's download folder: see common.js)
  const winRoom = (dir, tail) => WIN_PATH - (typeof dir === 'number' ? dir : String(dir).replace(/[\\/]+$/, '').length) - 1 - tail;
  // Fix 2026.12.23.1, Options › 3 "Characters from the title" › "Full-width look-alikes" (off by default): the
  // characters that cannot be in a file name get a full-width look-alike instead of "_", e.g.
  // "Song | Live: Part 2?" -> "Song ｜ Live： Part 2？". Each takes 3 bytes instead of 1, so names
  // are converted before they are measured (download.naming). "%" and control characters stay "_".
  const FULLWIDTH = {'\\': '⧹', '/': '⧸', ':': '：', '*': '＊', '?': '？', '"': '＂', '<': '＜', '>': '＞', '|': '｜'};
  const fullwidth = s => String(s).replace(/[\\/:*?"<>|]/g, c => FULLWIDTH[c]);
  // the values and the text of a pattern with full-width look-alikes (the tokens' [ ] stay)
  const fullwidthAll = (pattern, values) => [fullwidth(pattern),
    Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? fullwidth(v) : v]))];
  // Fix 2026.12.24.1, "Letters, digits and spaces only": letters (any language, with their accents),
  // digits and spaces; anything else (punctuation, brackets, symbols, emoji) becomes a space, and
  // runs of spaces one. Only for the title and the channel: the pattern's own text and the other
  // tokens (dates, resolution, codecs, the times of a part) stay as they are.
  // an apostrophe inside a word goes without a space ("Don't" -> "Dont", "l'amore" -> "lamore")
  const simple = s => String(s).normalize('NFC')
    .replace(/(?<=[\p{L}\p{N}])['’ʼ´`](?=[\p{L}\p{N}])/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  const SIMPLE_KEYS = ['file_name', 'author'];
  // Options › 3 "Characters from the title": "title" (as in the title; what cannot be in a file
  // name becomes "_"), "fullwidth" (full-width look-alikes) or "simple". Until 2026.12.23.1 a
  // checkbox, "fullwidth": true, which still counts when no choice was saved.
  const MODES = ['title', 'fullwidth', 'simple'];
  const nameMode = prefs => MODES.includes(prefs && prefs.nameChars) ? prefs.nameChars :
    prefs && prefs.fullwidth === true ? 'fullwidth' : 'title';
  // the pattern and the values as the chosen mode wants them, before the name is filled and measured
  const applyMode = (pattern, values, mode) => {
    if (mode === 'fullwidth') {
      return fullwidthAll(pattern, values);
    }
    if (mode === 'simple') {
      return [pattern, Object.fromEntries(Object.entries(values).map(([k, v]) =>
        [k, SIMPLE_KEYS.includes(k) && typeof v === 'string' ? simple(v) : v]))];
    }
    return [pattern, values];
  };
  self.filePattern = {fill, fit, bytes, cut, MAX, TOKENS, repeated, dedupe, WIN_PATH, TAIL, OUT_TAIL, MIN_NAME, winRoom,
    fullwidth, fullwidthAll, simple, MODES, nameMode, applyMode, codecs, date, today, time, duration, details};
}
