/* Fix 2026: applies the "Theme" option (auto | light | dark) to this page, also when it changes */
'use strict';

{
  const apply = theme => {
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
    }
    else {
      delete document.documentElement.dataset.theme; // auto: follow Firefox (prefers-color-scheme)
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
