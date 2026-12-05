# YouTube Video and Audio Downloader (Fix 2026)

Unofficial maintenance build of **YouTube Video and Audio Downloader (Dev Edt.)** 1.2.1 for Firefox,
by **Feller**, who keeps all rights to the original work. Distributed under the
[Mozilla Public License 1.1](LICENSE); every change is listed in [CHANGES.md](CHANGES.md).

> *Build non ufficiale di manutenzione: ripristina i download da YouTube, l'unione video/audio con
> FFmpeg e la conversione MP3/AAC. Tutti i diritti dell'estensione originale restano a Feller.*

Project page: <https://noink.github.io/YTVADFIX/extractor.html>

## What it fixes

- Stream extraction for today's YouTube (InnerTube `visionos` / `ios_producer` clients, as in yt-dlp):
  no signature deciphering, no PO token.
- Download button in the current YouTube layout; formats labelled with codec, fps, HDR and size.
- Fast downloads: 10 MB `range` requests, 3 in parallel (requests without `range` are throttled).
- Audio/video merging with native-client 1.x and 0.9.x; MP3 and AAC conversion of audio-only downloads.
- Busy/progress state synced between the in-page panel and the toolbar popup; no duplicate downloads;
  cancel button.
- Quick Download of the audio only (M4A or Opus).
- Optional mode for very large files: parts of up to 1-2 GB kept in memory, saved to disk one at a time
  and joined by the native client.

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
```

## Build and release

Requirements: `node` (to read the version) and `zip`.

1. Set the new version in `src/manifest.json`, date-based: `YYYY.M.D` (e.g. `2026.12.18`),
   add a fourth number for a second release on the same day (`2026.12.18.1`).
   Add a section to `CHANGES.md`.
2. Build and check:
   ```sh
   ./scripts/build.sh
   npx addons-linter dist/ytvadfix-<version>-unsigned.xpi --self-hosted
   ```
3. Sign it on [addons.mozilla.org](https://addons.mozilla.org/developers/) → *Submit a New Version* →
   **On your own** (unlisted). Download the signed file.
4. Create a GitHub Release with tag `v<version>` and attach the signed file as
   `ytvadfix-<version>.xpi`.
5. Add the version to `updates.json` and push:
   ```json
   {
     "version": "<version>",
     "update_link": "https://github.com/noInk/YTVADFIX/releases/download/v<version>/ytvadfix-<version>.xpi"
   }
   ```
   Firefox installs only versions that are in `updates.json` **and** signed by Mozilla.

The repository must be **public** for `updates.json` (raw.githubusercontent.com) and GitHub Pages to work.

### GitHub Pages

Settings → Pages → *Deploy from a branch* → `main` / `docs`. The page is then served at
`https://noink.github.io/YTVADFIX/extractor.html`, the extension's `homepage_url`.

## Credits

- Original extension: **Feller** — <https://technologyto.com/extractor.html>
- Stream client details: [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- FFmpeg integration: [native-client](https://github.com/andy-portmen/native-client), [FFmpeg](https://ffmpeg.org)

Please report problems with this build here, not to the original developer.
YouTube is a trademark of Google LLC; this project is not affiliated with or endorsed by YouTube or Google.
