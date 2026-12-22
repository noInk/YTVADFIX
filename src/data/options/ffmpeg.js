/* globals locale */
'use strict';

function notify(message) {
  chrome.runtime.sendMessage({
    method: 'message',
    message: message.message || message
  });
}

// Fix 2026: FFmpeg is no longer downloaded by the extension (the old installer fetched a 2020
// build from github.com/inbasic/ffmpeg). "How to install FFmpeg" opens FFmpeg's own download page
// (no #build-… anchor: that page shows its sections only after a click); the distributors'
// instructions apply. "Find FFmpeg" looks for it where the usual ways of installing it put it.

document.addEventListener('click', e => {
  const cmd = e.target.dataset.cmd;
  if (cmd === 'install-native') {
    chrome.tabs.create({
      url: '/data/helper/index.html'
    });
  }
  else if (cmd === 'ffmpeg-howto') {
    chrome.tabs.create({
      url: 'https://ffmpeg.org/download.html'
    });
  }
  else if (cmd === 'find-ffmpeg') {
    find();
  }
});

// init
document.getElementById('extension-id').textContent = chrome.runtime.id;
document.getElementById('build-version').textContent = chrome.runtime.getManifest().version;

// Fix 2026: same for the native host: "Installed" plus its version; with the old native client
// (com.add0n.node) a warning that asks to install the native host (and, for clients older than
// 1.x, says that "Large files" and the early "Save as" dialog need it); or why none answers. Checked when the page opens, on Save and when you come back to this tab
// (e.g. after following the setup page in another tab).
// Fix 2026: the results of these checks are kept in the add-on's storage ("setupCheck"). A result
// that passed is shown at once, and the native host is asked again only when something may have
// changed: another FFmpeg path, "Find FFmpeg", "Check again", "Reset" in 5 · Misc, or a merge/conversion that failed
// (the background page then forgets the results). A result that did not pass is checked again whenever it
// is shown (page opened, Save, back to this tab during the setup), since it may have been fixed.
// The checks are local messages to the native host, never network requests.
const CACHE = 'setupCheck';
const cached = () => new Promise(resolve => chrome.storage.local.get({[CACHE]: {}}, prefs => resolve(prefs[CACHE] || {})));
const remember = async (key, value) => {
  const c = await cached();
  c[key] = value;
  chrome.storage.local.set({[CACHE]: c});
};

// Fix 2026.12.21.2: the Node.js the Helper runs with, in the tooltip of the "Installed" button
// (none when unknown: old native client, Helper missing, check in progress)
function showNode({nodeText} = {}) {
  const button = document.querySelector('[data-cmd=install-native]');
  if (nodeText) {
    button.title = nodeText;
  }
  else {
    button.removeAttribute('title');
  }
}

let checkingNative = 0;
async function checkNative(force = false) {
  const button = document.querySelector('[data-cmd=install-native]');
  const status = document.getElementById('native-status');
  const id = checkingNative += 1;
  const show = (state, text, installed, extra = {}) => {
    if (id !== checkingNative) {
      return;
    }
    showNode(state === 'busy' ? {} : extra);
    status.dataset.state = state;
    status.textContent = text;
    status.title = text;
    button.value = locale.get(installed ? 'opt_014' : 'opt_017');
    if (state !== 'busy') {
      // with the extension's version: after an update the Helper is asked again (Fix 2026.12.21.2)
      remember('native', {state, text, installed, ext: chrome.runtime.getManifest().version, ...extra});
    }
  };
  const last = (await cached()).native;
  // a result that passed is shown as it is; one that did not is checked again (it may be fixed now).
  // Fix 2026.12.21.2: also checked again the first time the options are opened after an update of
  // the extension (when the page is opened, never in the background), to show the Helper's
  // current version and its Node.js, and to warn about a Node.js with a known flaw
  // A warning for something that still works (an old Node.js: "works") is kept the same way
  if (!force && last && (last.state === 'ok' || last.works) && last.ext === chrome.runtime.getManifest().version) {
    return show(last.state, last.text, last.installed, last);
  }
  show('busy', locale.get('opt_ff_checking'), button.value === locale.get('opt_014'));
  // Fix 2026: the extension's own native host (Video and Audio Extractor Helper) first, then the old native client
  const h = await window.nativeFS.host(true);
  // the "allowed_extensions" instructions matter only for the old client
  document.querySelector('.native-id').closest('tr').hidden = !h || !h.legacy;
  if (!h) {
    return show('warn', locale.get('opt_nc_missing'), false);
  }
  const version = h.version;
  if (!h.legacy) {
    // the Helper's version and its Node.js, or a warning for a Node.js with a known flaw (native.js)
    const d = window.nativeFS.describe(h);
    return show(d.state, d.text, d.installed, {version: d.version, node: d.node, nodeText: d.nodeText, works: Boolean(d.works)});
  }
  // the old client works (1.x: everything; older: no Large files, no early Save dialog), but the
  // button still says "Install" and the line says why, until the native host is installed
  if (await window.nativeFS.ping()) {
    return show('warn', chrome.i18n.getMessage('opt_nc_legacy', [version || '?']) || 'Old native client ' + version + ' found', false);
  }
  show('warn', chrome.i18n.getMessage('opt_nc_old', [version || '?']) || 'Old native client ' + version + ' found', false);
}

