'use strict';

// Fix 2026: the extension's own native host, Video and Audio Extractor Helper (https://github.com/noInk/YTVADFIX-native); it allows
// this extension by itself, so there is no "allowed_extensions" step any more
const HOST = 'io.github.noink.video_audio_extractor_helper';
const LEGACY = 'com.add0n.node';
const REPO = 'noInk/YTVADFIX-native';

document.title = 'One Extra Step :: ' + chrome.runtime.getManifest().name;

let os = 'windows';
if (navigator.userAgent.indexOf('Mac') !== -1) {
  os = 'mac';
}
else if (navigator.userAgent.indexOf('Linux') !== -1) {
  os = 'linux';
}
document.body.dataset.os = (os === 'mac' || os === 'linux') ? 'linux' : 'windows';
document.body.dataset.platform = os;

if (['Lin', 'Win', 'Mac'].indexOf(navigator.platform.substr(0, 3)) === -1) {
  window.alert('Sorry! Video and Audio Extractor Helper only supports Windows, macOS and Linux.');
}

const ask = name => new Promise(resolve => chrome.runtime.sendNativeMessage(name, {
  cmd: 'version'
}, response => {
  const e = chrome.runtime.lastError;
  resolve(response || {missing: true, error: e && e.message ? e.message : ''});
}));

const notify = (() => {
  const parent = document.getElementById('notify');
  const elems = [];
  return {
    show: function(type, msg, delay) {
      const elem = document.createElement('div');
      elem.textContent = msg;
      elem.dataset.type = type;
      parent.appendChild(elem);
      window.setTimeout(() => {
        try {
          parent.removeChild(elem);
        }
        catch (e) {}
      }, delay || 3000);
      elems.push(elem);
    },
    destroy: function() {
      elems.forEach(elem => {
        try {
          parent.removeChild(elem);
        }
        catch (e) {}
      });
    }
  };
})();

document.addEventListener('click', ({target}) => {
  if (target.dataset.cmd === 'download') {
    const next = () => {
      notify.show('info', 'Looking for the latest version of Video and Audio Extractor Helper', 60000);
      const manual = () => {
        notify.show('error', 'Something went wrong! Please download the package from the releases page', 10000);
        window.setTimeout(() => {
          window.open('https://github.com/' + REPO + '/releases');
        }, 3000);
      };
      const req = new window.XMLHttpRequest();
      req.open('GET', 'https://api.github.com/repos/' + REPO + '/releases/latest');
      req.responseType = 'json';
      req.onload = () => {
        const asset = req.response && (req.response.assets || []).filter(a => a.name === os + '.zip')[0];
        if (!asset) {
          return manual();
        }
        chrome.downloads.download({
          filename: 'Video-Audio-Extractor-Helper-' + os + '.zip',
          url: asset.browser_download_url
        }, () => {
          notify.show('success', 'Download is started. Extract and install when it is done');
          window.setTimeout(() => {
            notify.destroy();
            document.body.dataset.step = 1;
          }, 3000);
        });
      };
      req.onerror = manual;
      req.send();
    };
    if (chrome.downloads) {
      next();
    }
    else {
      chrome.permissions.request({
        permissions: ['downloads']
      }, granted => {
        if (granted) {
          next();
        }
        else {
          notify.show('error', 'Cannot initiate file downloading. Please download the file manually', 60000);
        }
      });
    }
  }
  else if (target.dataset.cmd === 'check') {
    ask(HOST).then(async r => {
      if (!r.missing) {
        document.body.dataset.installed = true;
        return notify.show('success', 'Video and Audio Extractor Helper ' + (r.version || '') + ' found. You can close this page.', 8000);
      }
      const old = await ask(LEGACY);
      notify.show('error', 'Cannot reach Video and Audio Extractor Helper. Run the installer, then restart Firefox.' +
        (old.missing ? '' : ' (The old native client answers: the extension still uses it until Video and Audio Extractor Helper is installed.)') +
        (r.error ? ' [' + r.error + ']' : ''), 15000);
    });
  }
  else if (target.dataset.cmd === 'options') {
    chrome.runtime.openOptionsPage();
  }
});

ask(HOST).then(r => {
  if (!r.missing) {
    document.title = 'Video and Audio Extractor Helper is installed!';
    document.body.dataset.installed = true;
  }
});
