# Practice tracking

Practice tracking is an offline web app for one Practitioner who logs the daily Isha yoga practices that Sadhguru teaches. It runs in the browser with no server and no account. The Log and the Config live in the browser's IndexedDB on each device. You move them between devices by exporting a Log CSV and a Config JSON on one device and importing them on the other.

The app is a static single-page app built with Vite, React, and TypeScript. It installs as a PWA and works offline after the first visit.

## Where the spec lives

- `GLOSSARY.md` defines every domain term: Practice, Step, Entry, Revision, Conflict, Routine, Mandala, and the rest. Code names and UI text use these terms.
- `docs/adr/0001-append-only-csv-of-revisions.md` defines the Log CSV format, the merge rule, and how import treats rows edited in a spreadsheet.
- `docs/adr/0002-no-backend-files-are-the-sync.md` records why exported files are the only sync.
- The JSDoc on each exported function under `src/domain`, `src/log`, and `src/store` is that function's contract.

## Run it

You need Node 22.12 or later.

	npm ci
	npm run dev

Vite prints the local URL. On first launch the app asks you to name the device.

## Test it

Run the type check and the unit tests:

	npx tsc -b
	npx vitest run

The end-to-end run drives the built app in Chromium as two devices, `phone` and `laptop`, each with its own IndexedDB. It covers logging, the Warm-up warning, Log export and import, a Conflict, a likely duplicate, a likely duplicate answered after another tab deleted one side, a spreadsheet edit, a Config import, a Routine with a Mandala, a reload, a device rename that creates no likely duplicate, a Routine ended and turned back on, a broken link hash, a decimal measure from a spreadsheet, the step buttons on a decimal measure, a failed device rename, a Catalog edit during a save, a second Save Catalog and a Discard during a save, keyboard selection on the heatmap, and the wide-screen navigation rail. It needs Chromium at `/usr/bin/chromium` and port 4317 free.

	npm run build
	npm run e2e

The script exits non-zero when any scenario fails. It saves 390x844 screenshots of every screen and every exported file to `/tmp/practice-tracking-e2e/`. The run lists each file it writes in `.practice-tracking-e2e-written` in that folder, and the next run deletes only the files on that list.

Set `E2E_PORT` and `E2E_OUT` to run two copies at once, for example from two worktrees.

## Deploy it

`.github/workflows/deploy.yml` deploys to GitHub Pages on every push to `main`. It runs `npm ci`, `npx tsc -b`, and `npx vitest run`, then builds with `BASE_PATH=/practice-tracking/` and publishes `dist`. Before the first run, set **Settings > Pages > Source** to **GitHub Actions** in the repository.

To check the Pages build locally:

	BASE_PATH=/practice-tracking/ npx vite build
	BASE_PATH=/practice-tracking/ npx vite preview

Then open `http://localhost:4173/practice-tracking/`.

## Icons

`public/favicon.svg` is the source icon. After you change it, run `node scripts/icons.mjs` to render the PNG icons that Android and iOS installs use.
