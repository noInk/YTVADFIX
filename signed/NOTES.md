### 2026.12.8.1

- FFmpeg is no longer downloaded by the extension. "Install FFmpeg" fetched a 2020 build
  (FFmpeg 4.3.1, github.com/inbasic/ffmpeg) that is no longer maintained. In its place:
  - "How to install FFmpeg" opens FFmpeg's own download page, https://ffmpeg.org/download.html,
    which lists the builds for each system: install one following its distributor's instructions;
  - "Find FFmpeg" looks for it, through the native client, where those put it (e.g.
    `%LOCALAPPDATA%\Microsoft\WinGet\Links`, `/opt/homebrew/bin`, `/usr/bin`) and then on the
    system PATH; the first one that runs as FFmpeg fills the path and is saved. Nothing is
    downloaded or changed on the computer.
  - once the path works, "How to install FFmpeg" reads "Installed" (still opening ffmpeg.org, e.g.
    for a newer build) and "Find FFmpeg" is hidden, as with the native client's button.
- Options: the native client and FFmpeg checks are remembered (in the add-on's storage). A check
  that passed is shown at once when the options open, without asking the native client again; it
  is repeated only with another FFmpeg path, "Find FFmpeg", the new "Check again" link (under the
  FFmpeg row), "Reset" (below), or after a merge or conversion failed. A check that did not pass is repeated whenever it is shown, as it may
  have been fixed.
- Options, 5 · Misc: "Reset…" puts every setting back to its default (FFmpeg path and FFmpeg
  commands included) and forgets the remembered checks, after a confirmation; downloaded files are
  not touched. The option "Open this build's page after an update" is shown again (it was hidden
  while the original FAQ page was disabled).
- The project page's welcome line after installing now points to the FFmpeg setup and the FAQ.

### 2026.12.8 (not released on its own, included here)

- The project page (https://noink.github.io/YTVADFIX/extractor.html) opens after installing, with
  a welcome line and the FFmpeg setup, and after an update with a link to the changes: in the
  background, at most every 45 days, and only with "Open this build's page after an update" on
  (5 · Misc). This was switched off until the page existed. The original developer's page is
  never opened.
- Repository: `sh scripts/build.sh --listed` and the workflow "AMO listing build" (on request
  only) build the same extension without `update_url`, for a listing on addons.mozilla.org (AMO
  refuses `update_url` for the add-ons it hosts and delivers their updates itself), with the bare
  date as its version (`2026.12.8`); GitHub releases keep four numbers (`2026.12.8.1`). The
  automatic CI builds only the GitHub version.

Install: download `ytvadfix-2026.12.8.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself (or *Check for Updates* in about:addons). Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
