## Highlights

- **Its own helper program**: the [Video and Audio Extractor Helper](https://github.com/noInk/YTVADFIX-native) replaces the general-purpose native client for merging, conversion and large files. It answers only this extension, so there is no extension ID to add to a list any more, and it can only run FFmpeg and a few file operations the extension needs. It installs without administrator rights.
- **Nothing breaks meanwhile**: if you already use the old native client (`com.add0n.node`), it keeps working until you install the Video and Audio Extractor Helper; from then on the Helper is used by itself.
- **Safer FFmpeg commands**: with the Helper, a command may only read the downloaded audio/video files and write one new file, with simple sound and picture filters at most (`-af volume`, `loudnorm`, `atempo`…, `-vf scale`, `crop`, `fps`…). Other files, URLs, other filters and overwriting are refused. The Helper also checks which add-on started it and answers no other.
- **Simpler FFmpeg options**: in *4 · FFmpeg Commands* you pick the MP3 quality (VBR V0 as before, V2, or CBR 320/192/128 kbps), the AAC bitrate (256 kbps as before, 192, 160 or 128) and, if you want, *Even out the volume (loudnorm)*. The commands themselves are under *Advanced*; one you changed by hand is kept.
- **Large files, checked**: the parts are joined only into a file with a video or audio extension, and only after Firefox's downloads list confirms that every part is complete, in place and of the right size. With *Always ask for download location*, a name typed without a video/audio extension stops the download after its first 10 MB, with a message, instead of failing at the end.
- **6 · About** lists what changed from the original and links to the project page, Firefox Add-ons, CHANGES.md, the source and the Helper.

**How to switch to the Helper**

1. Open the options, step *1 · FFmpeg Integration*, and click *Install* next to *Install Video and Audio Extractor Helper*. The setup page downloads the package for your system from the [Helper's releases](https://github.com/noInk/YTVADFIX-native/releases/latest).
2. Extract it and run `install.bat` (Windows) or `./install.sh` (Linux, macOS), then restart Firefox.
3. The options now say "✓ Video and Audio Extractor Helper 1.0.0 found". The old native client can be removed with its own uninstaller, if no other add-on uses it.

**What the Helper can do**

- Run FFmpeg, and only FFmpeg (a program named `ffmpeg…`), without a shell, within the limits above.
- List the names in the download folder that contain the new file's name, so that a merged file does not overwrite another one; it no longer sends back the whole folder.
- Check that the FFmpeg path exists, list the FFmpeg files on the PATH for *Find FFmpeg*, join the parts of large downloads and delete the downloaded media files after merging.

**Install:** download `ytvadfix-2026.12.15.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. The same code follows on [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/video-audio-extractor-youtube/) as 2026.12.15, once Mozilla has reviewed it. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
