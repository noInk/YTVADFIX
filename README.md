# YouTube Video and Audio Downloader (Fix 2026)

Unofficial maintenance build of **YouTube Video and Audio Downloader (Dev Edt.)** 1.2.1 for Firefox,
by **Feller**, who keeps all rights to the original work. Distributed under the
[Mozilla Public License 1.1](LICENSE); every change is listed in [CHANGES.md](CHANGES.md).

> *Unofficial maintenance build: restores YouTube downloads, video/audio merging with FFmpeg and
> MP3/AAC conversion. All rights to the original extension remain with Feller.*

Project page: <https://noink.github.io/YTVADFIX/extractor.html>

## What it fixes

- Stream extraction for today's YouTube (InnerTube `visionos` / `ios_producer` clients, as in yt-dlp):
  no signature deciphering, no PO token.
- Download button in the current YouTube layout; formats labelled with codec, fps, HDR and size.
- Fast downloads: 10 MB `range` requests, 3 in parallel (requests without `range` are throttled).
- Audio/video merging with native-client 1.x and 0.9.x, always with the best audio available (AAC 128k for MP4,
  Opus for WebM), without re-encoding; optional Opus for MP4 videos and .mkv output; MP3 and AAC conversion
  of audio-only downloads.
- Busy/progress state synced between the in-page panel and the toolbar popup; no duplicate downloads;
  cancel button.
- Quick Download of the audio only (M4A or Opus).
- Optional mode for very large files: parts of up to 1-2 GB kept in memory, saved to disk one at a time
  and joined by the native client.
- Options in their own tab, in numbered steps, with a light/dark/automatic theme; Quick Download and the
  download panel only on video pages.
- The options check the native client (version, 1.x or older) and the FFmpeg path (`ffmpeg -version`)
  on open and on Save, and say what is missing.
- "Always ask for download location": one dialog per download, opened after the first 10 MB with
  native-client 1.x.

## Install

Get the signed `ytvadfix-<version>.xpi` from [Releases](https://github.com/noInk/YTVADFIX/releases/latest)
and open it with Firefox. Updates are delivered through [`updates.json`](updates.json).
For merging and conversion, see the project page (native client, extension ID, FFmpeg path).

## Repository layout

```
src/              extension source (manifest.json is here)
docs/             project page, published with GitHub Pages (main branch, /docs folder)
  extractor.html  homepage_url of the extension
updates.json      Firefox update manifest (update_url of the extension)
CHANGES.md        description of modifications (MPL 1.1, section 3.3); also packed into the XPI
LICENSE           Mozilla Public License 1.1 (from the original extension)
scripts/build.sh  builds dist/ytvadfix-<version>-unsigned.xpi
scripts/add-update.js  adds a signed release (with SHA-256) to updates.json
tests/            Node.js tests (see tests/README.md)
.github/workflows/ci.yml  lint + tests + unsigned XPI on every push
.github/workflows/release.yml  on request: signed file in signed/ -> Release + updates.json
signed/           drop zone for the file signed by AMO
```

## Build and release

Requirements: `node`, `zip` and `unzip`.

1. Set the new version in `src/manifest.json`, date-based: `YYYY.M.D` (e.g. `2026.12.18`),
   add a fourth number for a second release on the same day (`2026.12.18.1`).
   Add a section to `CHANGES.md`.
2. Build and check:
   ```sh
   ./scripts/build.sh
   npx addons-linter dist/ytvadfix-<version>-unsigned.xpi --self-hosted
   ```
3. Sign it on [addons.mozilla.org](https://addons.mozilla.org/developers/) → *Submit a New Version* →
   **On your own** (unlisted). When the version is approved, download the signed file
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

`sh scripts/build.sh --listed` builds `dist/ytvadfix-<version>-listed-unsigned.xpi`: the same
extension without `update_url`, which AMO refuses for the add-ons it hosts (it delivers their
updates itself). Upload it on AMO with **On this site** (listed) under the same add-on: the
same ID can have listed and self-distributed versions, each with its own version number.
The CI builds it and lints it as AMO does (without `--self-hosted`).

The repository must be **public** for `updates.json` (raw.githubusercontent.com) and GitHub Pages to work.

### GitHub Pages

Settings → Pages → *Deploy from a branch* → `main` / `docs`. The page is then served at
`https://noink.github.io/YTVADFIX/extractor.html`, the extension's `homepage_url`.

## Development

The extension has no build step: `src/` is what goes into the XPI. `npm test` runs the tests in
`tests/` (Node.js 22, no dependencies), `npm run lint` the same checks as addons.mozilla.org, and
`npm run build` the unsigned XPI. GitHub Actions (`.github/workflows/ci.yml`) runs all three on
every push and pull request and keeps the unsigned XPI as a downloadable artifact of the run.

## Credits

- Original extension: **Feller** — <https://technologyto.com/extractor.html>
- Stream client details: [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- FFmpeg integration: [native-client](https://github.com/andy-portmen/native-client), [FFmpeg](https://ffmpeg.org)

Please report problems with this build here, not to the original developer.
YouTube is a trademark of Google LLC; this project is not affiliated with or endorsed by YouTube or Google.
