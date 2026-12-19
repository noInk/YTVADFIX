## Highlights

- **Fixed: "The download link has expired and could not be renewed (renewed 3 times already)"** a few seconds after a download started, most often with *Only a part* or a long video. YouTube sometimes gives a link that refuses everything past a point of the file; the extension renewed it three times, but each time got the same refused link back. Now every renewal asks YouTube again, and a link that comes back unchanged is not used.
- **Clearer message**: if YouTube keeps refusing, the error says so (*YouTube refused the download link (HTTP 403) and a new one did not help…; try again in a few minutes*) instead of speaking of an expired link.
- **Better diagnostics**: *Copy diagnostics* says why each link was renewed, e.g. *link renewed itag 140 after HTTP 403 at 20.0 MB*.
- **Private windows**: if a download started from a private window keeps being refused, the message suggests closing that window, opening a new one and trying again; *Copy diagnostics* marks those downloads with *private window*.

Nothing changes in the Video and Audio Extractor Helper (still 1.0.0) or in the settings.

**Install:** download `ytvadfix-2026.12.19.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. The same code follows on [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/video-audio-extractor-youtube/) as 2026.12.19, once Mozilla has reviewed it. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
