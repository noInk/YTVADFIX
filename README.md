# Video and Audio Extractor for YouTube

A Firefox extension that downloads YouTube videos and audio, merges them with FFmpeg and converts
audio to MP3/AAC. It is based on version 1.2.1 of **YouTube Video and Audio Downloader** by
**Feller** (in its package "(Dev Edt.)", on addons.mozilla.org "(WebEx)"), itself a WebExtension
rewrite of InBasic's add-on.

**Authorship.** The code up to version 1.2.1 is Feller's (and InBasic's, for the parts he kept)
and stays under the [Mozilla Public License 1.1](LICENSE) (see also [NOTICE](src/NOTICE)). The changes from 2026.12.5 use the same license: every one is listed in
[CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md). This project is not
affiliated with or endorsed by Feller or InBasic.

Project page: <https://noink.github.io/YTVADFIX/extractor.html>

## What it fixes

- Stream extraction for today's YouTube (InnerTube `visionos` / `ios_producer` clients, as in yt-dlp):
  no signature deciphering, no PO token.
- Download button in the current YouTube layout; formats labelled with codec, fps, HDR and size.
- Fast downloads: 10 MB `range` requests, 3 in parallel (requests without `range` are throttled).
- Audio/video merging through its own native host, the
  [Video and Audio Extractor Helper](https://github.com/noInk/YTVADFIX-native), which answers only this extension and
  runs only FFmpeg (the general-purpose native-client 1.x and 0.9.x still works), always with the best
  audio available (AAC 128k for MP4, Opus for WebM), without re-encoding; optional Opus for MP4 videos and .mkv output; MP3 and AAC conversion
  of audio-only downloads.
- Busy/progress state synced between the in-page panel and the toolbar popup; no duplicate downloads;
  cancel button.
- Quick Download of the audio only (M4A or Opus).
- Only part of a long video (option, off by default): for the video-only and audio formats (MP4/M4A
  and WebM), just the pieces that cover the chosen times are downloaded (from YouTube's index: sidx
  or Cues), then cut by FFmpeg without re-encoding.
- Optional mode for very large files: parts of up to 1-2 GB kept in memory, saved to disk one at a time
  and joined by Video and Audio Extractor Helper.
- Options in their own tab, in numbered steps, instead of inside the add-ons manager, where they
  could stay black after moving the window to another monitor; light, dark or automatic theme for
  the toolbar icon, the popup, the download panel and the options, or the original orange.
- Quick Download and the download panel only on video pages.
- The options check Video and Audio Extractor Helper (or the old native client) and the FFmpeg path
  (`ffmpeg -version`) on open and on Save, and say what is missing.
- "Always ask for download location": one dialog per download, opened after the first 10 MB with
  Video and Audio Extractor Helper.

## Install

- From [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/video-audio-extractor-youtube/):
  each version checked by Mozilla before it is published, updates delivered by addons.mozilla.org.
- From GitHub: get the signed `ytvadfix-<version>.xpi` from
  [Releases](https://github.com/noInk/YTVADFIX/releases/latest) and open it with Firefox. New
  versions and fixes come out here first; updates are delivered through [`updates.json`](updates.json).

Both have the same add-on ID: installing one replaces the other, and updates then come from where
it was installed. For merging and conversion, see the project page (Video and Audio Extractor Helper, FFmpeg path).

## Repository layout

```
src/              extension source (manifest.json is here)
docs/             project page, published with GitHub Pages (main branch, /docs folder)
  extractor.html  homepage_url of the extension
updates.json      Firefox update manifest (update_url of the extension)
CHANGES.md        description of modifications (MPL 1.1, section 3.3); also packed into the XPI
LICENSE           Mozilla Public License 1.1 (a copy is in src/LICENSE, inside the extension)
scripts/build.sh  builds dist/ytvadfix-<version>-unsigned.xpi
scripts/add-update.js  adds a signed release (with SHA-256) to updates.json
scripts/changes-section.sh  prints a version's section of CHANGES.md (the release notes)
scripts/unwrap-md.sh  joins wrapped lines, as GitHub release notes show every line break
tests/            Node.js tests (see tests/README.md)
.github/workflows/ci.yml  lint + tests + CHANGES.md section + unsigned XPI on every push
.github/workflows/release.yml  on request: signed file in signed/ -> Release + updates.json
.github/workflows/amo-listed.yml  on request: XPI for an AMO listing (no update_url, bare date)
artwork/          the icons' sources (make-icons.py) and all their variants
signed/           drop zone for the file signed by AMO; REVIEWER-NOTES.md, AMO-LISTING.md (AMO texts)
```

## Build and release

Requirements: `node`, `zip` and `unzip`.

1. Set the new version in `src/manifest.json`, date-based with a fourth number:
   `YYYY.M.D.N` (e.g. `2026.12.8.1`, then `2026.12.8.2` for a second release that day).
   The bare date (`2026.12.8`) is kept for the AMO listing.
   Add a section to `CHANGES.md`.
2. Build and check:
   ```sh
   ./scripts/build.sh
   npx addons-linter dist/ytvadfix-<version>-unsigned.xpi --self-hosted
   ```
3. Sign it on [addons.mozilla.org](https://addons.mozilla.org/developers/) → *Submit a New Version* →
   **On your own** (unlisted), with the text of `signed/REVIEWER-NOTES.md` in *Notes to Reviewer*
   (update its "Changes in …" paragraph). When the version is approved, download the signed file
   (AMO may name it `<slug>-<version>.zip`; it is the XPI).
4. **From the web interface:** upload the signed file into `signed/` and run the workflow
   **Actions → Release signed XPI** (see `signed/README.md`): it does steps 4 to 6 below.
   **Or by hand**, prepare the Release asset and `updates.json` from the signed file:
   ```sh
   node scripts/add-update.js path/to/signed-file.zip
   ```
   It refuses unsigned files and wrong add-on IDs, copies the file to
   `dist/ytvadfix-<version>.xpi` and adds the version to `updates.json` with its
   `update_link` and SHA-256 `update_hash` (Firefox rejects a download whose hash differs).
5. Create a GitHub Release with tag `v<version>` and attach `dist/ytvadfix-<version>.xpi`
   **exactly as produced** (any change to the file changes its hash).
6. Only after the Release is published, commit and push `updates.json`.
   Firefox installs only versions that are in `updates.json` **and** signed by Mozilla.

### A listing on addons.mozilla.org

GitHub releases come first. For a listing, run **Actions → AMO listing build** (on request only)
or `sh scripts/build.sh --listed`: it builds `dist/ytvadfix-<date>-listed-unsigned.xpi` from the
same code, without `update_url` (AMO refuses it for the add-ons it hosts and delivers their
updates itself) and with the **bare date** of the GitHub version (`2026.12.8.1` → `2026.12.8`).
AMO wants every version to be unique across its two channels: GitHub always has four numbers,
the listing three, so they never clash. Upload it on AMO with **On this site** under the same
add-on, with `signed/REVIEWER-NOTES.md` (its last line says what to change for a listing). Each date can be listed once; for a second listing built from the same day's code,
give another date in the workflow's field (or `LISTED_VERSION=YYYY.M.D`).
`scripts/add-update.js` refuses a bare-date version or a file without `update_url`, so the
listing build cannot end up in a GitHub release by mistake.

## Development

The extension has no build step: `src/` is what goes into the XPI. `npm test` runs the tests in
`tests/` (Node.js 22, no dependencies), `npm run lint` the same checks as addons.mozilla.org, and
`npm run build` the unsigned XPI. GitHub Actions (`.github/workflows/ci.yml`) runs all three on
every push and pull request and keeps the unsigned XPI as a downloadable artifact of the run.

## Credits

- Original extension, up to 1.2.1: **Feller** — [YouTube Video and Audio Downloader (WebEx)](https://addons.mozilla.org/firefox/addon/youtube_downloader_webx/), <https://technologyto.com/extractor.html>; itself a rewrite of **InBasic**'s add-on
- Changes after 1.2.1: **noInk**
- Stream client details: [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- FFmpeg integration: [FFmpeg](https://ffmpeg.org) through
  [Video and Audio Extractor Helper](https://github.com/noInk/YTVADFIX-native), derived from andy-portmen's
  [native-client](https://github.com/andy-portmen/native-client) (still supported)

Please report problems here, not to Feller or InBasic.
YouTube is a trademark of Google LLC; this project is not affiliated with or endorsed by YouTube or Google.
