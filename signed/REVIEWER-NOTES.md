# Notes to Reviewer (AMO)

Text for the **Notes to Reviewer** field when submitting a new version on addons.mozilla.org
(On your own, or On this site for a listing). AMO takes at most about 3,000 characters, so the
permissions and how to test are in the Whiteboard (below), which reviewers see for every version,
and this text has them only in short. Copy the block below and update its first sentence (the
version and the channel) and the last paragraph, "Changes in this version", with the main changes
from `CHANGES.md`. The Release workflow does not remove this file.

```
Listed version of "Video and Audio Extractor for YouTube", same code as 2026.12.21.1 distributed on GitHub (https://github.com/noInk/YTVADFIX); this file has no update_url. Based on version 1.2.1 of "YouTube Video and Audio Downloader" by Feller (MPL 1.1), with its own ID and name; not affiliated with Feller or InBasic. No build step, no minified or bundled code: the XPI is src/ plus CHANGES.md, where every change is listed. addons-linter and Node.js tests run on every push.

Permissions, network access and how to test: see the Whiteboard. In short: youtube.com/googlevideo.com to read and download the chosen video; webRequestBlocking only on youtubei/v1/player requests made by the extension itself (tagged X-Iaextractor-Ua); optional nativeMessaging only to run the user's FFmpeg and a few file operations; no data collected or sent elsewhere.

The content script reads the page player's getVideoData() (via wrappedJSObject) to tell whether a live stream is on air, and getCurrentTime() only when the user clicks a clock in the download panel.

Changes in this version (CHANGES.md, 2026.12.21.1), Options › 3 · Saving Options and updates; no new permissions or network access:
- New data/pattern.js (loaded by the background, the download panel and the popup): fills the file-name pattern; the panel and the popup now send the pattern and the video's details, the background builds the names.
- ffmpeg.js resolve(): free output name compared on the whole name; no longer strips a "-digits" ending from titles.
- Options: the "Save merged and converted files in" path is trimmed and, on Save only, checked once with the native host's existing "stat" command (that one path, no folder listing).
- common.js: after a "Save as" download, merged/converted files are written next to the chosen file (download.js marks it), with its name.
- button.js: on re-injection after an update, removes the previous version's panel iframe and page button (dead) and adds the button again. common.js: runtime.onUpdateAvailable postpones the update while downloads run, then runtime.reload().
- diagnostics.js: the clipboard report ("Copy diagnostics", sent nowhere) also shows the saved file-name pattern.
```

For a version distributed from GitHub (On your own), replace the first sentence with
"Self-distributed (unlisted) version YYYY.M.D.N, updates via update_url on GitHub
(https://github.com/noInk/YTVADFIX)."

## Whiteboard

Text for the add-on's **Whiteboard** (Developer Hub → Manage Status & Versions), which reviewers
see for every version: what does not change from one version to the next. Update it when
permissions, network access or the distribution change; the changes of a single version go in its
Notes to Reviewer.

```
How to test
1. Open any YouTube video (e.g. https://www.youtube.com/watch?v=jNQXAC9IVRw).
2. Click the extension's button next to Like/Share, or the toolbar button → "Download Panel" / "Quick Download".
3. Pick a format: it downloads to the default downloads folder. "X" closes the panel, "✕" cancels a running download.
No account or login is needed. FFmpeg and the native host are optional: they are only used to merge video-only + audio-only files, to convert audio and to join the parts of very large downloads (Options page).

About the permissions
- webRequest/webRequestBlocking: only for https://www.youtube.com/youtubei/v1/player requests that the extension itself tags with "X-Iaextractor-Ua" (common.js): sets the User-Agent/Origin of the emulated YouTube app client and strips the browser's cookies and Referer. Nothing else is read or modified.
- nativeMessaging: optional native host "Video and Audio Extractor Helper" ("io.github.noink.video_audio_extractor_helper", github.com/noInk/YTVADFIX-native, open source, made for this add-on and allowing only its ID), used to run the user's own FFmpeg (only an executable named ffmpeg*, without a shell) and a few fixed file operations: list the output folder's names that contain the new file's name (to pick a name that does not overwrite a file), delete the downloaded media files after merging (if that option is on), join the parts of large downloads, check that a path exists. Until it is installed, the general-purpose client "com.add0n.node" (github.com/andy-portmen/native-client) still works, with paths passed as arguments, never inside script text. "Find FFmpeg" checks a fixed list of standard locations and the FFmpeg files on the PATH, only when the user clicks it.
- downloads, storage, notifications, activeTab: saving files, settings, messages.

No remote code: stream URLs come already signed from YouTube's player API; no player JavaScript is downloaded or evaluated.
No data collection. The extension talks to youtube.com / googlevideo.com, to the local native host and, only when the user clicks to download the native host on its setup page, to api.github.com to find the latest release zip of github.com/noInk/YTVADFIX-native.
No build step or minified code: the XPI is src/ + CHANGES.md. Source and change log: https://github.com/noInk/YTVADFIX
Two channels, same ID: unlisted versions YYYY.M.D.N (with update_url to GitHub) and listed versions YYYY.M.D (without update_url), built from the same code.
```
