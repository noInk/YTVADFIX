# signed/

Drop zone for the file signed by addons.mozilla.org, used by the **Release signed XPI** workflow
(`.github/workflows/release.yml`). From the GitHub web interface:

1. Here, **Add file → Upload files**: the signed file downloaded from AMO, as it is (any name,
   `.xpi` or `.zip`). Optionally also `NOTES.md` with the release notes; without it the notes
   are the version's section of `CHANGES.md` (the CI already checks on every push that it exists,
   and the workflow stops without publishing if it is missing). Either way, wrapped lines are
   joined (`scripts/unwrap-md.sh`), since GitHub shows every line break of release notes.
2. **Actions → Release signed XPI → Run workflow** (on `main`).

The workflow refuses unsigned files and other add-on IDs, creates the Release `v<version>` with
`ytvadfix-<version>.xpi`, then commits `updates.json` with that file's SHA-256 and removes the
uploaded files from this folder. If something is wrong it stops before publishing anything.

`REVIEWER-NOTES.md` holds the text for AMO's **Notes to Reviewer** field, to copy when submitting a
version, and `AMO-LISTING.md` the summary, description and other fields of a listing on AMO; the
workflow leaves both here.
