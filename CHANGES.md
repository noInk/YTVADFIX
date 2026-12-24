# Video and Audio Extractor for YouTube

Based on **YouTube Video and Audio Downloader** version 1.2.1 by **Feller** ("(Dev Edt.)" in its
package, "(WebEx)" on addons.mozilla.org; add-on ID `{f73df109-8fb4-453e-8373-f59e61ca4da3}`),
itself a rewrite of InBasic's add-on. Their code is covered by the Mozilla Public License 1.1
(`LICENSE`). This file is the "Description of Modifications" that the license asks for (MPL 1.1,
section 3.3): the changes below, from 2026.12.5, use the same license. This project is not
affiliated with or endorsed by Feller or InBasic.

It uses its own add-on ID `{0db10920-c0eb-4351-9011-72d858fb35c2}`, so it does not conflict with
the original. Until version 2026.12.8.1 it was called "YouTube Video and Audio Downloader (Fix 2026)".

## 2026.12.24.1 — December 2026

- Options › 3: "Characters from the title", a menu below the file-name pattern in place of the
  checkbox "Full-width look-alikes in file names" of 2026.12.23.1, with three choices for the title and the channel name: "As in the
  title" (default: only the characters that cannot be in a file name become "_"), "Full-width
  look-alikes" (｜ ： ？…, as the checkbox did) and, new, "Letters, digits and spaces only": letters of
  any language with their accents, digits and spaces stay, anything else (punctuation, brackets,
  symbols, emoji) becomes a space, runs of spaces one, and an apostrophe inside a word goes
  without a space ("Don't" -> "Dont"). The pattern's own text and the other tokens (dates,
  resolution, codecs, the times of a part) never change; a title left with nothing uses the video
  ID; a name typed when asked is not simplified. Saved as "nameChars" in storage.local; the
  checkbox's "fullwidth": true counts as "Full-width look-alikes" until the next Save, which keeps
  both in step. Also for the Turbo Download Manager name; shown in "Copy diagnostics". Below the
  menu, "Which characters, and what changes?" explains only the chosen entry in one sentence with
  the same example on a line of its own ("Example | Live: Part 2? (Test) 🎵"), and follows the menu
  before Save; a last line, the same for all three, says that the pattern's text and the other
  details stay.
- Options › 3: in Firefox an empty line stood between "Save merged and converted files in" and "How
  are the names and the folder chosen?": the folder's status, even when empty, kept a 10px margin
  that did not fit after the field and went to a line of its own. An empty status now takes no
  room; a status ("✓ Folder found", a warning) still shows below the field.
- Options › 3: the field "Save merged and converted files in" shows where those files really go:
  empty, a grey "Firefox's download folder", or with "Always ask for download location" "The folder
  chosen in the "Save as" dialog"; a folder typed there while "Always ask" is on is struck through
  in grey, with a note that it is not used (the dialog's folder wins, as before). It follows the
  checkbox and the field before Save.
- Options › 3: "How are the names and the folder chosen?" is short now (from 1389 to about 600
  characters), in two parts, names and folder, with a link to the FAQ "How do I choose the names of
  the saved files?", and lists all the extensions a file can get (.mp4, .webm, .mkv, .m4a, .opus,
  .mp3) instead of ".mp4, .webm, .mp3…". What it no longer says was already in the FAQ: what [format] and [part] give,
  that "/" makes no subfolder, that an empty pattern is [file_name], the bytes of Japanese,
  Chinese and emoji, and in which folder the "Save as" dialog opens; the characters have their
  own explanation under "Characters from the title".
- Project page: the FAQ "Why are some characters of the title replaced with underscores or
  look-alikes?" shows the three choices side by side.

## 2026.12.23.1 — December 2026

- File names keep the title's characters. Only those that cannot be in a file name become "_":
  \ / : * ? " < > | (forbidden on Windows; "/" makes a folder everywhere), "%" (refused by
  Firefox's downloads.download since Firefox 129) and control characters; invisible direction marks
  (U+200E, U+200F, U+202A–U+202E, U+2066–U+2069), which can hide a file's real extension, are
  left out, and so are dots and spaces at the start (Firefox drops them). Until now, as in the
  original add-on, ( ) [ ] ' , ! & + = ; ~ @ # $ ^ { } ` became "_" too, so "Song (Official
  Video) [4K]" was saved as "Song _Official Video_ _4K_": they are valid on Windows, macOS and
  Linux, Firefox keeps them, and the Helper runs FFmpeg without a shell, with each name as one
  argument (download.safeName). [ and ] in a title also stay: a title is put into the pattern in
  one pass and never read again as a token (pattern.js).
- New, Options › 3, above the file-name pattern: "Full-width look-alikes in file names", off by
  default (explained in its own "Which characters, and what changes?"): the characters
  that cannot be in a file name get a full-width look-alike that is allowed instead of "_" (｜ ：
  ？ ＊ ＂ ＜ ＞ ⧸ ⧹), so "Song | Live: Part 2?" is saved as "Song ｜ Live： Part 2？". Each takes 3
  bytes instead of 1, so the name is converted before it is measured against the 200 bytes, and
  the question before the download counts it so; also for the Turbo Download Manager name. "%"
  and control characters still become "_". Shown in "Copy diagnostics" (fullwidth=true).
- Fixed: a title with a no-break space or another invisible character could not be downloaded:
  Firefox's downloads.download refuses them ("filename must not contain illegal characters",
  Firefox bug 2030811), and they are common in titles (e.g. French "Titre : …"). No-break and
  other Unicode spaces (U+00A0, U+1680, U+2000–U+200A, U+202F, U+205F, U+3000) become a plain
  space; the soft hyphen, zero-width space, word joiner and byte order mark (U+00AD, U+200B,
  U+2060, U+FEFF) are left out. Zero-width joiners stay (they join emoji such as 👨‍👩‍👧).
- Fixed: the merged or converted file lost " - PART", " - DASH_V" or " - DASH_A" when the title
  itself held them ("Concert - PART 2" became "Concert 2"): only the marker at the end of the
  name is removed now, before a "(1)" Firefox may add.
- Options › 3: "File-name pattern" and "Save merged and converted files in" sit on the line of their
  fields; the "Insert…" menu is narrower so the pattern gets the room, and field, ".[extension]" and
  "Insert…" end where the folder field ends. The new option has its own row above the pattern, with
  its checkbox on the right like the others, and its own "Which characters, and what changes?" below it. New options screenshot
  on the project page.
- Project page: new FAQ "Why are some characters of the title replaced with underscores or
  look-alikes?" (#characters), linked from the one about names: which characters change, why, and the
  full-width look-alikes.
- CHANGES.md: the 2026.12.22.1 entry rewrapped (same text).

## 2026.12.22.1 — December 2026

