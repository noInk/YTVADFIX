# Notes to Reviewer (AMO)

Text for the **Notes to Reviewer** field when submitting a new version on addons.mozilla.org
(On your own, or On this site for a listing). AMO takes at most about 3,000 characters, so the
permissions and how to test are in the Whiteboard (below), which reviewers see for every version,
and this text has them only in short. Copy the block below and update its first sentence (the
version and the channel) and the last paragraph, "Changes in this version", with the main changes
from `CHANGES.md`. The Release workflow does not remove this file.

```
Listed version of "Video and Audio Extractor for YouTube", same code as 2026.12.13.1 distributed on GitHub (https://github.com/noInk/YTVADFIX); this file has no update_url. Based on version 1.2.1 of "YouTube Video and Audio Downloader" by Feller (MPL 1.1), with its own ID and name; not affiliated with Feller or InBasic. No build step, no minified or bundled code: the XPI is src/ plus CHANGES.md, where every change is listed. addons-linter and Node.js tests run on every push.

Permissions, network access and how to test: see the Whiteboard (unchanged). In short: youtube.com/googlevideo.com to read and download the chosen video; webRequestBlocking only on youtubei/v1/player requests made by the extension itself (tagged X-Iaextractor-Ua); optional nativeMessaging (andy-portmen/native-client) only to run the user's FFmpeg and simple file operations; no data collected or sent elsewhere.

The content script reads the page player's getVideoData() (via wrappedJSObject) to tell whether a live stream is on air, and getCurrentTime() only when the user clicks a clock in the download panel.

Changes in this version (CHANGES.md, 2026.12.13.1):
- "Download only part of a video" (option, off by default): for video-only and audio formats it fetches with HTTP Range requests, as for any download, only the header (initRange), the index (indexRange: MP4 "sidx" or WebM Cues) and the fragments covering the chosen times. The index is parsed locally (download.js: download.sidx, download.cues). FFmpeg then cuts with -ss/-t and stream copy, via the same native client.
- Two clocks in the panel (data/inject/panel/ui.js) ask the content script (data/inject/button.js) for the player's time with window.postMessage. The content script answers only messages from the extension's own origin, only to that window, with a number.
- An arrow in the panel moves its iframe to the left half of the player: the content script, and as a fallback the background with tabs.executeScript, set the iframe's style.left to a fixed value ("0" or ""). No other code is run.
- One aggregated progress on the Quick Download tile; "Convert to AAC" default 256k; standard doctype for the popup, panel and native client page.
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
No account or login is needed. FFmpeg and the native client are optional: they are only used to merge video-only + audio-only files, to convert audio and to join the parts of very large downloads (Options page).

About the permissions
- webRequest/webRequestBlocking: only for https://www.youtube.com/youtubei/v1/player requests that the extension itself tags with "X-Iaextractor-Ua" (common.js): sets the User-Agent/Origin of the emulated YouTube app client and strips the browser's cookies and Referer. Nothing else is read or modified.
- nativeMessaging: optional open-source native client "com.add0n.node" (github.com/andy-portmen/native-client), used to run the user's own FFmpeg and, in native.js, small sandboxed file operations: list the output folder (to pick a file name that does not overwrite one), delete the downloaded parts after merging (if that option is on), join the parts of large downloads, check that a path exists. Paths are passed as arguments, never inside the script text. "Find FFmpeg" checks a fixed list of standard locations and "where/which ffmpeg", only when the user clicks it.
- downloads, storage, notifications, activeTab: saving files, settings, messages.

No remote code: stream URLs come already signed from YouTube's player API; no player JavaScript is downloaded or evaluated.
No data collection. The extension talks to youtube.com / googlevideo.com, to the local native client and, only when the user clicks to download the native client on its setup page, to api.github.com to find that client's latest release zip.
No build step or minified code: the XPI is src/ + CHANGES.md. Source and change log: https://github.com/noInk/YTVADFIX
Two channels, same ID: unlisted versions YYYY.M.D.N (with update_url to GitHub) and listed versions YYYY.M.D (without update_url), built from the same code.
```
