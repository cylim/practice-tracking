# Practice tracking

Practice tracking is an offline app for one Practitioner who logs the daily Isha yoga practices that Sadhguru teaches. It runs on the web and as a WeChat Mini Program with no server and no account. Both versions offer English and Simplified Chinese. The web app defaults to English. The WeChat Mini Program defaults to Simplified Chinese.

On the web, the Log and the Config live in the browser's IndexedDB on each device. In the WeChat Mini Program, Revisions live in append-only `practice-revisions.jsonl` in WeChat's local user file storage and the Config lives in local storage. You move data between devices by exporting one Sync file (`.jsonl`, full or delta, containing both Revisions and Config) and importing it on the other device. You can also export a clean 8-column live CSV for spreadsheets.

## Repository layout

- `packages/core`: Shared TypeScript code with no DOM or Node dependencies. It holds domain types, incremental `LogIndex`, Catalog rules, NDJSON Sync and 8-column CSV codecs, Config JSON validation, merge and conflict logic, pure JS UTF-8 and Windows-1252 codecs, English and Chinese translations, formatting helpers, and the application controller.
- `web`: Static React PWA built with Vite and backed by IndexedDB (`web/src/store/db.ts`).
- `wechat-mini`: Native WeChat Mini Program backed by append-only WeChat local file storage (`wechat-mini/miniprogram/services/wx-store.ts`). It consumes the CommonJS bundle built from `packages/core`.
- `docs`: Architecture Decision Records.
- `e2e`: End-to-end Playwright suite for the web build.
- `scripts`: Build script for the WeChat core bundle and icon renderers.

## Where the spec lives

- `GLOSSARY.md` defines every domain term: Practice, Step, Entry, Revision, Conflict, Routine, Mandala, and the rest. Code names and UI text use these terms.
- `docs/adr/0001-append-only-csv-of-revisions.md` defines the revision model and merge rules.
- `docs/adr/0002-no-backend-files-are-the-sync.md` records why exported files are the only sync.
- `docs/adr/0003-ndjson-sync-and-live-csv.md` defines the v2 one-file NDJSON sync format, the 8-column live CSV format, and the incremental `LogIndex`.
- The JSDoc on each exported function under `packages/core/src/domain`, `packages/core/src/log`, and `packages/core/src/store` is that function's contract.

## Run the web app

You need Node 22.12 or later.

	npm ci
	npm run dev

Vite prints the local URL. On first launch the app asks you to name the device.

## Run the WeChat Mini Program

Build the shared core bundle into `wechat-mini/miniprogram/core/index.js`:

	npm run build:wechat

Open the `wechat-mini` folder in WeChat DevTools. See `wechat-mini/README.md` for details on the Mini Program setup and file sync.

## Test it

Run the type check, the linter, and the unit tests across `packages/core`, `web`, and `wechat-mini`:

	npm run typecheck
	npm run lint
	npm run test

The end-to-end run drives the built web app in Chromium as two devices, `phone` and `laptop`, each with its own IndexedDB. It covers logging, the Warm-up warning, Log export and import, a Conflict, a likely duplicate, a spreadsheet edit, a Config import, a Routine with a Mandala, a reload, a device rename, language switching between English and Chinese, keyboard selection on the heatmap, and the wide-screen navigation rail. It needs Chromium at `/usr/bin/chromium` and port 4317 free.

	npm run build
	npm run e2e

The script exits non-zero when any scenario fails. Each run saves 390x844 screenshots of every screen and every exported file to a new `run-` folder inside `/tmp/practice-tracking-e2e/`, and prints its path at the end. It never deletes anything, so clear old runs yourself.

Set `E2E_PORT` and `E2E_OUT` to run two copies at once, for example from two worktrees.

## Deploy the web app

`.github/workflows/deploy.yml` deploys to GitHub Pages on every push to `main`. It runs `npm ci`, `npx tsc -b`, and `npx vitest run`, then builds with `BASE_PATH=/practice-tracking/` and publishes `dist`. Before the first run, set **Settings > Pages > Source** to **GitHub Actions** in the repository.

To check the Pages build locally:

	BASE_PATH=/practice-tracking/ npx vite build
	BASE_PATH=/practice-tracking/ npx vite preview

Then open `http://localhost:4173/practice-tracking/`.

## Icons

`web/public/favicon.svg` is the source web icon. After you change it, run `node scripts/icons.mjs` to render the PNG icons for Android and iOS installs.

Run `node scripts/wechat-icons.mjs` to regenerate the 81x81 PNG tab bar icons in `wechat-mini/miniprogram/assets/icons/`.
