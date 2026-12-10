/* Fix 2026: applies the "Theme" option (auto | light | dark | original) to this page, also when it
   changes. "original" is the orange of the popup and the download panel (data-palette="original"),
   a light theme everywhere else. */
'use strict';

{
  const apply = theme => {
    const root = document.documentElement;
    if (theme === 'original') {
      root.dataset.theme = 'light';
      root.dataset.palette = 'original';
      return;
    }
    delete root.dataset.palette;
    if (theme === 'light' || theme === 'dark') {
      root.dataset.theme = theme;
    }
    else {
      delete root.dataset.theme; // auto: follow Firefox (prefers-color-scheme)
    }
  };
  window.applyTheme = apply;
  chrome.storage.local.get({
    theme: 'auto'
  }, prefs => apply(prefs.theme));
  chrome.storage.onChanged.addListener(changes => {
    if (changes.theme) {
      apply(changes.theme.newValue);
    }
  });
}

/*
 * Fix 2026: force a repaint when the window moves to a monitor with another scale or is resized.
 * Firefox could leave the page black after moving it to another monitor (seen with the options
 * page embedded in the add-ons manager).
 */
{
  const repaint = () => {
    const root = document.documentElement;
    root.style.transform = 'translateZ(0)';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.style.transform = '';
    }));
  };
  let query;
  const watch = () => {
    if (query) {
      query.removeEventListener('change', onChange);
    }
    query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener('change', onChange);
  };
  const onChange = () => {
    repaint();
    watch(); // the scale changed: watch the new one
  };
  watch();
  let timer;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(repaint, 150);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      repaint();
    }
  });
}
