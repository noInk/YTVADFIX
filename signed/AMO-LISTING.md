# AMO listing texts

Texts for the add-on's listing on addons.mozilla.org (Edit Product Page). The summary is plain
text, at most 250 characters, and matches the manifest's `description`; the description is
Markdown as AMO supports it (bold, italic, `code`, links, lists, blockquotes; no headings, no HTML).
Copy each block as it is.

Other fields: categories *Download Management* and *Photos, Music & Videos*; support site
https://github.com/noInk/YTVADFIX/issues; homepage https://noink.github.io/YTVADFIX/extractor.html;
license: custom, the text of `LICENSE` (MPL 1.1); no privacy policy (no data is collected);
compatible with Firefox for desktop only (Video and Audio Extractor Helper and FFmpeg do not exist on Android).

## Icon and screenshots

Icon: `artwork/icons/light/128.png` (grey "y", orange "E"; the listing page is light).
Screenshots, 1280×800 as AMO recommends, in `artwork/amo/`, in this order, with these captions:

1. `1-download-panel.png`: Download panel on a YouTube video, in the light and dark themes: every format with its codec and size, and the progress of each download.
2. `2-toolbar-popup.png`: Quick Download in the toolbar popup, light and dark: from start to finish, with warnings, cancel and errors.
3. `3-original-orange.png`: The original orange look of the popup and the panel, kept as an option (Options → 5 · Misc).
4. `4-options.png`: Options in numbered steps: Video and Audio Extractor Helper and FFmpeg are checked for you.
5. `5-toolbar-button.png`: The toolbar button counts running downloads and shows how they ended.

## Tags

Chosen from AMO's predefined list: `youtube`, `video downloader`, `download`, `mp3`, `music`
(not `video converter`: only audio is converted, and merging does not re-encode).

## Developer Comments

Markdown as in the description.

```
**Before you start**: downloads of formats that already contain video and audio, and of audio-only files, work right away. Merging high resolutions with their audio and converting to MP3/AAC need the free Video and Audio Extractor Helper and FFmpeg on your computer: the options (step 1) check both, say what is missing and download Video and Audio Extractor Helper for you.

**Something not working?** Open the options, go to *6 · About*, click *Copy diagnostics* and paste the text in a new issue on GitHub (https://github.com/noInk/YTVADFIX/issues). The report contains no video titles or IDs, and your user name is hidden in file paths. Please do not use reviews for bug reports.

**When YouTube changes something**, downloads can stop working for a while. Fixes come out on GitHub first and then here.

**Also on GitHub**: the same extension (same ID), updated from GitHub, with every change listed in CHANGES.md. Use one source: installing this listing over a GitHub copy replaces it, and from then on updates come from here.
```

## Version Notes

Public notes of each listed version (Version Notes on AMO, Markdown as in the description). For the first listed
version, a summary of what changed from the original 1.2.1; for the next ones, the sections of
CHANGES.md released since the previous listing, in short.

### 2026.12.14 (same code as 2026.12.13.1 on GitHub)

```
Same code as 2026.12.13.1 on [GitHub](https://github.com/noInk/YTVADFIX/releases/tag/v2026.12.13.1).

- **Download only part of a long video** (Options › Misc, off by default): set a start and an end in the download panel, as YouTube shows them (e.g. 2:08:21), or paste a link with "t=". Only the pieces that cover them are downloaded, then FFmpeg cuts them without re-encoding. Works with the video-only and audio formats, MP4, M4A and WebM (VP9, Opus).
- **Clocks** next to the two times take them from the player: pause where the part begins, click; then where it ends, click.
- **An arrow** next to the panel's X moves the panel to the left half of the player, to reach the rest of the progress bar. Both the position and what you typed last until the panel is closed.
- **One progress on the Quick Download tile** when several downloads of the same video are running, instead of jumping between them. "✕ Cancel" stops only the Quick Download.
- **AAC conversion at 256 kbps** by default (was 215). A command you changed is kept.

Every change is listed in [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
```

### 2026.12.12 (first listed version, same code as 2026.12.11.1 on GitHub)

