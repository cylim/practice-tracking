# No backend: exported files are the sync

The app is a static single-page app with no server and no accounts. It keeps the log and the config in the browser's IndexedDB on the web, and in local user files in the WeChat Mini Program. A practitioner moves data between devices by exporting one Sync file (`.jsonl`, full or delta, bundling Config and Revisions) and importing it on the other device, or exports an 8-column live CSV for spreadsheet review and edits. We chose this so the app runs offline, costs nothing to host, and never holds anyone's practice data.

## Consequences

- Clearing browser or Mini Program data deletes the log on that device. Only an exported Sync file protects it.
- Devices stay in step only when the practitioner exports and imports by hand.