// runs "<path> -version" through the native host: {ok, version, year} (version '' if no output came
// back; year: the last year of "Copyright (c) 2000-2025", from FFmpeg's sources, so the year of that
// FFmpeg in every kind of build, numbered releases and "N-…" git builds included)
async function probe(path) {
  const r = await new Promise(resolve => {
    const timer = setTimeout(() => resolve({timeout: true}), 15000);
    window.nativeFS.ffmpeg(path, ['-version']).then(response => {
      clearTimeout(timer);
      resolve(response);
    });
  });
  const output = String(r.stdout || '') + '\n' + String(r.stderr || '');
  const version = /ffmpeg version (\S+)/i.exec(output);
  const copyright = /Copyright \(c\) \d{4}-(\d{4})/i.exec(output);
  const year = copyright ? +copyright[1] : 0;
  if (version) {
    // "7.1.1-full_build-www.gyan.dev" -> "7.1.1"; "2026-11-30-git-…" (git builds) -> "2026-11-30";
    // other git builds ("N-1234-g…") are shown as they are
    const date = /^\d{4}-\d{2}-\d{2}/.exec(version[1]);
    return {ok: true, year, version: date ? date[0] : /^\d/.test(version[1]) ? version[1].split('-')[0] : version[1].slice(0, 24)};
  }
  // the native host ran it but did not return its output: no version to show
  return {ok: r.code === 0 && !r.error, version: ''};
}

// Fix 2026.12.21.2: an old FFmpeg, e.g. 4.3.1 (2020, the build the original add-on pointed to): its
// copyright year more than two years ago (in 2026: 2023 or before), so that every FFmpeg, also a
// later one, is pointed out by itself once it gets old, with no list of versions to keep. Without
// that line, a build dated in its version ("2026-12-03") is judged by that date; others are not.
const ffmpegOld = ({version = '', year = 0}, now = new Date()) => {
  if (year) {
    return now.getFullYear() - year > 2;
  }
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(version);
  return Boolean(date) && now - Date.UTC(+date[1], date[2] - 1, +date[3]) > 2 * 365.25 * 24 * 3600 * 1000;
};

