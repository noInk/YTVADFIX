/* 4 · FFmpeg Commands (Fix 2026): simple choices that write the MP3 and AAC commands for you.
 * The commands stay the only thing saved (prefs.commands), exactly as before: the choices are
 * read back from them, so a command changed by hand in "Advanced" shows as "Custom command" and
 * is kept until a choice or "reset" replaces it. Every command built here stays within what
 * Video and Audio Extractor Helper lets FFmpeg do (-q:a, -b:a, -c:a, -map, -af loudnorm). */
'use strict';

{
  const MP3 = {
    v0: '-q:a 0',
    v2: '-q:a 2',
    320: '-b:a 320k',
    192: '-b:a 192k',
    128: '-b:a 128k'
  };
  const AAC = ['256', '192', '160', '128'];
  const LOUDNORM = ' -af loudnorm';
  const mp3 = (q, ln) => '-loglevel error -i %input' + (ln ? LOUDNORM : '') + ' ' + MP3[q] + ' %output';
  const aac = (b, ln) => '-loglevel error -i %input -map 0:a' + (ln ? LOUDNORM : '') + ' -c:a aac -b:a ' + b + 'k %output';
  // the choice a command was built from, {value, ln}, or null for a command changed by hand
  const parse = (command, values, build) => {
    const c = command.trim().replace(/\s+/g, ' ');
    for (const value of values) {
      for (const ln of [false, true]) {
        if (build(value, ln) === c) {
          return {value, ln};
        }
      }
    }
    return null;
  };
  const el = id => document.getElementById(id);

  // from the command fields to the choices
  const show = () => {
    const m = parse(el('toMP3').value, Object.keys(MP3), mp3);
    const a = parse(el('toAAC').value, AAC, aac);
    el('mp3Quality').value = m ? m.value : 'custom';
    el('aacBitrate').value = a ? a.value : 'custom';
    const built = [m, a].filter(Boolean);
    const ln = el('loudnorm');
    ln.checked = built.length > 0 && built.every(x => x.ln);
    ln.indeterminate = built.some(x => x.ln) && !built.every(x => x.ln);
    ln.disabled = built.length === 0;
    // a command changed by hand: "Advanced" opens, so that it is seen
    if (!m || !a) {
      el('commands-advanced').open = true;
    }
  };
  // from the choices to the command fields (a custom command stays as it is)
  const write = () => {
    const ln = el('loudnorm').checked;
    if (el('mp3Quality').value !== 'custom') {
      el('toMP3').value = mp3(el('mp3Quality').value, ln);
    }
    if (el('aacBitrate').value !== 'custom') {
      el('toAAC').value = aac(el('aacBitrate').value, ln);
    }
  };

  document.addEventListener('change', e => {
    if (['mp3Quality', 'aacBitrate', 'loudnorm'].indexOf(e.target.id) !== -1) {
      write();
      show();
    }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'toMP3' || e.target.id === 'toAAC') {
      show();
    }
  });
  // "reset" next to a command (index.js puts the default back)
  document.addEventListener('click', e => {
    if (e.target.dataset.cmd === 'reset') {
      setTimeout(show);
    }
  });
  // index.js calls it once the saved commands are in the fields
  window.audioChoices = {show};
}
