## Highlights

- **Updates no longer break an open YouTube page**: after an update, the download panel left open stayed on *Starting…*; the old panel and button are now replaced by working ones. An update that arrives during a download waits for it to finish. An update closes the open panels, so times set in *Only part* must be set again.

Fixes in *Options › 3 · Saving Options*:

- **Titles keep their ending**: a title that ends with "-" and digits ("Concert-2024") no longer loses them in merged and converted files, and "-1" is added only when a file with exactly that name is already there.
- **No more "undefined" in file names**: with *[video_resolution]* and *[audio_bitrate]* in the pattern, a merged video gets both (e.g. *Title 1080p 128.mp4*); a detail a file does not have, or that YouTube does not give (*[published_date]*), is left out with the space or "-" before it.
- **The pattern works as expected**: every token is replaced, not only the first; an empty pattern means *[file_name]*; the *Insert…* menu can insert any token, also *[file_name]* or the same one twice, with " - " in between (e.g. *[file_name] - [author]*); the extension is fixed after the field and always comes last.
- **"Save merged and converted files in"** (new name: conversions and cut parts go there too) is cleaned like the FFmpeg path and checked when you save: a relative path, a missing folder or a file is pointed out right away, not after the whole download.
- **New tokens**: *[format]* (the codecs, e.g. *VP9-Opus*), *[duration]* (*2h08m21s*), *[part]* (the times of *Only a part*, where you want them) and *[download_date]*. *[published_date]* is now the day only (*2024-05-01*) and is left out when YouTube gives none, instead of *NA*. The *Insert…* menu is grouped, and *Clear* brings the pattern back to *[file_name]*.
- **"Always ask for download location"**: merged and converted files go to the folder you choose in the dialog, with the name you type there, also when "Save merged and converted files in" is set.
- *Copy diagnostics* now includes the file-name pattern.
- A short note in the step explains how names and folder are chosen, and a [new FAQ](https://noink.github.io/YTVADFIX/extractor.html#names) lists every detail with an example.

**Install:** download `ytvadfix-2026.12.21.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. The same code follows on [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/video-audio-extractor-youtube/) as 2026.12.21, once Mozilla has reviewed it. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