// Fix 2026: check the FFmpeg path when the page opens and every time the options are saved:
// the line next to the buttons says whether the file is there and runs as FFmpeg, or why not.
// When it does, "How to install FFmpeg" reads "Installed" (it still opens ffmpeg.org, e.g. to update)
// and "Find FFmpeg" is hidden; otherwise both are there.
// note: an extra line for the tooltip of "Installed" (Fix 2026.12.21.2: an FFmpeg whose age is unknown)
const buttons = (installed, note) => {
  const howto = document.querySelector('[data-cmd=ffmpeg-howto]');
  howto.value = locale.get(installed ? 'opt_014' : 'opt_ff_howto');
  howto.title = installed ? locale.get('opt_ff_update') + (note ? '\n' + note : '') : '';
  document.querySelector('[data-cmd=find-ffmpeg]').hidden = installed;
};
let checking = 0;
async function check(path, force = false) {
  const status = document.getElementById('ffmpeg-status');
  const id = checking += 1;
  // works: a warning for an FFmpeg that still works (an old one), kept like a result that passed
  const show = (state, text, note = '', works = false) => {
    if (id !== checking) {
      return;
    }
    status.dataset.state = state;
    status.textContent = text;
    status.title = text;
    if (state !== 'busy') { // no flicker while checking again (e.g. on Save)
      buttons(state === 'ok', note);
      // with the extension's version: after an update FFmpeg is checked again, once, when the
      // options are opened (Fix 2026.12.21.2: so that a result kept by 2026.12.21.1 gets the new
      // "old FFmpeg" warning)
      remember('ffmpeg', {path, state, text, note, works, ext: chrome.runtime.getManifest().version});
    }
  };
  path = (path || '').trim();
  if (!path) {
    return show('', '');
  }
  const last = (await cached()).ffmpeg;
  if (!force && last && last.path === path && (last.state === 'ok' || last.works) &&
    last.ext === chrome.runtime.getManifest().version) {
    return show(last.state, last.text, last.note, last.works);
  }
  show('busy', locale.get('opt_ff_checking'));
  // 1. is the native host there?
  const spec = await window.nativeFS.spec();
  if (spec.missing) {
    return show('warn', locale.get('opt_ff_nonative'));
  }
  // 2. is there a file at that path? (the native host, or the old native client 1.x; older clients go straight to step 3)
  const st = await window.nativeFS.stat(path);
  if (!window.nativeFS.failed(st)) {
    if (!st.exists) {
      return show('error', locale.get('opt_ff_missing'));
    }
    if (st.dir) {
      return show('error', locale.get('opt_ff_folder'));
    }
  }
  // 3. does it run as FFmpeg?
  const r = await probe(path);
  if (r.ok && r.version) {
    // the version goes in through i18n substitutions: Firefox already replaces "$1" itself
    // (with "null" when no value is given), so it cannot be replaced afterwards
    if (ffmpegOld(r)) {
      // still used: the warning, and "How to install FFmpeg" / "Find FFmpeg" shown again
      return show('warn', (r.year ? chrome.i18n.getMessage('opt_ff_old_year', [r.version, String(r.year)]) :
        chrome.i18n.getMessage('opt_ff_old', [r.version])) || 'FFmpeg ' + r.version + ' found, but it is old', '', true);
    }
    // no copyright year and no date in the version: its age cannot be told, said in the tooltip only
    const unknown = !r.year && !/^\d{4}-\d{2}-\d{2}$/.test(r.version) ? locale.get('opt_ff_age_unknown') : '';
    return show('ok', chrome.i18n.getMessage('opt_ff_ok', [r.version]) || 'FFmpeg ' + r.version + ' found', unknown);
  }
  if (r.ok) {
    return show('ok', locale.get('opt_ff_ok_plain'));
  }
  show('error', locale.get('opt_ff_norun'));
}

