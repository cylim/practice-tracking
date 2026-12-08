# No backend: exported files are the sync

The app is a static single-page app with no server and no accounts. It keeps the log and the config in the browser's IndexedDB. A practitioner moves data between devices by exporting the log as CSV and the config as JSON, then importing them on the other device. We chose this so the app runs offline, costs nothing to host, and never holds anyone's practice data.

## Consequences

- Clearing browser data deletes the log on that device. Only an exported file protects it.
- Devices stay in step only when the practitioner exports and imports by hand.
