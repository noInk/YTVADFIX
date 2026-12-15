# Notes to Reviewer (AMO)

Text for the **Notes to Reviewer** field when submitting a new version on addons.mozilla.org
(On your own, or On this site for a listing). AMO takes at most about 3,000 characters, so the
permissions and how to test are in the Whiteboard (below), which reviewers see for every version,
and this text has them only in short. Copy the block below and update its first sentence (the
version and the channel) and the last paragraph, "Changes in this version", with the main changes
from `CHANGES.md`. The Release workflow does not remove this file.

```
Listed version of "Video and Audio Extractor for YouTube", same code as 2026.12.15.1 distributed on GitHub (https://github.com/noInk/YTVADFIX); this file has no update_url. Based on version 1.2.1 of "YouTube Video and Audio Downloader" by Feller (MPL 1.1), with its own ID and name; not affiliated with Feller or InBasic. No build step, no minified or bundled code: the XPI is src/ plus CHANGES.md, where every change is listed. addons-linter and Node.js tests run on every push.

Permissions, network access and how to test: see the Whiteboard. In short: youtube.com/googlevideo.com to read and download the chosen video; webRequestBlocking only on youtubei/v1/player requests made by the extension itself (tagged X-Iaextractor-Ua); optional nativeMessaging only to run the user's FFmpeg and a few file operations; no data collected or sent elsewhere.

The content script reads the page player's getVideoData() (via wrappedJSObject) to tell whether a live stream is on air, and getCurrentTime() only when the user clicks a clock in the download panel.

Changes in this version (CHANGES.md, 2026.12.15.1):
- The extension now has its own native messaging host, "Video and Audio Extractor Helper" ("io.github.noink.video_audio_extractor_helper", https://github.com/noInk/YTVADFIX-native, MPL 2.0, derived from andy-portmen/native-client 2.0.0). Its manifest allows only this add-on, and it has only fixed commands: version, spec, stat, dir, join, remove (media files only), ffmpeg (runs only an executable named ffmpeg*, without a shell), which-ffmpeg. No scripts, no exec of other programs. It also checks the add-on ID Firefox passes as argument, and runs FFmpeg only with arguments that read existing local audio/video files and write one new one (fixed option list, a few sound/picture filters only, no URLs or overwriting).
- native.js asks that host first; the general-purpose client "com.add0n.node" used so far is still supported as a fallback until the user installs the new host (sandboxed scripts or legacy commands, paths only as arguments, as before).
- The setup page (data/helper) downloads the host's release zip from github.com/noInk/YTVADFIX-native, found through api.github.com, only when the user clicks it.
- "Large files": parts are joined only into a file with a media extension, only after chrome.downloads.search confirms every part is complete, exists, has the same path and the expected size; a non-media name chosen in "Save as" cancels the download through Firefox.
- Options, FFmpeg commands: simple MP3 quality / AAC bitrate / loudnorm choices that write the same saved command strings; the raw commands moved under "Advanced".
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
