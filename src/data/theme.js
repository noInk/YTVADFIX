/* Fix 2026: applies the "Theme" option (auto | light | dark) to this page, and "Original orange
   popup and download panel" (data-palette="original", used only by the popup's and the panel's
   styles), also when they change */
'use strict';

{
  const root = document.documentElement;
  const apply = theme => {
    if (theme === 'light' || theme === 'dark') {
      root.dataset.theme = theme;
    }
    else {
      delete root.dataset.theme; // auto: follow Firefox (prefers-color-scheme)
    }
  };
  const palette = orange => {
    if (orange) {
      root.dataset.palette = 'original';
    }
    else {
      delete root.dataset.palette;
    }
  };
  window.applyTheme = apply;
  chrome.storage.local.get({
    theme: 'auto',
    orangePanels: false
  }, prefs => {
    apply(prefs.theme);
    palette(prefs.orangePanels);
  });
  chrome.storage.onChanged.addListener(changes => {
    if (changes.theme) {
      apply(changes.theme.newValue);
    }
    if (changes.orangePanels) {
      palette(changes.orangePanels.newValue);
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
