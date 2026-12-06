'use strict';

const args = new URLSearchParams(location.search);
const id = args.get('id') || 'com.add0n.node';

document.title = 'One Extra Step :: ' + chrome.runtime.getManifest().name;

let os = 'windows';
if (navigator.userAgent.indexOf('Mac') !== -1) {
  os = 'mac';
}
else if (navigator.userAgent.indexOf('Linux') !== -1) {
  os = 'linux';
}
document.body.dataset.os = (os === 'mac' || os === 'linux') ? 'linux' : 'windows';
// Fix 2026: this build's ID must be added to the native client's "allowed_extensions"
document.body.dataset.platform = os;
document.getElementById('extension-id').textContent = chrome.runtime.id;
document.querySelector('.id-here').textContent = chrome.runtime.id;

if (['Lin', 'Win', 'Mac'].indexOf(navigator.platform.substr(0, 3)) === -1) {
  window.alert('Sorry! The "native client" only supports the following operating systems at the moment:\n\nWindows, Mac, and Linux');
}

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
      notify.show('info', 'Looking for the latest version of the native-client', 60000);
      const req = new window.XMLHttpRequest();
      req.open('GET', 'https://api.github.com/repos/andy-portmen/native-client/releases/latest');
      req.responseType = 'json';
      req.onload = () => {
        chrome.downloads.download({
          filename: os + '.zip',
          url: req.response.assets.filter(a => a.name === os + '.zip')[0].browser_download_url
        }, () => {
          notify.show('success', 'Download is started. Extract and install when it is done');
          window.setTimeout(() => {
            notify.destroy();
            document.body.dataset.step = 1;
          }, 3000);
        });
      };
      req.onerror = () => {
        notify('error', 'Something went wrong! Please download the package manually');
        window.setTimeout(() => {
          window.open('https://github.com/andy-portmen/native-client/releases');
        }, 5000);
      };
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
  else if (target.dataset.cmd === 'copy-id') {
    const copied = () => notify.show('success', 'Extension ID copied');
    const fallback = () => {
      // select the ID on the page and use the classic copy command
      const range = document.createRange();
      range.selectNodeContents(document.getElementById('extension-id'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      let ok = false;
      try {
        ok = document.execCommand('copy');
      }
      catch (e) {}
      if (ok) {
        copied();
      }
      else {
        notify.show('error', 'Cannot copy; the ID is selected, press Ctrl+C (Cmd+C on Mac)');
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(chrome.runtime.id).then(copied, fallback);
    }
    else {
      fallback();
    }
  }
  else if (target.dataset.cmd === 'check') {
    chrome.runtime.sendNativeMessage(id, {
      cmd: 'version'
    }, response => {
      if (response) {
        notify.show('success', 'Native client version is ' + response.version);
      }
      else {
        const e = chrome.runtime.lastError;
        notify.show('error', 'Cannot reach the native client. Make sure it is installed AND that this ' +
          'extension\'s ID is in its "allowed_extensions" list (step 4), then restart Firefox.' +
          (e && e.message ? ' [' + e.message + ']' : ''), 15000);
      }
    });
  }
  else if (target.dataset.cmd === 'options') {
    chrome.runtime.openOptionsPage();
  }
});

chrome.runtime.sendNativeMessage(id, {
  cmd: 'version'
}, response => {
  if (response) {
    document.title = 'Native Client is installed!';
    document.body.dataset.installed = true;
  }
});