```
**First version on addons.mozilla.org.** It is the same code as 2026.12.11.1, released on [GitHub](https://github.com/noInk/YTVADFIX), where the extension has been maintained since December 2026.

Compared with *YouTube Video and Audio Downloader* 1.2.1, on which it is based:

- **YouTube downloads work again**, through YouTube's current player API.
- **Video and audio merged with FFmpeg**: video-only and audio-only files are combined with the best audio available, as .mp4, .webm or .mkv, without re-encoding; audio can be converted to MP3 or AAC.
- **No FFmpeg download**: the options check the native client and FFmpeg, and *Find FFmpeg* looks for an existing installation.
- **Reliable downloads**: failed parts are fetched again, cut connections resume, expired YouTube links are renewed without starting over.
- **Live streams and progress**: live streams on air are recognized; the toolbar button counts running downloads and shows how they ended.
- **Options in numbered steps**, with a light, dark or automatic theme, or the original orange look.
- **Own name, icon and add-on ID**, so it is never mistaken for the original.

Every change is listed in [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
```

## Summary for the version distributed from GitHub (unlisted)

For the add-on's page on AMO while it is only self-distributed. The add-on is the same for both
channels (same ID), so when it gets a listing, replace it with the summary below.

```
Download YouTube videos and audio in every format; with FFmpeg, merges high-resolution video with the best audio and converts audio to MP3/AAC. Distributed and updated via GitHub. Based on YouTube Video and Audio Downloader 1.2.1 by Feller.
```

## Summary (listing)

```
Download YouTube videos and audio in every available format. With FFmpeg, it merges high-resolution video with the best audio and converts audio to MP3 or AAC. Based on YouTube Video and Audio Downloader 1.2.1 by Feller.
```

## Description

```
Download YouTube videos and audio in every format YouTube offers, from a button on the video page or from the toolbar.

**Features**

- **Every format, clearly labelled**: codec (H.264, VP9, AV1), frame rate, HDR and size, so formats that look alike are easy to tell apart.
- **Video and audio merged**: high resolutions come from YouTube as separate video and audio; with FFmpeg installed they are combined into one file automatically, with the best audio available, as .mp4, .webm or .mkv. Nothing is re-encoded.
- **MP3 and AAC**: audio-only downloads are kept as they are (lossless) or converted to MP3 or AAC (.m4a). *Quick Download* in the toolbar can fetch just the audio.
- **Reliable downloads**: files are fetched in parts; a part that fails is fetched again from where it stopped, and an expired YouTube link is renewed without starting over.
- **Progress you can follow**: the toolbar button shows how many downloads are running (hover over it for their progress), and a download keeps going even if YouTube moves on to the next video.
- **Big files, low memory**: an optional mode saves very large downloads (e.g. 4K) in parts and joins them at the end.
- **Settings step by step**: the options open in their own tab, check Video and Audio Extractor Helper and FFmpeg for you and say what is missing. Light, dark or automatic theme, also for the popup, the download panel and the toolbar icon, or the original orange look.

**What you need**

Formats that already contain video and audio (usually up to 360p) and audio-only files download right away. For higher resolutions merged with their audio, and for MP3/AAC conversion, two free programs are needed on your computer:

1. the **Video and Audio Extractor Helper** (https://github.com/noInk/YTVADFIX-native), a small open-source program made for this extension only: it lets it run FFmpeg, and nothing else, and join the parts of large files. The options download it for you; no administrator rights are needed. (The general-purpose native client by andy-portmen, used by the earlier versions, still works.)
2. **FFmpeg** (https://ffmpeg.org/download.html): install a build for your system, then click *Find FFmpeg* in the options.

The project page explains every step: https://noink.github.io/YTVADFIX/extractor.html

**Privacy**

The extension collects no data. It talks only to YouTube, to read and download the video you choose, and to Video and Audio Extractor Helper on your computer. *Copy diagnostics* in the options writes a report to your clipboard only when you click it; nothing is sent anywhere.

**Permissions**

- *youtube.com, googlevideo.com*: read the formats of the video you are watching and download them.
- *Exchange messages with programs other than Firefox*: Video and Audio Extractor Helper, for merging and converting files with FFmpeg.
- *Download files*, *notifications*: save the files and say when a download ends or fails.

**Credits**

Based on version 1.2.1 of *YouTube Video and Audio Downloader* by Feller, itself a rewrite of InBasic's add-on; their code stays under the Mozilla Public License 1.1. The changes from 2026.12.5 use the same license: every one is listed in CHANGES.md (https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md). This extension is not affiliated with or endorsed by Feller, InBasic, YouTube or Google. YouTube is a trademark of Google LLC.

Please report problems on GitHub (https://github.com/noInk/YTVADFIX/issues), not to Feller, and add the text of *Copy diagnostics* (Options → 6 · About).

Download only content you have the right to download.
```