- Options › 1: the FFmpeg check, like the Helper's, is made again once, the first time the options
  are opened after an update of the extension, so that an FFmpeg already checked by an earlier
  version gets the warning about an old FFmpeg (new in 2026.12.21.2, where it came only with "Check
  again"). A warning about something that still works (an old FFmpeg, a Node.js with a known flaw)
  is kept like a result that passed: it is not checked again each time the options are opened or
  their tab is shown again, only with "Check again", "Find FFmpeg", "Check Connection" on the setup
  page, or after the next update. Problems that stop the Helper or FFmpeg from working are still
  checked again on every opening.
- Fixed: a long file name lost its extension. The name was cut at 240 characters after " - DASH_V",
  " - DASH_A" or " - PART" and the extension had been added, so with a long pattern (e.g. most
  tokens of Insert… and a long channel name) the video and its audio got the same name, without
  extension, and the merged file a wrong name. Now only the name from the pattern is limited, to 200
  bytes (UTF-8): Linux allows 255 bytes per file name, and a title of 100 Japanese or Chinese
  characters is already 300, which Firefox shortened for the downloads but not FFmpeg for the merged
  or converted file. The title and the author are shortened first, to a common size (just cut, with
  no "…"), so the other tokens ([video_id], [part], the dates…) stay whole; text typed in the
  pattern is cut at the end only if still needed. " - DASH_V", " - DASH_A", " - PART", the
  extension, ".chunk001" and "-1.mkv" always follow whole: at most 223 bytes in all. Short names do
  not change. A token used more than once in the pattern (e.g. "[file_name] - [file_name]") is
  shortened in each place, never emptied. The name given to "Download with Turbo Download Manager"
  keeps the same limit, shortened directly (no question: that extension saves it in its folder).
- New: when a name has to be shortened, the panel and the popup show it before the download starts
  (name-prompt.js): the field holds the name as it would be saved, with a counter of bytes (and on
  Windows of characters); "Download" uses it as typed (no pattern), "Cancel" stops. The times of a
  part, " - DASH_V", the extension... still follow it, and a name still too long is shortened
  anyway. Not with "Always ask for download location", whose dialog lets the user change the name.
  On Windows the whole path must also stay within 259 characters: in Firefox's download folder, of
  which only the length is kept ("firefoxDirLength" in storage.local, an integer of characters;
  never the folder itself, which holds e.g. the account name, and never shown); and in "Save merged
  and converted files in". The stored length is an estimate for the question before the download: it
  is corrected after each download from the file Firefox has just saved (written only when it
  changed; not from a file saved through "Save as", whose folder is the one chosen in the dialog,
  but with "Always ask" from the audio of a merge, saved in Firefox's folder), and the merged or
  converted file is checked again with the folder where it really goes, its name shortened there if
  needed (unless the folder leaves less than 20 characters). Until the first download only the bytes
  are checked. The name is worked out in the background (download.naming, the same code as the
  download itself), asked by the panel and the popup with "name-check": it reads only this
  extension's settings, downloads nothing and does not ask the Helper. "Copy diagnostics" shows that
  length ("Firefox download folder: 27 characters") and, on Windows, how many characters each folder
  leaves for names ("Save merged…": its length too; the path stays hidden as before).
- Options › 3: each token once in the file-name pattern. Insert… marks with "✓" the tokens already
  in the pattern and does not offer them again (until they are removed); a token typed twice by hand
  is pointed out under the field, and Save keeps only its first place, the others going with the
  space or "-" before them (pattern.js, dedupe). A pattern saved earlier with repeated tokens stays
  as it is until the next Save, and still works (each place is shortened, see above). The help "How
  are the names and the folder chosen?" says so, with the 200-byte limit.
- Windows, folders too long: under "Save merged and converted files in" the options say how many
  characters the folder leaves for the names when less than 60, and that it is too long when less
  than 20 (from its length alone: nothing read, no Helper). Then a shorter name would not help: the
  name is not cut for the path (only the 200 bytes), and the panel and the popup say to choose a
  shorter folder, in the options or in Firefox's settings for its download folder. FFmpeg 6.0 and
  later write such long paths, older ones cannot; Windows Explorer has trouble with them.
- Project page: new FAQ "Why was a file name shortened, or why am I asked to change it?"
  (#long-names), linked from the one about names; new options screenshot (Helper 1.0.1).
- Options › About: "(the old native-client still works)" removed from the line about the Helper (the
  old client still works, and Options › 1 still says so when it is the one found).

## 2026.12.21.2 — December 2026

- The Video and Audio Extractor Helper setup page ("Check Connection") also shows the Node.js the
  Helper runs with ("Video and Audio Extractor Helper 1.0.1 found (Node.js 26.15.1)"), and warns
  about a Node.js 26 older than 26.15.1, which has a critical flaw in JSON.parse: update Node.js, or
  run the latest Helper's installer again if it downloaded Node.js itself (Helper 1.0.1 pins
  26.15.1). The list of those versions is in native.js, shared with the options: a new entry
  reaches users with the update that brings it, at their next opening of the options.
- Fixed: after installing a new Helper, Options › 1 kept showing the old version ("Video and Audio
  Extractor Helper 1.0.0 found") until "Check again": the options show their last check without
  asking the Helper again. Now the setup page writes what it finds (on opening or with "Check
  Connection") as that last check, so Options › 1 shows the new Helper or a Node.js updated by
  hand at once, also in an options tab already open, and "Check Connection" says what changed
  ("Updated since the last check: Node.js 26.15.0 → 26.15.1"). The options also ask again the
  first time they are opened after an update of the extension. Only when a page is opened: the
  extension never asks the Helper by itself, in the background.
- Options › 1: the tooltip of the Helper's "Installed" button shows the Node.js it runs with
  ("Node.js 26.15.1"); the line stays "Video and Audio Extractor Helper 1.0.1 found", and becomes a
  warning only for a Node.js with a known flaw. "Copy diagnostics" includes it. A status that runs
  over several lines keeps "Install Video and Audio Extractor Helper (1/2)" (and the FFmpeg row's
  name) on its first line, next to the button.
- Options › 1 warns about an old FFmpeg: one whose copyright year, in the "-version" output already
  read, is more than two years ago (in 2026: 2023 or before), e.g. 4.3.1, the build the original
  add-on pointed to: "FFmpeg 4.3.1 found, but it is from 2020: it still works, but a current build
  ("How to install FFmpeg") has years of fixes". This works for numbered releases and "N-…" git
  builds alike, with no list of versions to keep up to date: a current FFmpeg is pointed out by
  itself once it gets old. It is still used; "How to install FFmpeg" and "Find FFmpeg" are shown
  again. A build that prints neither a copyright year nor a date stays "✓ FFmpeg … found", and the
  tooltip of "Installed" says that its age is unknown. The project page's table of messages has
  both new warnings.

## 2026.12.21.1 — December 2026

Updates:

- Fixed: after the extension was updated with a YouTube video open, the download panel left on the
  page no longer worked (a click on a format stayed on "Starting…" until the panel was closed), nor
  did the download button under the video. Firefox runs the new version in the tabs already open
  but leaves what the old one added to the page: the old panel and button are now removed, the
  button is put back at once, and the panel opens again from it.
- An update that arrives while downloads are running now waits for them to end (installing it
  restarts the extension, which stopped them); it is installed as soon as none is left. Meanwhile
  about:addons shows Firefox's own "This extension will be updated when Firefox restarts" with
  "Update Now".
- The times set in "Only part" are lost when an update closes the panel: said in a new note under
  the option ("How long do the times stay?") and in the FAQ.

Options, 3 · Saving Options:

- Fixed: a title ending in "-" and digits lost them in merged and converted files ("Concert-2024"
  became "Concert.mp4"), and a file was named "-1" when another file merely ended with the same
  name ("My Concert.mp4" made "Concert" become "Concert-1.mp4"). Now only the whole name counts,
  case aside, and the "-1", "-2"… are added only to avoid a real clash.
- Fixed: with [video_resolution] and [audio_bitrate] in the pattern, a merged video was named
  "… undefined 128.mp4" and lost its resolution; an audio file got "… undefined.m4a". Now the
  video and its audio share one name, with the video's resolution and the audio's bitrate, and a
  detail a file does not have is left out, with the space or "-" before it. The same for
  [published_date] when YouTube does not give it (it used to leave "Title - .mp4").
- Fixed: every [token] of the pattern is replaced, not only the first one; a title with "$&" or
  "$1" in it no longer pulls in other text; an empty pattern means [file_name] (it used to save
  ".mp4").
- The "insert" menu next to the pattern starts at "Insert…" and goes back to it after each token,
  so [file_name], or the same token twice, can be inserted (choosing the item already shown did
  nothing). The extension is no longer part of the field: it is shown fixed after it
  (".[extension]", always last) and is no longer in the menu, so a token can no longer land after
  it ("[file_name].[extension][author]"). A token goes where the cursor is, with " - " between it
  and a token or word next to it ("[file_name] - [author]"). Saved patterns keep working as before.
  With the keyboard, the arrows move through the menu and Enter inserts (each arrow used to insert
  a token).
- "Save merged files in" is now "Save merged and converted files in" (MP3/AAC conversions and cut
  parts go there too). Spaces and the quotes of Windows' "Copy as path" are removed, as for the
  FFmpeg path, and on Save the folder is looked at once (that path only, nothing is listed): a
  relative path, a missing folder or a file is pointed out right away, instead of failing when
  merging, after the whole download.
- New tokens: [format], the codecs of the file, e.g. "VP9-Opus", "H.264-AAC" or "AAC" (a merged
  video gets those of the video and of its audio; the codecs of the download, also when the audio
  is then converted to MP3); [duration], the length of the video ("2h08m21s"); [part], the times
  of "Only a part" ("1m00s-2m30s"), where the pattern puts it (without [part] they are still added
  at the end of the name); [download_date], the day of the download ("2026-12-21").
- Fixed: [published_date] is the day only ("2024-05-01"; YouTube often adds the time, whose ":"
  became "_"), and is left out when YouTube gives no date (it used to write "NA").
- The Insert… menu is grouped (Video, File, Other) and ends with "Clear: back to [file_name]".
- "Always ask for download location" together with "Save merged and converted files in": merged
  and converted files now go to the folder chosen in the dialog, as the option says ("Save merged
  and converted files in" is for the downloads that do not ask; it used to win). Fixed: they also
  keep the name typed in the dialog (when the audio's name was shorter, it was used instead). The
  note of "Always ask" says to leave " - DASH_V" / " - PART" in the typed name, otherwise the
  final file gets "-1" (its name is still taken by the downloaded file in that folder).
- The note of the step and the FAQ say where files go when "Save merged and converted files in"
  is empty: Firefox's download folder (not the last folder used: extensions can save only there),
  or, with "Always ask", the folder chosen in the dialog, which opens in the last one chosen.
- "Copy diagnostics" now includes the file-name pattern, as saved (e.g. File-name pattern:
  "[author] - [file_name].[extension]").
- A note under the step explains how names and folder are chosen, and a new FAQ on the project
  page lists every detail with an example ("How do I choose the names of the saved files?"); "/" in the pattern does not
  make a subfolder.

## 2026.12.19.1 — December 2026

- Fixed: a download could stop with "The download link has expired and could not be renewed
  (renewed 3 times already)" a few seconds after it started, typically with "Only a part" or a
  long video. YouTube sometimes hands out a link that refuses every byte past a point of the file
  (HTTP 403 at once): the link was "renewed" three times, but all three renewals reused the same
  reading from YouTube, so the same refused link came back each time. Now every renewal of a file
  reads YouTube again (video and audio failing together still share one reading), a renewal that
  gives back the same link counts as failed, and "Copy diagnostics" says why each link was renewed
  (e.g. "link renewed itag 140 after HTTP 403 at 20.0 MB").
- When YouTube keeps refusing a link, the message now says so: "YouTube refused the download link
  (HTTP 403) and a new one did not help (…); try again in a few minutes", instead of speaking of
  an expired link.
- Private windows: the download panel reads YouTube with the cookies of its own window. A download
  started from a private window that YouTube keeps refusing now adds: "It was started from a
  private window: close that window, open a new one and try again"; "Copy diagnostics" marks those
  downloads and the panel's readings of YouTube with "private window".

## 2026.12.15.1 — December 2026

- New: the extension has its own native messaging host, the
  [Video and Audio Extractor Helper](https://github.com/noInk/YTVADFIX-native)
  (`io.github.noink.video_audio_extractor_helper`, MPL 2.0, derived from andy-portmen's
  native-client 2.0.0). It answers only this extension, so there is no extension ID to add to a list
  any more, and it can only do what the extension needs: run FFmpeg (only a program named `ffmpeg…`,
  without a shell), list the names in the output folder that contain the new file's name, check a
  path, join the parts of large downloads, delete downloaded media files, and list the FFmpeg files
  on the PATH. It installs without administrator rights.
- `native.js` asks Video and Audio Extractor Helper first. The general-purpose native client (`com.add0n.node`) used so
  far still works, with this extension's ID in its list, until Video and Audio Extractor Helper is installed; from then on
  Video and Audio Extractor Helper is used by itself, with nothing to change. `ffmpeg.js` and the options page go through
  `native.js` too: FFmpeg runs with Video and Audio Extractor Helper's `ffmpeg` command (the old client's `exec` only with
  the old client), and "Find FFmpeg" asks Video and Audio Extractor Helper for the FFmpeg files on the PATH instead of
  running `where`/`which`.
- Options, step 1: "Install Video and Audio Extractor Helper"; the line next to it says "Video and Audio Extractor Helper
  1.0.0 found", or, with the old client, that it still works but Video and Audio Extractor Helper should be installed. The
  instructions about `allowed_extensions` are shown only with the old client.
- The setup page downloads Video and Audio Extractor Helper's package for the system (`windows.zip`, `linux.zip` or
  `mac.zip`) from its latest release, and explains how to install and remove it; the step about the
  extension ID is gone. "Check Connection" says whether Video and Audio Extractor Helper answers, and whether the old
  client still does.
- When a folder's names are listed to pick a file name that does not overwrite another, Video and Audio Extractor Helper
  sends back only the names that contain the new file's name, not the whole folder.
- "Large files": the parts are joined only into a file with a video or audio extension (`.mp4`,
  `.webm`, `.m4a`, `.mkv`, `.opus`, `.mp3`…, the same list as Video and Audio Extractor Helper, which refuses any other)
  and only from parts named `*.chunkNNN`. With "Always ask for download location", a name typed in
  the dialog without such an extension (possible in the Linux dialog) now stops the download right
  after its first 10 MB, with a message, instead of failing after the whole download; that first
  piece is removed through Firefox, like any download that fails. Before joining, every file is
  checked against Firefox's downloads list: still there, complete, at the same path and with the
  size written; otherwise nothing is joined and Video and Audio Extractor Helper is not asked. With the old native client
  nothing was checked: it appended the parts to whatever name had been chosen.
- Texts: "Video and Audio Extractor Helper" instead of "the native client" in the options, the messages, the project page
  and the README.
- Tests: `native.test.mjs` (which host is used: Video and Audio Extractor Helper, the old client 1.x or 0.9.x, none, one
  installed or removed meanwhile); "Large files" with both. With `EXTRACTOR_HELPER` set to the
  Video and Audio Extractor Helper's `src/host.js`, it also runs the real Video and Audio Extractor Helper (and FFmpeg).
- Options, 6 · About: the list of what changed from the original now has the partial downloads,
  the themes and Video and Audio Extractor Helper, and is followed by links to the project page,
  Firefox Add-ons, CHANGES.md, the source and the Helper's repository.
- Video and Audio Extractor Helper checks the add-on ID that Firefox passes when it starts it and
  answers no other add-on, and runs FFmpeg only with commands that read the downloaded audio/video
  files and write one new file, with simple sound and picture filters at most (no other files, URLs,
  other filters or overwriting). Options, 4 · FFmpeg Commands, says so under the commands ("What can
  a command do?"); a command outside those limits fails with the Helper's reason.
- Options, 4 · FFmpeg Commands: simple choices instead of the commands. "MP3 quality" (VBR V0 as
  before, V2, or CBR 320, 192 or 128 kbps), "AAC bitrate" (256 kbps as before, 192, 160 or 128) and
  "Even out the volume (loudnorm)" (off) write the MP3 and AAC commands themselves. The four
  commands are in "Advanced: edit the FFmpeg commands", closed; a command changed by hand stays as it
  is, its choice shows "Custom command (see Advanced)" and Advanced opens, until a choice or "reset"
  replaces it. Only the commands are saved, as before, so nothing changes for settings already saved.

## 2026.12.13.1 — December 2026

- New: download only part of a video, turned on in the options (Misc, "Download only part of a
  video"; off by default). The download panel then has "Only part:" with a start and an end, written
  as YouTube shows them under the player (e.g. 2:08:21 or 8:21) or in seconds; the player's "2:08:21
  / 2:13:01" pasted as it is, or a YouTube link with the time ("&t=" in seconds, e.g. "t=7701" for
  2:08:21, from "Copy video URL at current time"), work too, and become 2:08:21 when you leave the
  field. The clocks next to the start and the end put there the time the player is at (the start
  rounded down, the end rounded up to the second; only for the video of the page, not during an ad).
  An empty start is the beginning, an empty end is the end of the video. It works with the
  video-only and audio formats, MP4/M4A (H.264, AV1, AAC) and WebM (VP9, AV1, Opus): YouTube serves
  them in pieces of a few seconds with an index of them (a "sidx" box in MP4, the Cues in WebM); the
  360p format with audio included has no index and is greyed out while a part is set. The add-on
  reads that index, downloads only the file's header and the pieces that cover the chosen times, and
  FFmpeg cuts them to the chosen times, without re-encoding, while it merges video and audio or
  converts the audio. Without re-encoding a video can only start on a key frame: MP4 files still
  start playing at the exact time (FFmpeg hides the frames before it), while WebM and MKV files
  cannot hide them, so they start at the key frame before the chosen start, up to a few seconds
  earlier, with the audio from there too (not a second later, as FFmpeg would otherwise do). Audio
  alone (M4A, Opus, MP3) starts at the exact time. Without FFmpeg the fragments are saved as they
  are, a few seconds longer than the chosen times, with a warning. The file name ends with the
  times, e.g. "… - 2h08m21s-2h10m00s".
- Download panel: an arrow next to its "X" moves it to the left half of the player, and back, so
  that the other half of the video and of its progress bar can be seen and used. Only that panel
  and until it is closed: nothing is saved, and what was typed in it stays.
- "Convert to AAC": the default bitrate of the AAC Conversion command is now 256 kbps instead of
  215 (`-b:a 256k`). Settings that still have the old default, unchanged, use the new one; a
  command changed by hand is kept.
- Quick Download tile with several downloads of the same video running (e.g. Quick Download and
  a format from the download panel, or two formats from the panel): every progress message moved
  the tile to the download it came from, so it kept jumping between their percentages. It now shows
  one progress for the downloads still downloading, weighted by size (the 10 MB ranges of their
  files added up), with "· 2 downloads" next to the percentage when there is more than one. When
  one of them has arrived, the tile says "Merging…" or "Saving…" for 3 seconds (less if it is
  done sooner), then shows the percentage of the others; "Merging…" or "Saving…" once all of them
  have arrived. It ends when the last one does, with the worst result (an error, then "⚠ Saved",
  then "✓ Done"; "Cancelled" only when every one was cancelled). The toolbar button's tooltip still
  lists each download with its own progress.
- "✕ Cancel" on the Quick Download tile stops only the download that Quick Download started, and
  is shown only while that one is downloading (not while FFmpeg merges it); before, it could stop
  whichever download of the video had sent the last progress message. Downloads started from the
  panel are cancelled there.
- Background: the map of running downloads' cancel controllers was called `controllers`, the same
  name as `window.controllers`, a Firefox-only property that is deprecated ("Do not use it for UA
  detection"); renamed to `jobControllers`, so that nothing can be mistaken for it.
- The popup, the download panel and the native client setup page declared an XHTML 1.0
  Transitional doctype, which puts Firefox in "almost standards" mode (with a warning in the
  console); they now use `<!DOCTYPE html>`, like the options page. They look the same: the two modes
  differ only for images in table cells, and these pages have none.
- `NOTICE`: removed the note about the `LICENSE` distributed up to 2026.12.10.2, as it announced;
  the fix is described under 2026.12.11.1 below.

## 2026.12.11.1 — December 2026

- `LICENSE` fixed: its final part (Exhibit A, the template of the notice for source files) was
  filled in with the details of an unrelated project, copied by mistake. It is now the blank
  template published by Mozilla; the text of the Mozilla Public License 1.1 is unchanged.
- New `NOTICE` in the extension: where the code comes from (version 1.2.1 by Feller, a rewrite of
  InBasic's add-on), that the changes from 2026.12.5 use the same license, and the note about the
  old `LICENSE`.
- Removed the native client's "copy" script, no longer used since the FFmpeg installer was
  removed.

## 2026.12.10.2 — December 2026

- Light and dark themes for the toolbar popup and the download panel, in Firefox's light and dark
  greys with orange accents (an orange line under the popup's tiles, orange progress, the selected
  page of the panel underlined in orange); finished, failed and cancelled downloads keep their
  colours. They follow the "Theme" option (5 · Misc), now "Theme of the toolbar icon, the popup,
  the download panel and the setup pages": with "Auto" (the default) they are light or dark as
  Firefox is, "Light" and "Dark" force one.
- The orange look of the earlier versions is still there, as an option of its own: "Original
  orange popup and download panel" (5 · Misc, off by default) keeps them orange in every theme,
  while the toolbar icon, the options and the setup pages still follow "Theme".

## 2026.12.10.1 — December 2026

- New name: **Video and Audio Extractor for YouTube** (it was "YouTube Video and Audio Downloader
  (Fix 2026)"), so that it is clearly a different add-on from the one it is based on. Same add-on
  ID, settings and updates.
- Authorship: the manifest's author is now noInk, and the options (6 · About), the project page,
  the README and this file say that the code up to 1.2.1 is Feller's (a rewrite of InBasic's
  add-on), that the changes after it are noInk's and not Feller's work, and that this extension is
  not affiliated with or endorsed by Feller or InBasic.
- Own icon, "yE", instead of the original's "yD" with the "FIX" badge: grey "y" and orange "E" for
  light toolbars, white "y" and orange "E" on a dark tile for dark ones. The toolbar button follows
  the "Theme" option (5 · Misc), now "Theme of the toolbar icon, the options and the native client
  pages": with "Auto" Firefox picks the icon that suits its toolbar (`theme_icons`), "Light" and
  "Dark" force one. The options page's header icon follows the same setting. The icons are drawn
  by `artwork/make-icons.py` (Inter Bold), which also keeps a third, unused variant (orange tile).
- "Open the project page after an update" (5 · Misc) is now off by default, and when it is on
  the page opens after every update (no more "at most every 45 days"). After installing, the page
  still opens once, with the FFmpeg setup.
- Removed code that was no longer used: the ytdl-core loader (`youtbe-dl/require.js`, still loaded
  by the popup and the panel) and a background message that fetched any URL for the content
  scripts.

## 2026.12.8.1 — December 2026

- FFmpeg is no longer downloaded by the extension. "Install FFmpeg" fetched a 2020 build
  (FFmpeg 4.3.1, github.com/inbasic/ffmpeg) that is no longer maintained. In its place:
  - "How to install FFmpeg" opens FFmpeg's own download page, https://ffmpeg.org/download.html,
    which lists the builds for each system: install one following its distributor's instructions;
  - "Find FFmpeg" looks for it, through the native client, where those put it (e.g.
    `%LOCALAPPDATA%\Microsoft\WinGet\Links`, `/opt/homebrew/bin`, `/usr/bin`) and then on the
    system PATH; the first one that runs as FFmpeg fills the path and is saved. Nothing is
    downloaded or changed on the computer.
  - once the path works, "How to install FFmpeg" reads "Installed" (still opening ffmpeg.org, e.g.
    for a newer build) and "Find FFmpeg" is hidden, as with the native client's button.
- Options: the native client and FFmpeg checks are remembered (in the add-on's storage). A check
  that passed is shown at once when the options open, without asking the native client again; it
  is repeated only with another FFmpeg path, "Find FFmpeg", the new "Check again" link (under the
  FFmpeg row), "Reset" (below), or after a merge or conversion failed. A check that did not pass is repeated whenever it is shown, as it may
  have been fixed.
- Options, 5 · Misc: "Reset…" puts every setting back to its default (FFmpeg path and FFmpeg
  commands included) and forgets the remembered checks, after a confirmation; downloaded files are
  not touched. The option "Open this build's page after an update" is shown again (it was hidden
  while the original FAQ page was disabled).
- The project page's welcome line after installing now points to the FFmpeg setup and the FAQ.

## 2026.12.8 — December 2026

- The project page (https://noink.github.io/YTVADFIX/extractor.html) opens after installing, with
  a welcome line and the FFmpeg setup, and after an update with a link to the changes: in the
  background, at most every 45 days, and only with "Open this build's page after an update" on
  (5 · Misc). This was switched off until the page existed. The original developer's page is
  never opened.
- Repository: `sh scripts/build.sh --listed` and the workflow "AMO listing build" (on request
  only) build the same extension without `update_url`, for a listing on addons.mozilla.org (AMO
  refuses `update_url` for the add-ons it hosts and delivers their updates itself), with the bare
  date as its version (`2026.12.8`); GitHub releases keep four numbers (`2026.12.8.1`). The
  automatic CI builds only the GitHub version.

## 2026.12.7.9 — December 2026

- Options and native-client setup pages: checkboxes and radio buttons in the orange of the popup
  and the download panel (#ff6c09) instead of the system blue, in the light and the dark theme.

## 2026.12.7.8 — December 2026

- Toolbar badge: the number on the orange badge was black, because Firefox chooses the text colour
  by itself when none is set (black on light colours). The text is now always white.

## 2026.12.7.7 — December 2026

- Toolbar badge for downloads running: orange (#ff6c09, the colour of the popup and the download
  panel) instead of blue.

## 2026.12.7.6 — December 2026

- Toolbar button: while downloads are running it shows how many in a badge, and each one's name and
  progress in its tooltip; when the last one ends it shows "✓" (or "!" after an error, "⚠" after a
  warning) for 8 seconds. Downloads have always run in the background page, so they go on and end
  with their notification when YouTube moves to the next video and the download panel closes with
  the page; the badge now makes them visible meanwhile. Back on the video, the panel and the popup
  show the download's progress or result as before.

## 2026.12.7.5 — December 2026

- Live streams that have ended while the page stayed open: YouTube's player keeps saying "live"
  until the page is reloaded, so the popup kept showing "Live now" (and at `/live/…` the Download
  Panel stayed closed) although the video could already be downloaded. Now, when the player says
  "live", the popup and the background ask YouTube once whether the stream is still on air: if it
  has ended, or YouTube cannot be asked, Quick Download and the Download Panel are available as
  usual. Only YouTube's "still on air" keeps them off. This one request is made only then (popup
  opened, or Download Panel clicked, on a page whose player says "live").

## 2026.12.7.4 — December 2026

- New option in 5 · Misc, off by default: "…and also say what had to be done again (parts
  retried, expired links renewed), only when it happened". When on, the download-complete
  notification gets one more line, e.g. "2 parts downloaded again, expired link renewed", but only
  if something like that happened; otherwise the notification is unchanged. The details stay in
  "Copy diagnostics".

## 2026.12.7.3 — December 2026

- Downloads cope with network trouble. A 10 MB range that fails is tried again up to 5 times
  (after 1, 2, 4 and 8 seconds), and only for the bytes still missing; a connection that sends
  nothing for 30 seconds is dropped and tried again (it used to hang for ever); 404 and other
  client errors are not tried again.
- Expired links: YouTube's download links last a few hours, so a long download could end with
  "HTTP 403". The link is now read again from YouTube (one request for the video and the audio
  together, at most 3 times per file) and the download goes on from where it was. If that is not
  possible the error says so: "The download link has expired and could not be renewed (…)".
  For this the YouTube extractor is also loaded in the background page.
- Options, 6 · About this build: "Copy diagnostics" copies a short report for bug reports
  (version, Firefox and system, native client and FFmpeg status, settings, changed FFmpeg
  commands, the last downloads, retries, link renewals and extraction results since Firefox
  started) and shows it below; no video titles or IDs, the user's folder name hidden in paths,
  nothing sent anywhere. Next to it, "Report a problem on GitHub".
- Repository: tests in `tests/` (Node.js, no dependencies) and a GitHub Actions workflow that
  runs the AMO linter, the tests and builds the unsigned XPI on every push.

## 2026.12.7.2 — December 2026

- Live stream on air at `/watch?v=…`: only Quick Download goes off ("Live now"); the Download Panel
  stays on and opens with "This live stream is still on air: it can be downloaded once it has
  ended". At `/live/…` both stay off, as in 2026.12.7.1.

## 2026.12.7.1 — December 2026

- Live streams still on air are recognised before anything starts, at `/watch?v=…` and at
  `/live/…`: the popup shows "Live now" with Quick Download and Download Panel off (the ⋯ settings
  stay available), and the in-page button gives the notification "This live stream is still on
  air: it can be downloaded once it has ended" instead of opening the panel. The page's own player
  tells (it says "live" only while the stream is on air), so an ended stream, at either address, is
  downloaded as usual. If the player cannot tell (not loaded yet, or still showing the previous
  video after YouTube changed page), nothing is blocked and the old check at download time applies.

## 2026.12.7 — December 2026

- Embedded players are not supported: Quick Download and the download panel are now off on
  `youtube.com/embed/…` pages too (a player embedded in another site was never reachable: the
  toolbar sees that site's address). Open the video on YouTube instead.
- Live streams: a stream still on air cannot be downloaded (there is no complete file yet); the
  error now says so, "This live stream is still on air: it can be downloaded once it has ended",
  instead of "Live streams are not supported". Once it has ended it is an ordinary video, also
  at its `/live/…` address, so `/live/` pages stay enabled.

## 2026.12.6.10 — December 2026

- New option "Always save merged files as .mkv" (2 · Download Options, off by default): merged
  downloads are saved as .mkv whatever their codecs, e.g. H.264 or AV1 video with AAC audio, handy
  for converting or editing later. The streams are copied as they are, nothing is re-encoded. It has
  no effect on single-file downloads and on audio-only post processing. The download panel's tooltip
  and the options' "Which audio is used?" mention it.

## 2026.12.6.9 — December 2026

- Options: "Remove downloaded file(s) after successful conversion" renamed to "Remove the downloaded
  files after merging or conversion (the video and audio parts, or the original audio)": it has
  always applied after merging too (the "- DASH_V" and "- DASH_A" parts), not only after converting
  an audio-only download. Nothing is removed if merging or conversion fails.

## 2026.12.6.8 — December 2026

- Option "Consider OPUS audio-only streams when muxing with WebM video-only stream" renamed to
  "MP4 videos (H.264, AV1): merge with Opus audio instead of AAC (saved as .mkv)" and moved under
  "Combine video-only and audio-only files": it never changed WebM videos (they always get Opus),
  only MP4 ones. When on, MP4 videos now always get the best Opus; before, the audio with the higher
  rounded bitrate won, so with an Opus below 128k (speech, simple music) the AAC was merged and the
  file was still saved as .mkv. Without any Opus, the AAC is used and the file stays .mp4.
- Merged file container: .mkv whenever video and audio come in different containers, otherwise the
  video's own. Besides MP4 + Opus, this fixes WebM video + AAC audio (a video with no Opus on
  YouTube), which FFmpeg refused to write into .webm ("Only VP8 or VP9 or AV1 video and Vorbis or
  Opus audio ... are supported for WebM").
- Download panel: the tooltip of a video-only format follows the option (e.g. "Opus 135 kbps
  (itag 251), saved as .mkv"); the options' "Which audio is used?" explains it.

## 2026.12.6.7 — December 2026

- Options: the note under "FFmpeg path" (full path to the executable, not its folder, with examples
  for Windows, Linux and macOS) is now in a dropdown, "Which path to enter?", like the other notes.

## 2026.12.6.6 — December 2026

- Options: the note on which audio is merged is now in a dropdown, "Which audio is used?", under
  "Combine video-only and audio-only files" (like "When does the dialog open?"); it also says that
  the same applies to Quick Download.
- Quick Download: a download that ends with a warning shows "⚠ Saved" on a brown tile, with the
  reason as tooltip (no audio on YouTube, or not merged/converted because FFmpeg is missing), and
  the popup stays open; before, it showed "✓ Done" and closed.

## 2026.12.6.5 — December 2026

- Removed the option "Always download HD quality audio for video-only files": a video-only format is
  now always merged with the best audio available (AAC 128k for MP4 videos, Opus about 160k for
  WebM, or the best of all with "Opus mixing"). Turning the option off only changed the audio of
  video-only formats up to 240p (MP4) or 480p (WebM), for a few MB less (e.g. 6 MB in 10 minutes),
  and "HD" was misleading: YouTube offers no higher audio than these. The options page says which
  audio is used, under "Combine video-only and audio-only files", and so does the tooltip of each
  video-only format in the download panel (e.g. "AAC 129 kbps (itag 140)").
- Video-only formats of a video that has no separate audio: the download stopped with a technical
  error ("Cannot read properties of undefined"). Now the video is saved alone, the panel shows
  "⚠ Saved" and a notification says "Saved without sound: YouTube offers no separate audio for this
  video". The panel's tooltip already says so before downloading.
- Download panel: a download that ends with a warning (not merged or not converted because FFmpeg is
  missing, or no audio) shows "⚠ Saved" instead of "⚠ Not converted"; the tooltip says why.

## 2026.12.6.4 — December 2026

- Options, native client: like the FFmpeg path, the "Install native client" button has a status
  line: "✓ Native client 1.1.9 found"; a warning for clients older than 1.x (they work, but
  without "Large files" and the early "Save as" dialog); or "Not found: install it, then add this
  extension's ID to its list". Before, the button only switched to "Installed". Both checks run
  when the page opens, on Save and when you come back to the options tab (for example after
  installing the native client from the setup page in another tab).
- FFmpeg git builds with a date version ("2026-11-30-git-…", e.g. gyan.dev on Windows) are shown
  as "FFmpeg 2026-11-30 found" instead of "FFmpeg 2026 found".

## 2026.12.6.3 — December 2026

- Options, FFmpeg path check: the status line said "FFmpeg null found" in Firefox. The version is
  now passed to the translation as a proper substitution (Firefox fills in "$1" by itself, with
  "null" when no value is given); when the native client does not return FFmpeg's output the line
  says just "FFmpeg found".

## 2026.12.6.2 — December 2026

- Options, FFmpeg path: the path is checked when the page opens and every time the options are
  saved, through the native client (is there a file at that path, and does `ffmpeg -version` run).
  The "Install" button of "Install FFmpeg" turns into "Installed" only when it works, and a line
  next to it says what was found ("✓ FFmpeg 7.1.1 found") or what is wrong: file not found, a
  folder instead of the executable, a file that does not run as FFmpeg, or native client not
  available. Before, the button said "Installed" for any non-empty path. Spaces and the quotes
  that Windows adds with "Copy as path" are removed from the path when saving.
- The note under "Always ask for download location" is now in a dropdown, "When does the dialog
  open?", like "Where is that list?" in the FFmpeg section.

## 2026.12.6.1 — December 2026

- Popup and download panel only work on video pages (`/watch`, `/shorts/`, `/live/`, `/embed/`).
  On YouTube pages without a video (home, search results, channels, subscriptions, playlists)
  the Quick Download tile shows "Open a video" and, like "Download Panel", cannot be clicked
  (its ⋯ settings stay available); before, both were active there and the panel could attach
  to a hover preview. The background refuses to open the panel on such pages too, with a
  notification ("Open a YouTube video first").
- Light/dark theme for the options page and the native client setup page (`data/theme.css`,
  `data/theme.js`): new option "Theme" — Auto (follows Firefox's appearance, default), Light or
  Dark — applied immediately to open pages. Notifications on the setup page keep bright colors
  that match their icons in both themes; fixed an invalid color inherited from the original
  (`color: 006f00#`). The "Copy" button for the extension ID falls back to selecting and copying
  the ID when the clipboard API is not available.
- Options page opens in its own tab (`options_ui.open_in_tab`) instead of inside the add-ons
  manager, where it could stay black after moving the window to another monitor. New layout:
  header with a Save button that is always visible and an "Unsaved changes" warning, numbered
  side menu (1 FFmpeg Integration → 2 Download → 3 Saving → 4 FFmpeg Commands → 5 Misc → 6 About
  this build) that follows the section in view, a "Next" link at the end of each section, and
  a single-column layout for narrow windows (`data/options/layout.js`). The options and native
  client pages also force a repaint when the screen scale changes or the window is resized.
- "Download complete" notification at the end of the whole job (download plus merge or
  conversion), with the final file name and what was done ("Video and audio merged", "Converted
  to MP3", "Saved"); clicking it shows the file in its folder (Firefox downloads) or opens the
  downloads folder (files written by FFmpeg). Not shown after errors, cancellations or warnings
  that are already notified. New option "Notify when a download is complete" (5 · Misc, on by
  default; needs desktop notifications to be allowed). Before, only errors were notified.
- "Always ask for download location": the "Save as" dialog now opens at most once per download,
  for the main file (the video, or the audio of an audio-only download); its folder is where the
  merged or converted file goes. Before, a merged download asked twice (video part and audio part),
  in "Large files" mode the big file went to the downloads folder without asking while the small
  audio asked, and closing the dialog reopened it twice before failing with an error. Now the
  audio part of a merge and the extra parts of a large file are saved without asking, and closing
  the dialog cancels the download ("Cancelled", no error).
- "Always ask for download location": with native client 1.x the dialog now opens right after the
  first 10 MB instead of when the whole file has been downloaded (for long videos, or in "Large
  files" mode after the first 1 GB part, that could take minutes). The first 10 MB are saved under
  the name and in the folder you choose, the rest is downloaded in one piece (or in parts of the
  chosen size in "Large files" mode) and appended to that file by the native client. Without the
  native client the dialog still opens at the end; the options page explains this under the option.
- "Large files": the first part is saved directly under the final name (in the chosen folder) and
  the native client appends the other parts to it, instead of copying every part into a new file:
  fewer files and less writing to disk.

## 2026.12.6 — December 2026

- Download panel: the "X" could stop closing the panel after the page had been left idle for a
  long time (it only closed by choosing "Download Panel" again). Two causes, both fixed:
  YouTube's own player layers (end screen, suggestions, prompts) could cover the panel and take
  the click, so the panel now sits above them (`z-index`); and closing depended on a round trip
  through the background, so the "X" now asks the page's content script directly
  (`postMessage`, accepted only from this extension's own pages), with the background as a
  fallback. Navigating to another video removes the panel the same way.

## 2026.12.5 — based on 1.2.1, December 2026

**YouTube compatibility**
- `data/inject/youtbe-dl/youtube.js`: replaced the bundled ytdl-core 4.8.3 (removed
  `data/inject/youtbe-dl/vendor/`) with direct calls to YouTube's InnerTube `player` API,
  using the `visionos` client and `ios_producer` as fallback (client data from yt-dlp).
  Formats come with plain URLs: no signature deciphering, no PO token.
- `common.js`: `webRequest` listener that gives those API calls the client's User-Agent,
  a youtube.com Origin and no cookies (new permissions `webRequest`, `webRequestBlocking`).
- `download.js`: waits for the pre-roll ad period if YouTube requires it; every googlevideo
  file of known size (also small ones, e.g. the audio track of a merged download) is fetched
  with `range` requests of up to 10 MB, 3 ranges in parallel, reassembled in order, 3 retries
  per range; download errors are reported and stop the other ranges. Requests without `range`
  are throttled by YouTube to about playback speed, which made the audio track very slow and
  delayed the merge.
- `data/inject/button.js`, `data/inject/styles.css`: download button for the current
  YouTube layout (`ytd-watch-metadata`).
- Download panel (`data/inject/panel/`, `common.js`): the clicked format turns busy at once
  (striped bar, "Starting…"), fills up with the percentage, shows "Merging…"/"Saving…" while
  FFmpeg works and cannot be clicked again until the background reports the end of the whole
  job; then "✓ Done" (green) or "Error" (red, reason in the tooltip). This prevents starting
  the same download several times on slow connections.
- "Quick Download" (popup, format/quality from its menu) behaves the same way and no longer
  closes before the job is over (it closes 1.5 s after "✓ Done"). Running jobs are kept in the
  background (`common.js`, keyed by video ID + format), so reopening the popup or the panel
  shows the current progress, and a second identical request is refused instead of starting
  a duplicate. The popup also no longer hangs on "Please wait" when the video cannot be read.
- Progress: the percentage now moves while each 10 MB chunk arrives (bytes are counted,
  update every ~0.3 s) instead of only at the end of each chunk. The panel also follows jobs
  it did not start (e.g. "Quick Download" from the popup), and panel and popup ask the
  background for the job status periodically while open (every 3 s by default; option
  "Refresh download progress … every", 1-10 s, applied immediately), so they stay in sync even
  if a message is lost. Every job has an ID, so late updates of a finished job are ignored.

**Audio/video merging (FFmpeg)**
- `native.js` (new): native-client 1.x no longer supports the `dir`, `copy` and `remove`
  commands; they are now run as sandboxed scripts, with automatic fallback to the legacy
  commands for native-client 0.9.x.
- `ffmpeg.js`, `data/options/ffmpeg.js`: use `native.js`; clearer error when the native
  client is missing or does not allow this build's ID (`error_13`); fixed the FFmpeg
  download button hanging on errors and the Linux 32/64-bit detection.
- Options page: shows this build's ID and where to add it in the native client's
  `allowed_extensions` list; the "FFmpeg path" field explains that it needs the path to the
  executable (e.g. `C:\ffmpeg\bin\ffmpeg.exe`), not to its folder.
- Native client setup page (`data/helper/`): new step 4, to do before "Check Connection":
  add this build's ID (shown, with a Copy button) to `allowed_extensions`, with the file path
  for the current OS and an example; the connection error now names this cause and shows
  Firefox's own error.

**Cancel, audio-only Quick Download, large files**
- Cancel: a "✕" button on the busy item of the panel and "✕ Cancel" on the popup's Quick Download
  tile, shown while the files are downloading (not while FFmpeg is merging/converting, which cannot
  be interrupted). Cancelling stops every range in flight, deletes the files and parts already
  saved and removes them from Firefox's downloads list; the item shows "Cancelled" (grey) and no
  error notification is shown. `download.js` was restructured so that every file of a job is a
  promise that can be cancelled.
- Quick Download: two new formats, "♪ M4A" (AAC) and "♪ Opus", that download the audio only
  ("Small" quality = lowest bitrate, anything else = highest); being audio-only, the file then goes
  through "Post processing" (e.g. MP3/AAC). FLV and 3GP, no longer offered by YouTube, were
  removed (a stored FLV/3GP choice falls back to MP4).
- Large files (option, off by default): files bigger than the part size (default 1024 MB,
  100-2048 MB) are downloaded with `range` requests (10 MB, 3 at a time) into memory up to one
  part, each part is saved by Firefox's download manager as `<name>.chunk001`, `.chunk002`... and
  its memory released before the next one, then native-client 1.x copies the parts into the final
  file (16 MB at a time) and deletes them. Memory use stays around one part and a 4 GB file makes
  4 files on disk, not hundreds. Files up to the part size are saved in one piece as usual;
  without a native client 1.x the download falls back to memory mode.

**Download panel: clearer list**
- Formats with the same container and resolution (e.g. two "MP4 1080p") are different codecs;
  each item now shows badges: video codec (H.264, VP9, AV1, HEVC), frame rate when the label
  does not include it, HDR, "+ AAC 96k" for video with audio, "video-only" for streams merged
  with the audio, real codec/bitrate for audio-only ("AAC 129k", "Opus 140k"); audio in MP4 is
  shown as M4A. A tooltip gives codec string, compatibility note, size/fps/bitrate, audio
  details and itag (kept after a download ends).

**Conversion: FFmpeg only**
- Removed the two external converters, which duplicated FFmpeg: the panel's "MP3 Converter"
  button (opened webbrowsertools.com/convert-to-mp3) and the popup's "Conversion Tool" tile
  (opened the "Media Conversion Tool" add-on page). MP3/audio conversion stays available
  locally through FFmpeg (Options → Post processing). Removed the related code, strings
  (`message_3`, `pp_4`) and `data/popup/convert.svg`; "Settings" now fills the popup's second row.
- Post processing ("Post processing of audio-only downloads") redefined:
  - it runs only on **audio-only** downloads; videos (with or without audio) are never
    converted or deleted (before, the 360p MP4 was turned into audio and the video removed);
  - "Extract audio (lossless)": copies the audio into its own container, AAC → `.m4a`,
    Opus → `.opus` (before, Opus produced a useless `Song-1.webm` copy);
  - "Convert to MP3": re-encodes any audio (unchanged);
  - "Convert to AAC .m4a" (new): lossless copy when the audio already is AAC, otherwise
    re-encoded with its own editable command ("AAC Conversion", default
    `-loglevel error -i %input -map 0:a -c:a aac -b:a 215k %output`, reset button; settings saved
    before this option existed use the default); the option "AAC: re-encode AAC audio too"
    (off by default) re-encodes AAC sources as well, for devices that need a higher bitrate;
  - all three remove the downloaded file afterwards when "Remove downloaded file(s) after
    successful conversion" is on (MP3 used to keep it always);
  - with an empty FFmpeg path a notification says the file was not converted (click opens the
    options) and the panel item shows "⚠ Not converted" instead of doing nothing silently.

**Identity**
- New name, date-based version `2026.12.5` (YEAR.MONTH.DAY of the fix, so it is never
  confused with the original's 1.2.x numbers), author "Feller + Fix 2026", own add-on ID,
  `data_collection_permissions: none`, self-hosted updates through
  `https://raw.githubusercontent.com/noInk/YTVADFIX/main/updates.json`.
- Icons: green "FIX" badge added on every size.
- `homepage_url` points to this build's page, `https://noink.github.io/YTVADFIX/extractor.html`;
  the original developer's page is no longer opened on install/update (the automatic
  opening stays off until this build's page exists).
- Removed Mozilla's original signature (`META-INF/`) and `mozilla-recommendation.json`,
  which belong to the original release.
