## Highlights

- **Download only part of a long video**: set a start and an end, and only the pieces that cover them are downloaded, then cut by FFmpeg without re-encoding. Works with MP4, M4A and WebM (VP9, Opus). Off by default: Options › Misc.
- **Clocks to take the time from the player**, and an arrow that moves the download panel to the left, to reach the whole progress bar.
- **One progress on the Quick Download tile** when several downloads of the same video are running, instead of jumping between them.
- **AAC conversion at 256 kbps** by default (was 215).

**Only part of a video**

- Turn it on in the options: Misc, "Download only part of a video" (off by default).
- In the download panel, fill in "Only part:" with a start and an end as YouTube shows them under the player (e.g. 2:08:21 and 2:10:00) or in seconds, then click a format. You can also paste the player's "2:08:21 / 2:13:01", or a link from "Copy video URL at current time": its "t=7701" becomes 2:08:21. An empty start means from the beginning, an empty end means to the end. The file name ends with the times.
- Or use the clocks: pause the video where the part begins and click the clock next to the start, then where it ends and click the one next to the end.
- The arrow next to the panel's "X" moves the panel to the left half of the player and back. It lasts until the panel is closed, and what you typed stays.
- It works with the video-only and audio formats, MP4/M4A and WebM (VP9, AV1, Opus): YouTube serves them in pieces of a few seconds, with an index, so only the pieces that cover your times are downloaded. The 360p format with audio included has no index and is greyed out while a part is set.
- With FFmpeg the part is cut to your times while it is merged or converted, without re-encoding. MP4 files and audio alone start at the exact time; .webm and .mkv files start at the key frame before it (up to a few seconds earlier), with the audio from there too. Without FFmpeg the pieces are saved as they are, a few seconds longer, with a warning.

**One progress for every download of the video**

- With Quick Download and a format from the download panel running together (or two formats from the panel), the tile kept switching between their percentages. It now shows one progress for the downloads still downloading, weighted by their size, e.g. "47% · 2 downloads".
- When one of them has arrived while the others are still downloading, the tile shows "Merging…" or "Saving…" for a few seconds, then the percentage of the others. It shows "Merging…" or "Saving…" once all of them have arrived, and ends when the last one does, with the worst result: an error if one failed, "⚠ Saved" if one was saved with a warning, otherwise "✓ Done".
- "✕ Cancel" on the tile stops only the download that Quick Download started, and appears only while that one is downloading. Downloads started from the panel are cancelled from the panel, with their own "✕".
- Hover over the toolbar button to see each download with its own progress.

**AAC at 256 kbps**

- "Convert to AAC" now re-encodes at 256 kbps by default instead of 215. If you never changed the AAC Conversion command, the new value is used automatically; a command you changed is kept.

**Smaller changes**

- The popup, the download panel and the native client setup page now use the standard doctype, so Firefox no longer warns about "almost standards" mode. They look the same.
- `NOTICE`: removed the note about the old `LICENSE`, as it announced.

**Install:** download `ytvadfix-2026.12.13.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
