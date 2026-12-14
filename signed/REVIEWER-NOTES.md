# Notes to Reviewer (AMO)

Text for the **Notes to Reviewer** field when submitting a new version on addons.mozilla.org
(On your own, or On this site for a listing). Copy the block below; update the last paragraph,
"Changes in …", with the version's main changes from `CHANGES.md`, and the rest if permissions
or behaviour change. The Release workflow does not remove this file.

```
"Video and Audio Extractor for YouTube" is based on version 1.2.1 of "YouTube Video and Audio Downloader" by Feller (listed on AMO as "YouTube Video and Audio Downloader (WebEx)", itself a rewrite of InBasic's add-on; MPL 1.1), with its own ID and name. The changes from 2026.12.5 use the same license, and the extension is not affiliated with or endorsed by Feller or InBasic. Self-distributed (unlisted), updates via update_url on GitHub (https://github.com/noInk/YTVADFIX). Source is not minified, transpiled or bundled; there is no build step (the XPI is a zip of src/ plus CHANGES.md, required by the MPL). Every change from the original is listed in CHANGES.md. The repository runs addons-linter and Node.js tests on every push (GitHub Actions).

Permissions:
- youtube.com, m.youtube.com, googlevideo.com, activeTab: read the formats of the video on the page the user is on and download its streams.
- webRequest/webRequestBlocking: one onBeforeSendHeaders listener, limited to https://www.youtube.com/youtubei/v1/player* (YouTube's player API). It acts only on requests made by the extension itself, marked with an internal header (X-Iaextractor-Ua): it removes that header and the browser's Cookie, Referer, Origin and User-Agent, and sets the User-Agent of the emulated client and Origin https://www.youtube.com (same approach as yt-dlp). Other requests are not touched.
- nativeMessaging (com.add0n.node, andy-portmen/native-client): optional, only to run FFmpeg for merging video+audio / converting audio chosen by the user, to join downloaded parts of large files, and to check the FFmpeg path. The check asks the native client for the environment variables and path separator, checks that the given path exists and is a file (stat), then runs "<path> -version" and reads the version line. "Find FFmpeg" applies the same check to a fixed list of standard install locations (e.g. %LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe, /opt/homebrew/bin/ffmpeg, /usr/bin/ffmpeg), then to the results of "where ffmpeg" / "which ffmpeg"; no folder is listed or searched. It runs only when the user clicks it, and the first working path is saved.
- downloads, notifications, storage: saving files, completion/error notices, settings.

The YouTube extractor (data/inject/youtbe-dl/youtube.js) is also loaded in the background page, only to re-read a download link that expired during a long download. The content script reads the page player's getVideoData() (via wrappedJSObject) only to tell whether a live stream is still on air, and getCurrentTime() only when the user clicks a clock in the download panel (see below). "Copy diagnostics" in the options only writes a report to the clipboard when clicked; nothing is sent anywhere. No data is collected or sent anywhere except YouTube (to read/download the video the user chose) and the local native client.

Changes in this version (CHANGES.md, 2026.12.13.1):
- "Download only part of a video" (option, off by default): for the video-only and audio formats, the extension downloads with HTTP Range requests (as for any download) only the file's header (initRange), its index (indexRange: an MP4 "sidx" box or the WebM Cues) and the fragments that cover the times chosen by the user; the index is parsed locally (download.js: download.sidx, download.cues). FFmpeg then cuts the part with "-ss"/"-t" and stream copy, through the same native client as before.
- Two clocks in the download panel (data/inject/panel/ui.js) ask the content script (data/inject/button.js) for the player's current time with window.postMessage; the content script answers only messages whose origin is the extension's own (moz-extension://) and replies only to that window, with a number. An arrow in the panel moves the panel's iframe to the left half of the player: the content script, and as a fallback the background with tabs.executeScript, set the iframe's style.left to a fixed value ("0" or ""); no other code is run.
- Quick Download tile: one aggregated progress for several downloads; "Convert to AAC" default bitrate 256k; standard doctype for the popup, panel and native client page.
```

For a listing (On this site), replace "Self-distributed (unlisted), updates via update_url on
GitHub" with "Listed version of the build distributed on GitHub; this file has no update_url".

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
