# AMO listing texts

Texts for the add-on's listing on addons.mozilla.org (Edit Product Page). The summary is plain
text, at most 250 characters, and matches the manifest's `description`; the description is
Markdown as AMO supports it (bold, italic, `code`, links, lists, blockquotes; no headings, no HTML).
Copy each block as it is.

Other fields: categories *Download Management* and *Photos, Music & Videos*; support site
https://github.com/noInk/YTVADFIX/issues; homepage https://noink.github.io/YTVADFIX/extractor.html;
license: custom, the text of `LICENSE` (MPL 1.1); no privacy policy (no data is collected);
compatible with Firefox for desktop only (the native client and FFmpeg do not exist on Android).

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
- **Settings step by step**: the options open in their own tab, check the native client and FFmpeg for you and say what is missing. Light, dark or automatic theme, also for the popup, the download panel and the toolbar icon, or the original orange look.

**What you need**

Formats that already contain video and audio (usually up to 360p) and audio-only files download right away. For higher resolutions merged with their audio, and for MP3/AAC conversion, two free programs are needed on your computer:

1. the **native client** (https://github.com/andy-portmen/native-client), a small helper that lets the extension run FFmpeg and join the parts of large files; the options show how to install it and how to allow this extension's ID;
2. **FFmpeg** (https://ffmpeg.org/download.html): install a build for your system, then click *Find FFmpeg* in the options.

The project page explains every step: https://noink.github.io/YTVADFIX/extractor.html

**Privacy**

The extension collects no data. It talks only to YouTube, to read and download the video you choose, and to the native client on your computer. *Copy diagnostics* in the options writes a report to your clipboard only when you click it; nothing is sent anywhere.

**Permissions**

- *youtube.com, googlevideo.com*: read the formats of the video you are watching and download them.
- *Exchange messages with programs other than Firefox*: the native client, for merging and converting files with FFmpeg.
- *Download files*, *notifications*: save the files and say when a download ends or fails.

**Credits**

Based on version 1.2.1 of *YouTube Video and Audio Downloader* by Feller, itself a rewrite of InBasic's add-on; their code stays under the Mozilla Public License 1.1. The changes after 1.2.1 are by noInk and are not Feller's work; every one is listed in CHANGES.md (https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md). This extension is not affiliated with or endorsed by Feller, InBasic, YouTube or Google. YouTube is a trademark of Google LLC.

Please report problems on GitHub (https://github.com/noInk/YTVADFIX/issues), not to Feller, and add the text of *Copy diagnostics* (Options → 6 · About).

Download only content you have the right to download.
```
