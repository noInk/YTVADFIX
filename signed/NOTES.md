Maintenance build: license file fixed and a small cleanup. Nothing changes in how the extension works, and there is nothing to do after updating.

**License file fixed**

- The last part of `LICENSE` (Exhibit A, the template of the notice for source files) was filled in with the details of an unrelated project, copied by mistake. It is now the blank template published by Mozilla. The license itself is unchanged: Mozilla Public License 1.1.
- New `NOTICE` inside the extension says where the code comes from: version 1.2.1 of YouTube Video and Audio Downloader by Feller, a rewrite of InBasic's add-on. The changes from 2026.12.5 use the same license and are listed in CHANGES.md.

**Cleanup**

- Removed a native client script that was no longer used (it copied files for the old FFmpeg installer, removed earlier).

**Install:** download `ytvadfix-2026.12.11.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
