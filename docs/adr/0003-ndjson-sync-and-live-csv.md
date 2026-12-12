# Separate NDJSON sync from 8-column live CSV and index the log incrementally

ADR 0001 stored the full append-only revision history in a single wide CSV file with one column per measure and a per-row SHA-256 checksum. That design forced one file to serve both machine-to-machine sync and human spreadsheet editing, and it slowed down at 100,000 rows:

- A 39-column CSV with per-row SHA-256 took 930 ms to export and 1,324 ms to import at 100,000 rows.
- Every edit or delete left superseded rows in the CSV, so spreadsheet totals required filtering on `live = 1`.
- Device-to-device sync required exporting and importing two files, a Log CSV and a Config JSON.
- Recomputing winners, conflicts, duplicates, and weekly or monthly totals from scratch on every write took 157 ms to 350 ms per action at 100,000 rows, and rewriting a single JSON array in WeChat Mini Program rewrote 33 MB on every tap.

This ADR splits the file format by purpose and introduces an incremental in-memory index. The revision-based merge rules from ADR 0001 stay unchanged: union by `revisionId`, latest `recordedAt` with `revisionId` tie-break wins per `entryId`, and sibling revisions sharing a `parentRevisionId` surface as a Conflict.

## One-file NDJSON sync (`.jsonl`)

Device-to-device sync and backup use newline-delimited JSON (`practice-sync-<device>-<date>.jsonl`):

1. Line 1 is a metadata object with `"type": "meta"`, `"v": 2`, `"mode": "full"` or `"delta"`, optional `"since"`, `"exportedAt"`, `"device"`, `"deviceId"`, and the full `"config"` object (Catalog, Defaults, and Routines).
2. Lines 2 through N are compact single-line JSON Revision objects. Export omits default fields (`v: 1`, `parentRevisionId: null`, `deleted: false`, empty `values`, empty `note`, `pairedWith: null`) and import restores them.
3. Delta exports set `"mode": "delta"` and select Revisions using a monotonic local ingestion cursor (`lastSyncCursor`) recorded only after a v2 Sync export completes. Web IndexedDB maintains an auto-increment `sync_log` store written in the same transaction as `revisions` and snapshotted with the export in one transaction; WeChat uses the append-only JSONL length. Legacy v1 CSV `lastExportedAt` timestamps are ignored for delta selection until a v2 Full Sync completes. Late-imported Revisions from offline peers and confirmed spreadsheet edits get new cursor positions and travel in the next Delta Sync even when their authored `recordedAt` precedes the previous export. On Web, `<a download>` cannot report OS Save-dialog cancellation, so Full Sync remains available directly below Delta Sync; on WeChat, cancelling the share sheet preserves the previous cursor.
4. Import validates line 1 Config through `validateConfigObject` and each Revision through `parseRevisionObject`. Malformed lines become per-line errors without discarding valid Revisions. Confirming commits both incoming Revisions and any selected Config update in one atomic store operation guarded by both the Revision count basis and the Config basis; if either changed in another tab, the preview replans cleanly.

## Clean 8-column live CSV (`.csv`)

Spreadsheet export writes only live Entries (winning Revisions that are not deleted) in 8 fixed columns:

	date,time,tz,practice,minutes,values,note,entryId

- `date` is `YYYY-MM-DD`. `time` is `HH:MM` when seconds are zero, or `HH:MM:SS` otherwise.
- `tz` is the recorded UTC offset, formula-guarded with a leading apostrophe on export and unguarded on import.
- `practice` is the localized Practice name, disambiguated as `Name [practiceId]` when two Practices share the same display name, or the `practiceId` when unknown in the Catalog.
- `minutes` is the derived session duration for spreadsheet sums.
- `values` holds compact `key=value` pairs relative to `practiceId`, separated by `; `, such as `cycles=1` or `slow/cycles=3; fast/cycles=6`, formula-guarded on export and unguarded on import. Measure keys containing `%`, `;`, or `=` use percent-encoding, and colliding foreign keys carry a leading `/` so round-trips are lossless.
- `note` is Unicode NFC text, formula-guarded on export and unguarded on import.
- `entryId` identifies existing Entries. Blank `entryId` marks a new row added in a spreadsheet.

Both `encodeLogCsv` and `parseLogCsv` are synchronous with no per-row SHA-256 checksums. On import:

- A row with `entryId` is diffed in O(1) against the current live winner for that `entryId`. When Excel truncates non-zero seconds to `HH:MM` and date, hour, minute, and offset still match the winner, import keeps the winner's seconds. Unchanged rows write nothing. Changed rows append a new edit Revision and warn on non-ASCII `?` loss, Windows-1252 garbling, offset shifts, or values outside a measure's `allowed` list.
- A row with a blank `entryId` creates a new Entry with a deterministic `entryId` derived from its content. When `values` is blank, import fills the Practice's Defaults, or uses `minutes` for a single-minute Practice. Re-importing the same CSV creates nothing on the second pass.

## Incremental `LogIndex` and append-only storage

- `packages/core/src/domain/log-index.ts` builds `LogIndex` once at boot and patches it in O(1) per added Revision. It maintains `winners`, cached `instant` timestamps, per-day Entry lists (`byDay` and descending `sortedDays`), per-practice day counts for streaks and Mandalas, per-entry Conflicts, 30-minute UTC buckets for duplicate detection, and lazy incrementally updated weekly and monthly totals.
- Web (`web/src/store/db.ts`) upgrades IndexedDB to schema v3 (`recordedAt` index plus `sync_log` ingestion cursor store), reconciles cross-tab writes incrementally via `revisionsSinceCursor`, and commits Revisions and Config atomically in `commitImport`.
- WeChat Mini Program (`wechat-mini/miniprogram/services/wx-store.ts`) stores Revisions in append-only `practice-revisions.jsonl` via `FileSystemManager.appendFileSync`, migrating legacy `practice-revisions.json` once on first load.
- History on both Web and WeChat paginates through `LogIndex.historyPage` (50 Entries per page with a **Show older** button) so rendering stays bounded at 100,000 rows and WeChat `setData` stays well under its 1 MB limit.

## Consequences

- Sync files and spreadsheet CSV files are breaking changes from v1. No v1 importer is kept.
- Spreadsheets no longer carry deleted or superseded Revisions. Deleting an Entry happens in the app, not in CSV.
- Every core query (`Today`, `History` page 1, `Stats` heatmap, streaks, Mandalas, and totals) and every single-entry write runs in under 2 ms at 100,000 rows.
