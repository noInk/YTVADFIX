The extension has a new name and its own icon, so that it is clearly a different add-on from the one it is based on. It is the same extension: same add-on ID, settings, native client setup and automatic updates from GitHub. Nothing to do after updating.

**New name: Video and Audio Extractor for YouTube**

- It was called "YouTube Video and Audio Downloader (Fix 2026)". In the toolbar, the add-ons manager and the options you will now see the new name.

**New icon, light and dark**

- "yE" replaces the original "yD" with the "FIX" badge: grey "y" and orange "E" on light toolbars, white "y" and orange "E" on a dark tile on dark ones.
- With *Theme* on *Auto* (5 · Misc, the default) Firefox picks the icon that suits its toolbar; *Light* and *Dark* force one. The options page's header icon follows the same setting.

**Authorship**

- The code up to version 1.2.1 is Feller's, itself a rewrite of InBasic's add-on. The changes after it are by noInk and are not Feller's work. The options (6 · About), the project page and the README now say so, and that this extension is not affiliated with or endorsed by Feller or InBasic.

**Project page after an update**

- *Open the project page after an update* (5 · Misc) is now off by default. When you turn it on, the page opens after every update, with a link to the changes (the old "at most every 45 days" limit is gone). After a new installation the page still opens once, with the FFmpeg setup.

**Cleanup**

- Removed code that was no longer used: the loader of the old download engine (ytdl-core) and a background message that could fetch any web address on request of the scripts the extension runs in YouTube pages.

**Install:** download `ytvadfix-2026.12.10.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
