/* globals download, locale */
'use strict';

function notify(message) {
  chrome.runtime.sendMessage({
    method: 'message',
    message: message.message || message
  });
}

function url() {
  let os = /windows|mac|linux/i.exec(navigator.userAgent);
  if (os) {
    os = os[0].toLowerCase();
  }
  else {
    return Promise.reject(new Error('error_1'));
  }

  return new Promise((resolve, reject) => {
    const req = new window.XMLHttpRequest();
    req.open('GET', 'https://api.github.com/repos/inbasic/ffmpeg/releases/latest');
    req.responseType = 'json';
    req.onload = () => {
      try {
        let name = 'ffmpeg-';
        const platform = navigator.platform;
        if (platform === 'Win32') {
          name += 'win32-ia32.exe';
        }
        else if (platform === 'Win64') {
          name += 'win32-x64.exe';
        }
        else if (platform === 'MacIntel') {
          name += 'darwin-x64';
        }
        else if (platform.indexOf('64') !== -1) {
          name += 'linux-x64';
        }
        else {
          name += 'linux-ia32';
        }

        resolve({
          url: req.response.assets.filter(a => a.name === name)[0].browser_download_url,
          name,
          container: ''
        });
      }
      catch (e) {
        reject(new Error('error_2'));
      }
    };
    req.onerror = () => {
      reject(new Error('error_2'));
    };
    req.send();
  });
}

function move(source, target) {
  return window.nativeFS.copy(source, target, '0777').then(obj => {
    if (window.nativeFS.failed(obj)) {
      throw new Error(obj.missing ? 'error_13' : obj.error);
    }
    return target;
  });
}

function ffmpeg() {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendNativeMessage('com.add0n.node', {
      cmd: 'spec'
    }, response => {
      const button = document.querySelector('[data-cmd=install-native]');
      if (response) {
        button.value = locale.get('opt_014');
        url().then(format => {
          return download.get({
            format: Object.assign(format, {
              container: ''
            }),
            filename: format.name
          }, {}).then(([d]) => {
            const name = navigator.platform.startsWith('Win') ? 'ffmpeg.exe' : 'ffmpeg';
            return move(d.filename, (response.env.APPDATA || response.env.HOME) + response.separator + name);
          });
        }).then(resolve).catch(e => reject(e));
      }
      else {
        button.value = locale.get('opt_015');
        reject(new Error('error_3'));
      }
    });
  });
}

document.addEventListener('click', e => {
  const cmd = e.target.dataset.cmd;
  if (cmd === 'install-native') {
    chrome.tabs.create({
      url: '/data/helper/index.html'
    });
  }
  else if (cmd === 'download-ffmpeg') {
    const button = document.querySelector('[data-cmd=download-ffmpeg]');
    button.value = locale.get('opt_018');
    button.disabled = true;
    ffmpeg().then(
      target => {
        chrome.storage.local.set({
          ffmpeg: target,
          doMerge: true
        }, () => {
          notify('message_1');
          button.disabled = false;
          document.getElementById('ffmpeg').value = target;
          check(target);
        });
      },
      e => {
        notify(e);
        button.value = locale.get('opt_016');
        button.disabled = false;
      }
    );
  }
});

// init
document.getElementById('extension-id').textContent = chrome.runtime.id;
document.getElementById('build-version').textContent = chrome.runtime.getManifest().version;

// Fix 2026: same for the native client: "Installed" plus its version, a warning for clients older
// than 1.x (no sandboxed scripts: no "Large files", no early "Save as" dialog),
// or why it does not answer. Checked when the page opens, on Save and when you come back to this tab
// (e.g. after following the setup page in another tab).
let checkingNative = 0;
async function checkNative() {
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
  };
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

// Fix 2026: check the FFmpeg path when the page opens and every time the options are saved:
// the "Install" button above the path turns into "Installed" only if the file is there and
// runs as FFmpeg ("ffmpeg -version" through the native client); the line next to it says why not.
let checking = 0;
async function check(path) {
  const button = document.querySelector('[data-cmd=download-ffmpeg]');
  const status = document.getElementById('ffmpeg-status');
  const id = checking += 1;
  const show = (state, text, installed) => {
    if (id !== checking) {
      return;
    }
    status.dataset.state = state;
    status.textContent = text;
    status.title = text;
    button.value = locale.get(installed ? 'opt_014' : 'opt_017');
  };
  path = (path || '').trim();
  if (!path) {
    return show('', '', false);
  }
  show('busy', locale.get('opt_ff_checking'), false);
  // 1. is the native client there?
  const spec = await window.nativeFS.spec();
  if (spec.missing) {
    return show('warn', locale.get('opt_ff_nonative'), false);
  }
  // 2. is there a file at that path? (native-client 1.x; older clients go straight to step 3)
  const st = await window.nativeFS.stat(path);
  if (!window.nativeFS.failed(st)) {
    if (!st.exists) {
      return show('error', locale.get('opt_ff_missing'), false);
    }
    if (st.dir) {
      return show('error', locale.get('opt_ff_folder'), false);
    }
  }
  // 3. does it run as FFmpeg?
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
    const v = date ? date[0] : /^\d/.test(version[1]) ? version[1].split('-')[0] : version[1].slice(0, 24);
    // the version goes in through i18n substitutions: Firefox already replaces "$1" itself
    // (with "null" when no value is given), so it cannot be replaced afterwards
    return show('ok', chrome.i18n.getMessage('opt_ff_ok', [v]) || 'FFmpeg ' + v + ' found', true);
  }
  if (r.code === 0 && !r.error) {
    // the native client ran it but did not return its output: no version to show
    return show('ok', locale.get('opt_ff_ok_plain'), true);
  }
  show('error', locale.get('opt_ff_norun'), false);
}
document.addEventListener('options-saved', e => {
  checkNative();
  check(e.detail.ffmpeg);
});
const checkAll = () => {
  checkNative();
  chrome.storage.local.get({
    ffmpeg: ''
  }, prefs => check(prefs.ffmpeg));
};
checkAll();
// back to this tab (at most every 5 seconds): the native client or FFmpeg may have been installed meanwhile
let lastCheck = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastCheck > 5000) {
    lastCheck = Date.now();
    checkAll();
  }
});
