# Tests

Plain Node.js (22 or later), no dependencies: `npm test` or `node --test tests/*.test.mjs`.

The extension's scripts from `src/` run in a fresh context per test, with the WebExtension APIs they
use replaced by small fakes (`lib.mjs`): the download manager writes into a temporary folder,
googlevideo is a fake server whose byte at each offset is known (so a file can be checked byte by
byte), and the native hosts are re-implemented in `fakehost.mjs`: the extension's own host
(`io.github.noink.video_audio_extractor_helper`, [Video and Audio Extractor Helper](https://github.com/noInk/YTVADFIX-native)) and the
old native client (`com.add0n.node`).

**Nothing in the tests goes to YouTube or anywhere else.** The addresses in them, such as
`https://www.youtube.com/watch?v=LIVEvideo01` or `https://r1.googlevideo.com/videoplayback?…`, are
only text given to fake pages and to the fake server; no test opens them. Opened in a browser they
are ordinary links: `dQw4w9WgXcQ` is a real public video, `LIVEvideo01` does not exist.

| File | Covers |
| --- | --- |
| `download.test.mjs` | ranges in memory and in parts ("Large files"), "Save as" (one dialog, early with the native host), cancel and cleanup, retries, resume of a cut connection, stalled connections, expired links renewed, 404/503 |
| `background.test.mjs` | merging and the file's container (.mp4, .webm, .mkv), warnings (no FFmpeg, no audio), post processing, the download panel on live streams and non-video pages, one renewal request for video and audio, diagnostics |
| `audio.test.mjs` | which audio is merged with a video-only format |
| `live.test.mjs` | live stream detection from the page's player |
| `range.test.mjs` | parts of a video: the MP4 index (sidx), the WebM Cues, the fragments picked and downloaded |
| `native.test.mjs` | which native host is used (the extension's own, the old client 1.x or 0.9.x, none, one installed or removed meanwhile) and what each command sends |

`native.test.mjs` can also run the real host: clone YTVADFIX-native and set
`EXTRACTOR_HELPER=<its src/host.js>`; the host is then started once per message, as Firefox does,
and runs the FFmpeg found on the PATH.

Not covered here (they need a browser and were checked by hand): the look of the popup, panel and
options pages, and the real YouTube (and FFmpeg, unless the real host is used as above).
