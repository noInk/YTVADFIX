/* globals locale */
'use strict';

document.addEventListener('click', e => {
  const cmd = e.target.dataset.cmd;
  if (cmd === 'reset') {
    e.target.parentNode.parentNode.querySelector('input').value = e.target.dataset.value;
  }
});
// the Insert… menu: with the mouse a choice is inserted at once; with the keyboard the arrows only
// move through the menu (Firefox reports each step as a change) and Enter inserts (Fix 2026.12.21.1)
let insertByKeys = false;
document.addEventListener('keydown', e => {
  if (e.target.dataset.cmd !== 'insert') {
    return;
  }
  if (e.key === 'Enter' && insertByKeys) {
    e.preventDefault();
    insertByKeys = false;
    insertToken(e.target);
  }
  else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== 'Escape' && !e.ctrlKey && !e.metaKey) {
    insertByKeys = true;
  }
});
// back to the mouse: its choice is inserted again
document.addEventListener('mousedown', e => {
  if (e.target.closest && e.target.closest('[data-cmd=insert]')) {
    insertByKeys = false;
  }
});
document.addEventListener('focusout', e => {
  if (e.target.dataset && e.target.dataset.cmd === 'insert') {
    insertByKeys = false;
    e.target.value = '';
  }
});
document.addEventListener('change', e => {
  if (e.target.dataset.cmd === 'insert' && !insertByKeys) {
    insertToken(e.target);
  }
});
function insertToken(menu) {
  if (menu.value) {
    const e = {target: menu};
    const patern = document.getElementById('pattern');
    // "Clear": back to the title alone (Fix 2026.12.21.1)
    if (e.target.value === 'clear') {
      e.target.value = '';
      patern.value = '[file_name]';
      patern.focus();
      patern.setSelectionRange(patern.value.length, patern.value.length);
      patern.dispatchEvent(new Event('input', {bubbles: true}));
      return;
    }
    // where the cursor is; the extension is not in the field, it always comes last (Fix 2026.12.21.1)
    const {value, selectionStart, selectionEnd} = patern;
    // next to another token or a word: " - " between them, as in "[author] - [file_name]"
    const before = value.substr(0, selectionStart);
    const after = value.substr(selectionEnd);
    const token = (before && !/[\s\-_,.(]$/.test(before) ? ' - ' : '') + e.target.value;
    patern.value = before + token + (/^[[\w]/.test(after) ? ' - ' : '') + after;
    // back to "Insert…", so that any token, the same one too, can be inserted again (Fix 2026.12.21.1)
    e.target.value = '';
    patern.focus();
    patern.setSelectionRange(selectionStart + token.length, selectionStart + token.length);
    patern.dispatchEvent(new Event('input', {bubbles: true}));
  }
}

function save() {
  // trim spaces and the quotes Windows adds with "Copy as path"
  const ffmpeg = document.getElementById('ffmpeg').value.trim().replace(/^"(.*)"$/, '$1').trim();
  document.getElementById('ffmpeg').value = ffmpeg;
  const doMerge = document.getElementById('doMerge').checked;
  const remove = document.getElementById('remove').checked;
  const toAudio = document.getElementById('post-process').value === 'audio';
  const toMP3 = document.getElementById('post-process').value === 'mp3';
  const toAAC = document.getElementById('post-process').value === 'aac';
  const aacReencode = document.getElementById('aacReencode').checked;
  const theme = document.getElementById('theme').value;
  const orangePanels = document.getElementById('orangePanels').checked;
  const partDownload = document.getElementById('partDownload').checked;
  const notifyDone = document.getElementById('notifyDone').checked;
  const notifySummary = document.getElementById('notifySummary').checked;
  const diskParts = document.getElementById('diskParts').checked;
  const diskPartSize = Math.min(2048, Math.max(100, Number(document.getElementById('diskPartSize').value) || 1024));
  document.getElementById('diskPartSize').value = diskPartSize;
  const opusmixing = document.getElementById('opusmixing').checked;
  const mergeMkv = document.getElementById('mergeMkv').checked;
  // the field holds the name without the extension, which is fixed and always last; an empty
  // pattern means [file_name] (Fix 2026.12.21.1)
  const name = document.getElementById('pattern').value.replace(/\.?\[extension\]/g, '').replace(/\s{2,}/g, ' ').trim() || '[file_name]';
  document.getElementById('pattern').value = name;
  const pattern = name + '.[extension]';
  // like the FFmpeg path: no spaces around, no quotes from Windows' "Copy as path" (Fix 2026.12.21.1)
  const savein = document.getElementById('savein').value.trim().replace(/^"(.*)"$/, '$1').trim();
  document.getElementById('savein').value = savein;
  const saveAs = document.getElementById('saveAs').checked;
  const faqs = document.getElementById('faqs').checked;
  const notification = document.getElementById('notification').checked;
  const statusInterval = Math.min(10, Math.max(1, Number(document.getElementById('statusInterval').value) || 3));
  document.getElementById('statusInterval').value = statusInterval;
  const commands = {
    toAudio: document.getElementById('toAudio').value,
    toMP3: document.getElementById('toMP3').value,
    toAAC: document.getElementById('toAAC').value,
    muxing: document.getElementById('muxing').value
  };

  chrome.storage.local.set({
    ffmpeg,
    doMerge,
    remove,
    toAudio,
    toMP3,
    toAAC,
    aacReencode,
    theme,
    orangePanels,
    partDownload,
    notifyDone,
    notifySummary,
    diskParts,
    diskPartSize,
    opusmixing,
    mergeMkv,
    pattern,
    savein,
    saveAs,
    notification,
    statusInterval,
    faqs,
    commands
  }, () => {
    const status = document.getElementById('status');
    status.textContent = locale.get('opt_013');
    setTimeout(() => status.textContent = '', 2000);
    // check the FFmpeg path and the folder for merged files again (data/options/ffmpeg.js)
    document.dispatchEvent(new CustomEvent('options-saved', {
      detail: {ffmpeg, savein}
    }));
  });
}

// Restores select box and checkbox state using the preferences
// stored in chrome.storage.
function restore() {
  // Use default value color = 'red' and likesColor = true.
  chrome.storage.local.get({
    ffmpeg: '',
    doMerge: true,
    toAudio: true,
    toMP3: false,
    toAAC: false,
    aacReencode: false,
    theme: 'auto',
    orangePanels: false,
    partDownload: false,
    notifyDone: true,
    notifySummary: false,
    diskParts: false,
    diskPartSize: 1024,
    remove: true,
    opusmixing: false,
    mergeMkv: false,
    pattern: '[file_name].[extension]',
    savein: '',
    saveAs: false,
    notification: true,
    statusInterval: 3,
    faqs: false,
    commands: {
      toMP3: '-loglevel error -i %input -q:a 0 %output',
      toAAC: '-loglevel error -i %input -map 0:a -c:a aac -b:a 256k %output',
      toAudio: '-loglevel error -i %input -acodec copy -vn %output',
      muxing: '-loglevel error -i %audio -i %video -acodec copy -vcodec copy %output'
    }
  }, prefs => {
    document.getElementById('ffmpeg').value = prefs.ffmpeg;
    document.getElementById('doMerge').checked = prefs.doMerge;
    document.getElementById('remove').checked = prefs.remove;
    document.getElementById('post-process').value = prefs.toAudio ? 'audio' :
      (prefs.toMP3 ? 'mp3' : (prefs.toAAC ? 'aac' : 'nothing'));
    document.getElementById('opusmixing').checked = prefs.opusmixing;
    document.getElementById('mergeMkv').checked = prefs.mergeMkv;
    document.getElementById('aacReencode').checked = prefs.aacReencode;
    document.getElementById('theme').value = prefs.theme;
    document.getElementById('orangePanels').checked = prefs.orangePanels;
    document.getElementById('partDownload').checked = prefs.partDownload;
    document.getElementById('notifyDone').checked = prefs.notifyDone;
    document.getElementById('notifySummary').checked = prefs.notifySummary;
    document.getElementById('diskParts').checked = prefs.diskParts;
    document.getElementById('diskPartSize').value = prefs.diskPartSize;
    // the extension is shown after the field, not in it (Fix 2026.12.21.1)
    document.getElementById('pattern').value = prefs.pattern.replace(/\.?\[extension\]/g, '').replace(/\s{2,}/g, ' ').trim() || '[file_name]';
    document.getElementById('savein').value = prefs.savein;
    document.getElementById('saveAs').checked = prefs.saveAs;
    document.getElementById('toAudio').value = prefs.commands.toAudio;
    document.getElementById('toMP3').value = prefs.commands.toMP3;
    // settings saved before this option existed have no "toAAC" command; the old default (215k,
    // until 2026.12.13.1), unchanged, becomes the new one (256k)
    const aac = '-loglevel error -i %input -map 0:a -c:a aac -b:a 256k %output';
    document.getElementById('toAAC').value = !prefs.commands.toAAC ||
      prefs.commands.toAAC === '-loglevel error -i %input -map 0:a -c:a aac -b:a 215k %output' ? aac : prefs.commands.toAAC;
    document.getElementById('muxing').value = prefs.commands.muxing;
    // the MP3/AAC choices of step 4, read back from the commands (audio.js)
    if (window.audioChoices) {
      window.audioChoices.show();
    }
    document.getElementById('notification').checked = prefs.notification;
    document.getElementById('statusInterval').value = prefs.statusInterval;
    document.getElementById('faqs').checked = prefs.faqs;
  });
}
document.addEventListener('DOMContentLoaded', restore);
document.getElementById('save').addEventListener('click', save);

// preview the theme as soon as it is chosen (saved with the other options)
document.getElementById('theme').addEventListener('change', e => window.applyTheme(e.target.value));
