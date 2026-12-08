# Notes to Reviewer (AMO)

Text for the **Notes to Reviewer** field when submitting a new version on addons.mozilla.org
(On your own, or On this site for a listing). Copy the block below; update the last paragraph,
"Changes in …", with the version's main changes from `CHANGES.md`, and the rest if permissions
or behaviour change. The Release workflow does not remove this file.

```
Unofficial maintenance build of "YouTube Video and Audio Downloader (Dev Edt.)" 1.2.1 by Feller (MPL 1.1), with its own ID and name. Self-distributed (unlisted), updates via update_url on GitHub (https://github.com/noInk/YTVADFIX). Source is not minified, transpiled or bundled; there is no build step (the XPI is a zip of src/ plus CHANGES.md, required by the MPL). Every change from the original is listed in CHANGES.md. The repository runs addons-linter and Node.js tests on every push (GitHub Actions).

Permissions:
- youtube.com, m.youtube.com, googlevideo.com, activeTab: read the formats of the video on the page the user is on and download its streams.
- webRequest/webRequestBlocking: one onBeforeSendHeaders listener, limited to https://www.youtube.com/youtubei/v1/player* (YouTube's player API). It acts only on requests made by the extension itself, marked with an internal header (X-Iaextractor-Ua): it removes that header and the browser's Cookie, Referer, Origin and User-Agent, and sets the User-Agent of the emulated client and Origin https://www.youtube.com (same approach as yt-dlp). Other requests are not touched.
- nativeMessaging (com.add0n.node, andy-portmen/native-client): optional, only to run FFmpeg for merging video+audio / converting audio chosen by the user, to join downloaded parts of large files, and to check the FFmpeg path. The check asks the native client for the environment variables and path separator, checks that the given path exists and is a file (stat), then runs "<path> -version" and reads the version line. "Find FFmpeg" applies the same check to a fixed list of standard install locations (e.g. %LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe, /opt/homebrew/bin/ffmpeg, /usr/bin/ffmpeg), then to the results of "where ffmpeg" / "which ffmpeg"; no folder is listed or searched. It runs only when the user clicks it, and the first working path is saved.
- downloads, notifications, storage: saving files, completion/error notices, settings.

The YouTube extractor (data/inject/youtbe-dl/youtube.js) is also loaded in the background page, only to re-read a download link that expired during a long download. The content script reads the page player's getVideoData() (via wrappedJSObject) only to tell whether a live stream is still on air. "Copy diagnostics" in the options only writes a report to the clipboard when clicked; nothing is sent anywhere. No data is collected or sent anywhere except YouTube (to read/download the video the user chose) and the local native client.

Changes in 2026.12.8.1: the add-on no longer downloads an FFmpeg binary (the old 2020 build). "How to install FFmpeg" opens https://ffmpeg.org/download.html; "Find FFmpeg" works as described above, and nothing is downloaded or changed on the computer. The results of the checks are stored in the add-on's storage, so they are not repeated each time the options open. "Reset…" restores the default settings.
```

For a listing (On this site), replace "Self-distributed (unlisted), updates via update_url on
GitHub" with "Listed version of the build distributed on GitHub; this file has no update_url".