// Fix 2026: "Find FFmpeg": the places where the usual ways of installing it put the executable,
// then the system PATH ("where" on Windows, "which" elsewhere). The first one that runs as FFmpeg
// fills the path and is saved; nothing is downloaded or changed on the computer.
const candidates = (os, env, sep) => {
  const j = (...parts) => parts.join(sep);
  if (os === 'win') {
    return [
      env.LOCALAPPDATA && j(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'), // winget install Gyan.FFmpeg
      env.USERPROFILE && j(env.USERPROFILE, 'scoop', 'shims', 'ffmpeg.exe'), // scoop install ffmpeg
      j(env.ProgramData || 'C:\\ProgramData', 'chocolatey', 'bin', 'ffmpeg.exe'), // choco install ffmpeg
      'C:\\ffmpeg\\bin\\ffmpeg.exe',
      j(env.ProgramFiles || 'C:\\Program Files', 'ffmpeg', 'bin', 'ffmpeg.exe'),
      env.USERPROFILE && j(env.USERPROFILE, 'ffmpeg', 'bin', 'ffmpeg.exe')
    ].filter(Boolean);
  }
  if (os === 'mac') {
    return ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/local/bin/ffmpeg'];
  }
  return ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/snap/bin/ffmpeg', env.HOME && env.HOME + '/.local/bin/ffmpeg'].filter(Boolean);
};
async function find() {
  const button = document.querySelector('[data-cmd=find-ffmpeg]');
  const status = document.getElementById('ffmpeg-status');
  const say = (state, text) => {
    status.dataset.state = state;
    status.textContent = text;
    status.title = text;
  };
  checking += 1; // a check still running must not overwrite what is found here
  button.disabled = true;
  say('busy', locale.get('opt_ff_finding'));
  try {
    const spec = await window.nativeFS.spec();
    if (spec.missing) {
      return say('warn', locale.get('opt_ff_nonative'));
    }
    const {os} = await new Promise(resolve => chrome.runtime.getPlatformInfo(resolve));
    const env = spec.env || {};
    const tried = new Set();
    const works = async path => {
      if (!path || tried.has(path)) {
        return false;
      }
      tried.add(path);
      const st = await window.nativeFS.stat(path);
      if (!window.nativeFS.failed(st) && (!st.exists || st.dir)) {
        return false;
      }
      return (await probe(path)).ok;
    };
    let found = '';
    for (const path of candidates(os, env, spec.separator || (os === 'win' ? '\\' : '/'))) {
      if (await works(path)) {
        found = path;
        break;
      }
    }
    if (!found) {
      // on the PATH of the native host (the new one lists them without running anything)
      const r = await window.nativeFS.whichFFmpeg(os);
      for (const path of r.files || []) {
        if (await works(path)) {
          found = path;
          break;
        }
      }
    }
    if (!found) {
      return say('warn', locale.get('opt_ff_notfound'));
    }
    document.getElementById('ffmpeg').value = found;
    await new Promise(resolve => chrome.storage.local.set({ffmpeg: found, doMerge: true}, resolve));
    check(found, true);
  }
  finally {
    button.disabled = false;
  }
}
// Save: FFmpeg is checked again only if its path changed (check() compares it with the last one)
document.addEventListener('options-saved', e => {
  check(e.detail.ffmpeg);
  checkSaveIn(e.detail.savein);
});

// "Save merged and converted files in": looked at once, when the options are saved, and only that
// path (no listing of the folder): a missing folder used to show up only when merging, after the
// whole download (Fix 2026.12.21.1)
let saveInCheck = 0;
async function checkSaveIn(path) {
  const status = document.getElementById('savein-status');
  const mine = saveInCheck += 1;
  const show = (state, text) => {
    // a later Save has started its own check
    if (mine !== saveInCheck) {
      return;
    }
    status.dataset.state = state || '';
    status.textContent = text || '';
    status.title = text || '';
  };
  if (!path) {
    return show();
  }
  if (!/^([A-Za-z]:[\\/]|\\\\|\/)/.test(path)) {
    return show('error', locale.get('opt_savein_relative'));
  }
  const host = window.nativeFS ? await window.nativeFS.host() : null;
  if (!host) {
    return show('warn', locale.get('opt_savein_unchecked'));
  }
  const s = await window.nativeFS.stat(path);
  if (window.nativeFS.failed(s)) {
    return show('warn', locale.get('opt_savein_unchecked'));
  }
  show(...(s.exists && s.dir ? ['ok', locale.get('opt_savein_ok')] : s.exists ? ['error', locale.get('opt_savein_file')] :
    ['error', locale.get('opt_savein_missing')]));
}
const checkAll = (force = false) => {
  checkNative(force);
  chrome.storage.local.get({
    ffmpeg: ''
  }, prefs => check(prefs.ffmpeg, force));
};
// after the page has been translated (data/locale.js, on DOMContentLoaded), which sets the buttons' labels
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => checkAll());
}
else {
  checkAll();
}
// "Check again" (under the FFmpeg row): asks the native host again, whatever was remembered
document.getElementById('recheck').addEventListener('click', e => {
  e.preventDefault();
  checkAll(true);
});
// 5 · Misc, "Reset": every setting back to its default (FFmpeg path and changed FFmpeg commands
// included) and the remembered check results forgotten, so the native host and FFmpeg are
// checked again; after a confirmation, then the page reloads
document.getElementById('reset-all').addEventListener('click', () => {
  if (window.confirm(locale.get('opt_517_confirm'))) {
    chrome.storage.local.clear(() => location.reload());
  }
});
// the setup page (data/helper) writes its own check here when it finds the Helper: shown at once,
// without asking the Helper again (Fix 2026.12.21.2)
chrome.storage.onChanged.addListener(changes => {
  const c = changes.setupCheck && changes.setupCheck.newValue;
  const n = c && c.native;
  const status = document.getElementById('native-status');
  if (n && n.by === 'setup' && status && status.dataset.state !== 'busy') {
    status.dataset.state = n.state;
    status.textContent = n.text;
    status.title = n.text;
    document.querySelector('[data-cmd=install-native]').value = locale.get(n.installed ? 'opt_014' : 'opt_017');
    showNode(n);
  }
});

// back to this tab (at most every 5 seconds) while a check had not passed: the native host or
// FFmpeg may have been installed meanwhile (e.g. following the setup page in another tab)
let lastCheck = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 5000) {
    return;
  }
  lastCheck = Date.now();
  const c = await cached();
  // not for a warning about something that still works (an old FFmpeg or Node.js): Save, "Check
  // Connection" on the setup page or the next update of the extension check it again
  if (!c.native || (c.native.state !== 'ok' && !c.native.works)) {
    checkNative(true);
  }
  if (c.ffmpeg && c.ffmpeg.path && c.ffmpeg.state !== 'ok' && !c.ffmpeg.works) {
    check(c.ffmpeg.path, true);
  }
});
