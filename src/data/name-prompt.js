/* global chrome */
'use strict';
/*
 * Fix 2026.12.22.1: asked before a download starts, in the panel and the popup, when its name had to
 * be shortened (download.naming in the background: more than 200 bytes, or on Windows a path longer
 * than 259 characters with the folder). The field holds the name shortened as it would be saved;
 * the user can change it, or cancel. Resolves with the name to use, or null when cancelled.
 * The times of a part, " - DASH_V", the extension... are added after it by the background, whole.
 */
{
  const msg = (id, subs) => (chrome.i18n && chrome.i18n.getMessage(id, subs)) || id;
  const fp = self.filePattern;
  const css = `
    .np-back {position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center;
      background: rgba(0, 0, 0, 0.45); padding: 8px; box-sizing: border-box;}
    .np {background: var(--bg2, #fff); color: var(--color, #15141a); border: 1px solid var(--line, #d7d7db);
      border-top: 3px solid var(--mark, #ff6c09); border-radius: 4px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
      padding: 10px 12px; width: 100%; max-width: 560px; max-height: 100%; overflow: auto; box-sizing: border-box;
      font: 13px/1.4 system-ui, sans-serif;}
    .np p {margin: 0 0 8px; overflow-wrap: anywhere;}
    .np-row {display: flex; align-items: flex-end; gap: 4px;}
    .np-name {flex: 1; min-width: 0; font: inherit; padding: 4px 6px; color: inherit; background: var(--bg1, #f9f9fb);
      border: 1px solid var(--line, #d7d7db); border-radius: 3px; resize: none; overflow-wrap: anywhere;
      max-height: 40vh; box-sizing: border-box;}
    .np-name:focus {outline: 2px solid var(--mark, #ff6c09); outline-offset: -1px;}
    .np-tail {opacity: 0.65; white-space: nowrap;}
    .np-count {font-size: 12px; opacity: 0.8; margin: 6px 0 10px !important;}
    .np-count[data-over=true] {color: #d70022; opacity: 1;}
    .np-buttons {display: flex; justify-content: flex-end; gap: 8px;}
    .np-buttons button {font: inherit; padding: 4px 14px; border-radius: 3px; cursor: pointer;
      border: 1px solid var(--line, #d7d7db); background: var(--bg1, #f9f9fb); color: inherit;}
    .np-buttons button[type=submit] {background: var(--mark, #ff6c09); border-color: var(--mark, #ff6c09); color: #fff;}`;

  self.namePrompt = n => new Promise(resolve => {
    if (!document.getElementById('np-style')) {
      const style = document.createElement('style');
      style.id = 'np-style';
      style.textContent = css;
      document.head.appendChild(style);
    }
    const back = document.createElement('div');
    back.className = 'np-back';
    const form = document.createElement('form');
    form.className = 'np';
    form.setAttribute('role', 'dialog');
    form.setAttribute('aria-modal', 'true');
    const why = document.createElement('p');
    why.id = 'np-why';
    form.setAttribute('aria-labelledby', 'np-why');
    // a long folder shown by its start and end (the whole one in the tooltip)
    const folder = String(n.folder || '').length > 60 ? n.folder.slice(0, 20) + '…' + n.folder.slice(-35) : n.folder;
    why.title = n.folder || '';
    why.textContent = '⚠ ' + (n.reason === 'folder' ?
      (n.kind === 'savein' ? msg('np_folder_savein', [folder]) : msg('np_folder_firefox')) :
      n.reason === 'path' ? (n.kind === 'savein' ? msg('np_path', [folder]) : msg('np_path_firefox')) :
        msg('np_bytes', [String(fp.bytes(n.raw + n.partAtEnd)), String(fp.MAX)]));
    const row = document.createElement('div');
    row.className = 'np-row';
    // the whole name in view, on more lines when needed; Enter downloads, as in a one-line field
    const input = document.createElement('textarea');
    input.className = 'np-name';
    input.rows = 2;
    input.spellcheck = false;
    input.value = n.base;
    input.setAttribute('aria-label', msg('np_label'));
    const tail = document.createElement('span');
    tail.className = 'np-tail';
    tail.textContent = n.partAtEnd + '.[extension]';
    row.append(input, tail);
    const count = document.createElement('p');
    count.className = 'np-count';
    count.setAttribute('aria-live', 'polite');
    const buttons = document.createElement('div');
    buttons.className = 'np-buttons';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = msg('np_cancel');
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.textContent = msg('np_download');
    buttons.append(cancel, ok);
    form.append(why, row, count, buttons);
    back.appendChild(form);
    document.body.appendChild(back);

    // bytes for every system, and on Windows characters for the folder
    const update = () => {
      input.style.height = 'auto'; // as tall as the name, up to the space there is
      input.style.height = input.scrollHeight + 2 + 'px';
      // as it will be saved: with full-width look-alikes when they are on (Options › 3)
      const typed = n.fullwidth ? fp.fullwidth(input.value.trim()) : input.value.trim();
      const b = fp.bytes(typed);
      const c = typed.length;
      const over = b > n.room || (n.chars > 0 && c > n.chars);
      count.dataset.over = over;
      count.textContent = msg('np_count_bytes', [String(b), String(n.room)]) +
        (n.chars > 0 ? ' · ' + msg('np_count_chars', [String(c), String(n.chars)]) : '') +
        (over ? ' · ' + msg('np_over') : '');
    };
    const close = value => {
      document.removeEventListener('keydown', keys, true);
      back.remove();
      resolve(value);
    };
    const keys = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(null);
      }
    };
    input.addEventListener('input', () => {
      if (/[\r\n]/.test(input.value)) { // pasted on more lines
        input.value = input.value.replace(/\s*[\r\n]+\s*/g, ' ');
      }
      update();
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        form.requestSubmit();
      }
    });
    cancel.addEventListener('click', () => close(null));
    form.addEventListener('submit', e => {
      e.preventDefault();
      close(input.value.trim() || n.base);
    });
    document.addEventListener('keydown', keys, true);
    update();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
}
