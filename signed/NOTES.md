## Highlights

- **Node.js on the Helper setup page**: *Check Connection* now also shows the Node.js the Video and Audio Extractor Helper runs with, e.g. *Video and Audio Extractor Helper 1.0.1 found (Node.js 26.15.1)*.
- **Warning for an old Node.js 26**: Node.js 26 before 26.15.1 has a critical flaw in `JSON.parse`. If the Helper runs with one, the page says so: update Node.js, or, if the installer downloaded it, run the installer of the latest Helper again ([Helper 1.0.1](https://github.com/noInk/YTVADFIX-native/releases/latest) installs 26.15.1). Node.js 22 and 24 are not affected.

- **Fixed: the options kept showing the old Helper version** (e.g. *1.0.0 found*) after installing a new one, until *Check again*. Now *Check Connection* on the setup page updates the options too, and says what changed (e.g. *Node.js 26.15.0 → 26.15.1*, after updating Node.js by hand); the options also ask again the first time they are opened after an update of the extension. Never in the background.
- **Options › 1 shows the Node.js too**, in the tooltip of the Helper's *Installed* button (*Node.js 26.15.1*); the line becomes a warning only for a Node.js with a known flaw. *Copy diagnostics* includes it.

- **Old FFmpeg pointed out**: an FFmpeg more than two years old (by the copyright year it prints, e.g. *4.3.1* from 2020) shows *FFmpeg 4.3.1 found, but it is from 2020…* in Options › 1, with *How to install FFmpeg* to get a current one. It still works meanwhile, and a current FFmpeg will be pointed out by itself once it gets old. A build that does not print its year stays *found*, and the tooltip of *Installed* says its age is unknown.
- **Fewer checks**: after an update of the extension, the first opening of the options checks FFmpeg again too, once. A warning about something that still works (old FFmpeg, old Node.js) is then kept like a passed check: no new check at every opening or tab switch, only with *Check again*, *Find FFmpeg* or *Check Connection*.

Nothing else changes from 2026.12.21.1. This version is on GitHub only; the next one on Firefox Add-ons will include it.

**Install:** download `ytvadfix-2026.12.21.2.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md).
