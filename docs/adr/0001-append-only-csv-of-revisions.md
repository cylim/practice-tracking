# The log is an append-only CSV of revisions, merged by revision ID

> Status: The file format, CSV row layout, and spreadsheet edit rules in this ADR are superseded by [ADR 0003](./0003-ndjson-sync-and-live-csv.md) (one-file NDJSON sync plus 8-column live CSV). The revision model and revision-merge rules below remain active for Sync `.jsonl` files.

A practitioner logs on several devices with no server between them, so devices share data by exporting and importing files. We store the log as append-only revisions, and the CSV has one row per revision. Nothing is rewritten. An edit or a delete appends a revision with the same `entryId`, a new random `revisionId`, and a `parentRevisionId` that names the revision it replaced.

## Merge

1. Take the union of all revisions by `revisionId`.
2. For each `entryId`, the revision with the latest `recordedAt` wins. A tie goes to the larger `revisionId`.
3. Two revisions with the same `parentRevisionId` are a conflict: two devices changed the entry without seeing each other's change. The app reports a conflict while a losing branch still holds content that differs from the winner, even when a later edit was built on top of the winning side. The practitioner can restore the losing revision. Sides with identical content, such as the same duplicate answer given on two devices, are not a conflict. A losing revision is not a conflict either when a sibling with the same parent and the same content is on the winner's line, as when one file is imported on two devices and one of them edits the entry again later. A losing revision that only matches an older version is still a conflict, because its author never saw the change that came after that version.

A `parentRevisionId` that names a revision the device lacks is legal. One that leads back to its own revision, directly or through other revisions, is a row error at import, and the app stops any walk up the parents at a revision it has already visited.

A device sets `recordedAt` to the later of its clock and 1 ms after the entry's latest revision, so an edit always sorts after the version it edits. It reads the entry's revisions from storage at write time, never from a copy held by the screen. Notes are stored in Unicode NFC form, so every device holds the same bytes. Importing the same Sync `.jsonl` file twice changes nothing, and two devices merge Sync files in either order to the same result. For 8-column live CSV files, each `entryId` row diffs against the current live winner (see [ADR 0003](./0003-ndjson-sync-and-live-csv.md)), so importing an older CSV after a later app edit restores the CSV's older content as a new edit revision.

## The CSV row (superseded by ADR 0003)

- Columns on the left are for reading and totals: `live`, `day`, `week`, `month`, `practice`, `totalMinutes`. Import ignores them.
- `device` is the name the writing device had when it wrote the revision. It is a label for people, and the practitioner may rename the device later, so revisions from one device can carry different names.
- `deviceId` follows `device` and identifies the device that wrote the revision: `d` plus 10 Crockford base32 characters, made when the practitioner first names the device and never changed by a rename. The app tells devices apart by `deviceId`, for example when it flags likely duplicates. A row with an `entryId` needs a valid `deviceId`, or import reports it as a row error. A new row from a spreadsheet gets the importing device's `deviceId`.
- `device` and `deviceId` are part of the revision, so they survive a merge.
- Each measure has its own column, named by stable ids, such as `m:surya-shakti/fast/cycles`. A rename never changes a column. The export writes every measure column the catalog has ever had, in creation order, so column positions never move.
- `sum` is a checksum of the row's parsed values, `deviceId` included, right after `device`. A mismatch means the row was changed outside the app.
- `pairedWith` records the practitioner's answer to a likely-duplicate flag, so other devices do not ask again.
- `v` is the row format version. Ids carry a letter prefix, so spreadsheets never read them as numbers.
- The file is UTF-8 with a byte-order mark and RFC 4180 quoting, header included. A text cell that a person names, which is `note`, `device`, `practice`, or `practiceId`, gets one leading apostrophe on export when it starts with `=`, `+`, `-`, `@`, or an apostrophe, so a spreadsheet never runs it as a formula. Import removes that apostrophe, so `device` and `sum` round-trip unchanged. Measure cells stay numbers.

## Spreadsheet edits (superseded by ADR 0003)

The practitioner may edit the CSV in a spreadsheet and import it back. Import treats the file as follows:

- A row whose `sum` no longer matches its parsed values becomes a new revision of that entry, and it syncs like any edit made in the app. When the row is a superseded revision, only the cells the spreadsheet changed are applied, on top of the current winner. Rows whose content equals the original or the current winner write nothing. A device that lacks the revision a row was exported from cannot tell which cells changed, and applying the whole row could undo a newer change, so it skips the row with a warning. The edit reaches that device by sync from a device that has the original. Import applies these rows in the order of the revisions they were exported from, by the stored revisions' `recordedAt` then `revisionId`, so row order in the file never changes the result, even when a spreadsheet rounded the timestamps in the file. A row whose revision has a child with the row's content on the winner's line was applied by an earlier import, so it writes nothing, and a later edit of the entry stands.
- A row with a blank `entryId` becomes a new entry. It needs `performedAt` and either `practiceId` or the practice name. Its `entryId` is derived from the row's content, with `performedAt` read as its clock time without the offset, so importing the same file on two devices creates one entry, not two, even when the cell has no offset and the devices are in different time zones. Two added rows with identical practice, clock time, values, and note become one entry.
- A row with `deleted` set to 1 deletes the entry. A missing row means nothing, because a file from another device lacks rows for normal reasons.
- Import ignores edits to the reading columns.
- Before anything is saved, the practitioner sees every field change and confirms it. The preview is where a spreadsheet's damage, such as Tamil text turned into "?" or a dropped timezone offset, gets caught and rejected. If the log changed while the preview was open, confirming saves nothing and shows a new preview.
- A file that is mostly UTF-8 with a few bytes that are not is decoded line by line, and the preview names the lines read as Windows-1252.

## Considered options

- **One row per measure value.** A pivot table is easy to build, but one SCK entry becomes 9 lines, a row count overcounts sessions, and deleting one line in a spreadsheet produces a partial entry.
- **Revision key from the `recordedAt` text.** A spreadsheet that reformats the timestamp creates a new key, and two devices can end up with different data that never converges.
- **A sync server.** The project has no backend and no accounts. See [0002](./0002-no-backend-files-are-the-sync.md).

## Consequences

- The CSV grows with every edit. An entry edited five times has six rows.
- Spreadsheet totals must filter on `live = 1`, or they count superseded and deleted revisions.
- A conflict goes to the device with the later clock, so a device with a fast clock can win a conflict it should lose. The conflict report shows every such case.
- A "Same session" answer to a likely-duplicate flag keeps the entry with the smaller `entryId` and deletes the other. The rule reads nothing an edit can change, so two devices that answer separately delete the same entry. It does not keep the entry performed first. A device refuses the answer when either entry is already deleted there. When another device deleted the smaller-id entry and has not synced, both entries end deleted after the merge, and no conflict or flag shows it. The practitioner can restore either one from its history.
- A "Different sessions" answer to a likely-duplicate flag is a revision of the answered entry. When another device edited that entry and has not synced yet, the answer can win over the edit by `recordedAt`. The edit then shows as a conflict with Restore, so nothing is lost. This is decision Q40.
