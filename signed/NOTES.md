## Highlights

- **File names keep the title's characters**: only those that cannot be in a file name become `_`: `\ / : * ? " < > |` (forbidden on Windows), `%` (refused by Firefox) and control characters. Everything else stays as in the title: *Song (Official Video) [4K]* is now saved as it is, instead of *Song _Official Video_ _4K_*. Invisible direction marks, which can hide a file's real extension, are left out.
- **New option, Full-width look-alikes in file names**: instead of `_`, the forbidden characters get an allowed look-alike: *Song | Live: Part 2?* is saved as *Song ｜ Live： Part 2？*. They look the same but are different characters. **The option is off by default**: to use it, turn it on at the top of *3 · Saving Options* in the options and click *Save*.
- **Fixed: titles with a no-break space could not be downloaded**: Firefox refuses no-break spaces and some invisible characters in file names, and they are common in titles (e.g. French *Titre : …*). They now become a plain space, or are left out.
- **Fixed: "Concert - PART 2" became "Concert 2"**: the merged or converted file lost *- PART*, *- DASH_V* or *- DASH_A* when the title itself held them. Only the marker at the end of the name is removed now.
- **FAQ**: new entry [Why are some characters of the title replaced with underscores or look-alikes?](https://noink.github.io/YTVADFIX/extractor.html#characters)

Nothing else changes from 2026.12.22.1.

**Install:** download `ytvadfix-2026.12.23.1.xpi` below and open it in Firefox. Already installed: Firefox updates it by itself within a day, or right away with *Check for Updates* in about:addons. Full history: [CHANGES.md](https://github.com/noInk/YTVADFIX/blob/main/CHANGES.md#202612231--december-2026).
