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

// Fix 2026: same for the native client: "Installed" plus its version, a warning for clients older
// than 1.x (no sandboxed scripts: no "Large files", no early "Save as" dialog),
// or why it does not answer. Checked when the page opens, on Save and when you come back to this tab
// (e.g. after following the setup page in another tab).
// Fix 2026: the results of these checks are kept in the add-on's storage ("setupCheck"). A result
// that passed is shown at once, and the native client is asked again only when something may have
// changed: another FFmpeg path, "Find FFmpeg", "Check again", "Reset" in 5 · Misc, or a merge/conversion that failed
// (the background page then forgets the results). A result that did not pass is checked again whenever it
// is shown (page opened, Save, back to this tab during the setup), since it may have been fixed.
// The checks are local messages to the native client, never network requests.
const CACHE = 'setupCheck';
const cached = () => new Promise(resolve => chrome.storage.local.get({[CACHE]: {}}, prefs => resolve(prefs[CACHE] || {})));
const remember = async (key, value) => {
  const c = await cached();
  c[key] = value;
  chrome.storage.local.set({[CACHE]: c});
};

let checkingNative = 0;
async function checkNative(force = false) {
  const button = document.querySelector('[data-cmd=install-native]');
  const status = document.getElementById('native-status');
  const id = checkingNative += 1;
  const show = (state, text, installed) => {
    if (id !== checkingNative) {
      return;
    }
    status.dataset.state = state;
    status.textContent = text;
    status.title = text;
    button.value = locale.get(installed ? 'opt_014' : 'opt_017');
    if (state !== 'busy') {
      remember('native', {state, text, installed});
    }
  };
  const last = (await cached()).native;
  // a result that passed is shown as it is; one that did not is checked again (it may be fixed now)
  if (!force && last && last.state === 'ok') {
    return show(last.state, last.text, last.installed);
  }
  show('busy', locale.get('opt_ff_checking'), button.value === locale.get('opt_014'));
  const r = await new Promise(resolve => chrome.runtime.sendNativeMessage('com.add0n.node', {
    cmd: 'version'
  }, response => {
    const lastError = chrome.runtime.lastError;
    resolve(response || {missing: true, error: lastError ? lastError.message : ''});
  }));
  if (r.missing) {
    return show('warn', locale.get('opt_nc_missing'), false);
  }
  const version = r.version ? String(r.version) : '';
  if (await window.nativeFS.ping()) {
    return show('ok', version ? chrome.i18n.getMessage('opt_nc_ok', [version]) || 'Native client ' + version + ' found' :
      locale.get('opt_nc_ok_plain'), true);
  }
  show('warn', chrome.i18n.getMessage('opt_nc_old', [version || '?']) || 'Native client ' + version + ': 1.x needed', true);
}

// runs "<path> -version" through the native client: {ok, version} (version '' if no output came back)
async function probe(path) {
  const r = await new Promise(resolve => {
    const timer = setTimeout(() => resolve({timeout: true}), 15000);
    chrome.runtime.sendNativeMessage('com.add0n.node', {
      cmd: 'exec',
      kill: true,
      command: path,
      arguments: ['-version']
    }, response => {
      const lastError = chrome.runtime.lastError;
      clearTimeout(timer);
      resolve(response || {error: lastError ? lastError.message : 'no response'});
    });
  });
  const output = String(r.stdout || '') + '\n' + String(r.stderr || '');
  const version = /ffmpeg version (\S+)/i.exec(output);
  if (version) {
    // "7.1.1-full_build-www.gyan.dev" -> "7.1.1"; "2026-11-30-git-…" (git builds) -> "2026-11-30";
    // other git builds ("N-1234-g…") are shown as they are
    const date = /^\d{4}-\d{2}-\d{2}/.exec(version[1]);
    return {ok: true, version: date ? date[0] : /^\d/.test(version[1]) ? version[1].split('-')[0] : version[1].slice(0, 24)};
  }
  // the native client ran it but did not return its output: no version to show
  return {ok: r.code === 0 && !r.error, version: ''};
}

// Fix 2026: check the FFmpeg path when the page opens and every time the options are saved:
// the line next to the buttons says whether the file is there and runs as FFmpeg, or why not.
// When it does, "How to install FFmpeg" reads "Installed" (it still opens ffmpeg.org, e.g. to update)
// and "Find FFmpeg" is hidden; otherwise both are there.
const buttons = installed => {
  const howto = document.querySelector('[data-cmd=ffmpeg-howto]');
  howto.value = locale.get(installed ? 'opt_014' : 'opt_ff_howto');
  howto.title = installed ? locale.get('opt_ff_update') : '';
  document.querySelector('[data-cmd=find-ffmpeg]').hidden = installed;
};
let checking = 0;
async function check(path, force = false) {
  const status = document.getElementById('ffmpeg-status');
  const id = checking += 1;
  const show = (state, text) => {
    if (id !== checking) {
      return;
    }
    status.dataset.state = state;
    status.textContent = text;
    status.title = text;
    if (state !== 'busy') { // no flicker while checking again (e.g. on Save)
      buttons(state === 'ok');
      remember('ffmpeg', {path, state, text});
    }
  };
  path = (path || '').trim();
  if (!path) {
    return show('', '');
  }
  const last = (await cached()).ffmpeg;
  if (!force && last && last.path === path && last.state === 'ok') {
    return show(last.state, last.text);
  }
  show('busy', locale.get('opt_ff_checking'));
  // 1. is the native client there?
  const spec = await window.nativeFS.spec();
  if (spec.missing) {
    return show('warn', locale.get('opt_ff_nonative'));
  }
  // 2. is there a file at that path? (native-client 1.x; older clients go straight to step 3)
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
    return show('ok', chrome.i18n.getMessage('opt_ff_ok', [r.version]) || 'FFmpeg ' + r.version + ' found');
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
      // on the PATH of the native client
      const r = await new Promise(resolve => chrome.runtime.sendNativeMessage('com.add0n.node', {
        cmd: 'exec',
        kill: true,
        command: os === 'win' ? 'where' : 'which',
        arguments: ['ffmpeg']
      }, response => {
        chrome.runtime.lastError;
        resolve(response || {});
      }));
      for (const path of String(r.stdout || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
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
document.addEventListener('options-saved', e => check(e.detail.ffmpeg));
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
// "Check again" (under the FFmpeg row): asks the native client again, whatever was remembered
document.getElementById('recheck').addEventListener('click', e => {
  e.preventDefault();
  checkAll(true);
});
// 5 · Misc, "Reset": every setting back to its default (FFmpeg path and changed FFmpeg commands
// included) and the remembered check results forgotten, so the native client and FFmpeg are
// checked again; after a confirmation, then the page reloads
document.getElementById('reset-all').addEventListener('click', () => {
  if (window.confirm(locale.get('opt_517_confirm'))) {
    chrome.storage.local.clear(() => location.reload());
  }
});
// back to this tab (at most every 5 seconds) while a check had not passed: the native client or
// FFmpeg may have been installed meanwhile (e.g. following the setup page in another tab)
let lastCheck = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 5000) {
    return;
  }
  lastCheck = Date.now();
  const c = await cached();
  if (!c.native || c.native.state !== 'ok') {
    checkNative(true);
  }
  if (c.ffmpeg && c.ffmpeg.path && c.ffmpeg.state !== 'ok') {
    check(c.ffmpeg.path, true);
  }
});
