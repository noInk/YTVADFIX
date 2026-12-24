## Highlights

- **Characters from the title**: in *3 · Saving Options*, below the file-name pattern, a menu now chooses what happens to the title and the channel name in file names:
  - *As in the title* (default): only the characters that cannot be in a file name become `_`.
  - *Full-width look-alikes*: those characters get an allowed look-alike, e.g. *Example ｜ Live： Part 2？ (Test) 🎵* (this was the checkbox of 2026.12.23.1: if you turned it on, it stays on).
  - **New: Letters, digits and spaces only**: punctuation, brackets, symbols and emoji go, e.g. *Example | Live: Part 2? (Test) 🎵* is saved as *Example Live Part 2 Test*. Letters of any language and their accents stay.

  The text you write in the pattern and the other details (dates, resolution, codecs) never change. *Which characters, and what changes?* below the menu explains only the choice you pick.
- **Save merged and converted files in** now shows where those files go: empty, a grey *Firefox's download folder*; with *Always ask for download location*, *The folder chosen in the "Save as" dialog*, and a folder typed there is struck through, since the dialog's folder is used.
- **How are the names and the folder chosen?** is much shorter, in two parts (names, folder), lists all the extensions a file can get (.mp4, .webm, .mkv, .m4a, .opus, .mp3) and links to the FAQ for the rest.
- **Fixed**: in Firefox an empty line stood below *Save merged and converted files in*.
- **FAQ**: [Why are some characters of the title replaced with underscores or look-alikes?](https://noink.github.io/YTVADFIX/extractor.html#characters) shows the three choices side by side.

Nothing else changes from 2026.12.23.1.

**Install:** download `ytvadfix-2026.12.24.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md#202612241--december-2026).
