'use strict';

/* Fix 2026: "Copy diagnostics": a plain-text report to paste into a GitHub issue. It holds the
   version, Firefox and system, Helper and FFmpeg status (as the lines next to their buttons
   show them), the settings, and the last download errors, retries and link renewals kept in memory
   by the background page. No video titles or IDs; the user's folder name is hidden in paths. Nothing
   is sent anywhere: the text only goes to the clipboard, and is shown below the button. */
{
  // "C:\Users\Name\ffmpeg\bin\ffmpeg.exe" -> "C:\Users\…\ffmpeg\bin\ffmpeg.exe"; same for /home and /Users
  const hidePaths = s => String(s || '')
    .replace(/([A-Za-z]:\\Users\\)[^\\]+/g, '$1…')
    .replace(/(\/(?:home|Users)\/)[^/]+/g, '$1…');

  const report = async () => {
    const manifest = chrome.runtime.getManifest();
    const platform = await new Promise(resolve => chrome.runtime.getPlatformInfo(resolve));
    const prefs = await new Promise(resolve => chrome.storage.local.get(null, resolve));
    const bg = await new Promise(resolve => chrome.runtime.sendMessage({
      method: 'diagnostics'
    }, r => {
      chrome.runtime.lastError;
      resolve(r || {events: [], ended: []});
    }));
    const status = id => {
      const e = document.getElementById(id);
      return e ? (e.dataset.state || '-') + ': ' + (e.textContent || '(nothing)') : '-';
    };
    const keep = ['doMerge', 'opusmixing', 'mergeMkv', 'remove', 'saveAs', 'diskParts', 'diskPartSize', 'toAudio', 'toMP3',
      'toAAC', 'aacReencode', 'notifyDone', 'notification', 'statusInterval', 'theme', 'orangePanels', 'partDownload', 'nameChars'];
    const settings = keep.filter(k => k in prefs).map(k => k + '=' + JSON.stringify(prefs[k])).join(' ');
    const defaults = {
      toMP3: '-loglevel error -i %input -q:a 0 %output',
      toAudio: '-loglevel error -i %input -acodec copy -vn %output',
      muxing: '-loglevel error -i %audio -i %video -acodec copy -vcodec copy %output'
    };
    const commands = Object.entries(prefs.commands || {})
      .filter(([k, v]) => defaults[k] && v !== defaults[k])
      .map(([k, v]) => '  ' + k + ': ' + hidePaths(v));
    // Windows: how many characters a folder leaves for names within 259 (data/pattern.js, winRoom)
    const folderRoom = (dir, tail = self.filePattern.OUT_TAIL) => {
      if (platform.os !== 'win') {
        return '';
      }
      const room = self.filePattern.winRoom(dir, tail);
      return (typeof dir === 'number' ? '' : ' (' + String(dir).replace(/[\\/]+$/, '').length + ' characters)') +
        (room < self.filePattern.MIN_NAME ? ', too long for Windows' : ', leaves ' + room + ' for names on Windows');
    };
    const lines = [
      '### Diagnostics (' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC)',
      'Build: ' + manifest.name + ' ' + manifest.version + ' (' + chrome.runtime.id + ')',
      'Browser: ' + navigator.userAgent,
      'System: ' + platform.os + ' ' + platform.arch,
      'Video and Audio Extractor Helper: ' + status('native-status'),
      'Node.js of the Helper: ' + (document.querySelector('[data-cmd=install-native]').title || '-'),
      'FFmpeg: ' + status('ffmpeg-status') + ' | path ' + (prefs.ffmpeg ? hidePaths(prefs.ffmpeg) : '(not set)'),
      // the pattern as saved (tokens and the text typed around them), not a name built from it (Fix 2026.12.21.1)
      'File-name pattern: ' + (prefs.pattern ? JSON.stringify(prefs.pattern) : '"[file_name].[extension]" (default)'),
      'Save merged and converted files in: ' + (prefs.savein ? hidePaths(prefs.savein) + folderRoom(prefs.savein) : '(download folder)'),
      // Fix 2026.12.22.1: only its length is known (from the last download), never the folder
      'Firefox download folder: ' + (Number.isInteger(prefs.firefoxDirLength) && prefs.firefoxDirLength > 0 ?
        prefs.firefoxDirLength + ' characters' + folderRoom(prefs.firefoxDirLength, self.filePattern.TAIL) :
        'length not known yet (no download since this version)'),
      'Settings: ' + settings,
      'Changed FFmpeg commands: ' + (commands.length ? '\n' + commands.join('\n') : 'none'),
      'Last downloads (newest first):',
      ...(bg.ended.length ? bg.ended.map(e => '  ' + hidePaths(e)) : ['  none since Firefox started']),
      'Retries, link renewals, extraction (newest last):',
      ...(bg.events.length ? bg.events.map(e => '  ' + hidePaths(e)) : ['  none since Firefox started'])
    ];
    return lines.join('\n');
  };

  const button = document.getElementById('diagnostics');
  const out = document.getElementById('diag-status');
  button.addEventListener('click', async () => {
    const text = await report();
    const preview = document.getElementById('diag-preview');
    document.getElementById('diag-text').textContent = text;
    preview.hidden = false;
    const done = ok => {
      out.dataset.state = ok ? 'ok' : 'warn';
      out.textContent = locale.get(ok ? 'opt_diag_copied' : 'opt_diag_select');
    };
    const fallback = () => {
      preview.open = true;
      const range = document.createRange();
      range.selectNodeContents(document.getElementById('diag-text'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      let ok = false;
      try {
        ok = document.execCommand('copy');
      }
      catch (e) {}
      done(ok);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => done(true), fallback);
    }
    else {
      fallback();
    }
  });
}
