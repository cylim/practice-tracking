// End-to-end run against the built app in dist/. Build first: npm run build && npm run e2e.
// Two browser contexts, "phone" and "laptop", each with its own IndexedDB, sync by exporting
// and importing files, as docs/adr/0002-no-backend-files-are-the-sync.md describes.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { access, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.E2E_PORT ?? 4317)
const BASE = `http://localhost:${PORT}/`
/** E2E_OUT may name any directory, so each run writes into a new folder of its own inside it and deletes nothing. */
const OUT_ROOT = process.env.E2E_OUT ?? '/tmp/practice-tracking-e2e'
let OUT = ''
let FILES = ''
const TIMEZONE = 'Asia/Singapore'
/** Both devices start their clocks here, 10:00 local time on a Tuesday. */
const START = new Date('2026-12-08T10:00:00+08:00')
const MINUTE = 60_000

/** The v2 Spreadsheet CSV header: 8 fixed columns for live Entries. */
const EXPECTED_HEADER = ['date', 'time', 'tz', 'practice', 'minutes', 'values', 'note', 'entryId'].join(',')

// ---- Assertions ----

class AssertionError extends Error {}

function assert(condition, message) {
	if (!condition) throw new AssertionError(message)
}

function assertEqual(actual, expected, message) {
	const a = JSON.stringify(actual)
	const e = JSON.stringify(expected)
	if (a !== e) throw new AssertionError(`${message}\n    expected: ${e}\n    actual:   ${a}`)
}

/** Polls until the locator's text satisfies `ok`, then returns it. Fails with the last text seen. */
async function waitForText(locator, ok, message, timeout = 5000) {
	const end = Date.now() + timeout
	let last = null
	for (;;) {
		last = (await locator.count()) > 0 ? ((await locator.first().textContent()) ?? '') : null
		if (last !== null && ok(last)) return last
		if (Date.now() > end) throw new AssertionError(`${message}\n    last text: ${JSON.stringify(last)}`)
		await new Promise((r) => setTimeout(r, 50))
	}
}

async function waitForCount(locator, expected, message, timeout = 5000) {
	const end = Date.now() + timeout
	let n = -1
	for (;;) {
		n = await locator.count()
		if (n === expected) return
		if (Date.now() > end) throw new AssertionError(`${message}\n    expected count: ${expected}\n    actual count:   ${n}`)
		await new Promise((r) => setTimeout(r, 50))
	}
}

// ---- Devices ----

const pageErrors = []
let shotNumber = 0
/** Shared wall-clock time of both devices. Each context has its own fake clock, so `advance` moves them together. */
let clockTime = START.getTime()

async function advance(ms) {
	clockTime += ms
	for (const device of Object.values(devices)) await device.context.clock.fastForward(ms)
}

async function newDevice(browser, name) {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: TIMEZONE, locale: 'en-US', acceptDownloads: true })
	await context.clock.install({ time: clockTime })
	const page = await context.newPage()
	page.setDefaultTimeout(8000)
	page.on('pageerror', (e) => pageErrors.push(`${name}: ${e.message}`))
	page.on('console', (m) => {
		if (m.type() === 'error') pageErrors.push(`${name} console: ${m.text()}`)
	})
	await page.goto(BASE)
	return { name, context, page }
}

/** Saves what a 390x844 phone shows. `focus` scrolls that element into view first; otherwise the top of the screen. */
async function shot(device, label, focus) {
	shotNumber++
	const file = join(OUT, `${String(shotNumber).padStart(2, '0')}-${device.name}-${label}.png`)
	if (focus) await focus.evaluate((el) => el.scrollIntoView({ block: 'center' }))
	await device.page.screenshot({ path: file, animations: 'disabled' })
}

/** Saves a long screen as consecutive 390x844 views, top to bottom. */
async function shotPages(device, label) {
	const { height, view } = await device.page.evaluate(() => ({ height: document.documentElement.scrollHeight, view: window.innerHeight }))
	const step = view - 160
	for (let y = 0, part = 1; ; y += step, part++) {
		await device.page.evaluate((top) => window.scrollTo(0, top), y)
		await shot(device, `${label}-${part}`)
		if (y + view >= height) break
	}
	await device.page.evaluate(() => window.scrollTo(0, 0))
}

const byTestId = (device, id) => device.page.getByTestId(id)

async function openTab(device, tab) {
	await byTestId(device, `tab-${tab}`).click()
	await byTestId(device, `screen-${tab}`).waitFor()
}

/** Opens the form for a Practice from Today. */
async function openPracticeForm(device, practiceId) {
	await openTab(device, 'today')
	await byTestId(device, `practice-${practiceId}`).click()
	await byTestId(device, 'screen-entry').waitFor()
}

async function saveForm(device) {
	await byTestId(device, 'form-save').click()
	await byTestId(device, 'screen-entry').waitFor({ state: 'detached' })
}

/** Every History row as its visible text, newest first. */
async function historyRows(device) {
	await openTab(device, 'history')
	return device.page.locator('[data-testid^="entry-"]').evaluateAll((els) =>
		els.map((el) => ({ id: el.getAttribute('data-testid'), text: el.innerText.replace(/\s+/g, ' ').trim() })),
	)
}

async function rowsFor(device, practiceName) {
	return (await historyRows(device)).filter((r) => r.text.includes(practiceName))
}

async function openEntry(device, practiceName) {
	const rows = await rowsFor(device, practiceName)
	assertEqual(rows.length, 1, `${device.name}: History rows for ${practiceName}`)
	await byTestId(device, rows[0].id).click()
	await byTestId(device, 'screen-entry').waitFor()
}

async function download(device, testId) {
	const [file] = await Promise.all([device.page.waitForEvent('download'), byTestId(device, testId).click()])
	const path = await file.path()
	const buffer = await readFile(path)
	const name = file.suggestedFilename()
	await writeFile(join(FILES, `${device.name}-${shotNumber}-${name}`), buffer)
	return { name, buffer }
}

async function exportLog(device) {
	await openTab(device, 'sync')
	return download(device, 'export-sync')
}

async function exportCsv(device) {
	await openTab(device, 'sync')
	return download(device, 'export-log')
}

/** Picks the file on the Sync screen and waits for the preview. Returns the preview locator. */
async function previewLogImport(device, file) {
	await openTab(device, 'sync')
	const mimeType = file.name.endsWith('.jsonl') ? 'application/x-ndjson' : file.name.endsWith('.json') ? 'application/json' : 'text/csv'
	await byTestId(device, 'import-log-input').setInputFiles({ name: file.name, mimeType, buffer: file.buffer })
	const preview = byTestId(device, 'import-log-preview')
	await preview.waitFor()
	return preview
}

async function confirmLogImport(device) {
	await byTestId(device, 'import-log-confirm').click()
	await byTestId(device, 'import-log-preview').waitFor({ state: 'detached' })
}

async function syncLog(from, to, { applyConfig = false } = {}) {
	const file = await exportLog(from)
	await previewLogImport(to, file)
	const cfgToggle = byTestId(to, 'import-sync-apply-config')
	if (!applyConfig && (await cfgToggle.count()) > 0 && (await cfgToggle.isChecked())) {
		await cfgToggle.uncheck()
	}
	await confirmLogImport(to)
}

/**
 * Holds back every IndexedDB commit on the device: 'complete' listeners wait until the page calls
 * window.releaseCommits(), so a write stays pending while the test acts.
 */
async function holdCommits(device) {
	await device.page.evaluate(() => {
		const add = EventTarget.prototype.addEventListener
		const held = []
		let released = false
		IDBTransaction.prototype.addEventListener = function (type, listener, options) {
			const run = (e) => listener.call(this, e)
			const late = type === 'complete' ? (e) => (released ? run(e) : held.push(() => run(e))) : listener
			return add.call(this, type, late, options)
		}
		window.releaseCommits = () => {
			released = true
			delete IDBTransaction.prototype.addEventListener
			for (const run of held.splice(0)) run()
		}
	})
}

/** Adds a Practice with the Settings add form, which leaves the Catalog edit unsaved. */
async function addCatalogPractice(device, name) {
	await byTestId(device, 'catalog-practice-add').click()
	await byTestId(device, 'new-practice-name').fill(name)
	await byTestId(device, 'new-practice-add').click()
}

async function count(device, label) {
	const row = byTestId(device, 'import-counts').locator('.count', { hasText: label })
	return Number(await row.locator('dd').textContent())
}

// ---- Server ----

async function startServer() {
	const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
	let output = ''
	server.stdout.on('data', (d) => (output += d))
	server.stderr.on('data', (d) => (output += d))
	const end = Date.now() + 30_000
	for (;;) {
		if (server.exitCode !== null) throw new Error(`vite preview exited:\n${output}`)
		try {
			const res = await fetch(BASE)
			if (res.ok) return server
		} catch {
			// Not listening yet.
		}
		if (Date.now() > end) {
			stopServer(server)
			throw new Error(`vite preview did not start in 30 s:\n${output}`)
		}
		await new Promise((r) => setTimeout(r, 200))
	}
}

function stopServer(server) {
	try {
		process.kill(-server.pid, 'SIGTERM')
	} catch {
		// Already gone.
	}
}

// ---- Scenarios ----

const results = []
const devices = {}

async function scenario(id, title, run) {
	const started = Date.now()
	try {
		await run()
		results.push({ id, title, ok: true })
		console.log(`PASS ${id}. ${title} (${Date.now() - started} ms)`)
	} catch (error) {
		results.push({ id, title, ok: false, error })
		console.log(`FAIL ${id}. ${title}\n  ${String(error instanceof AssertionError ? error.message : error.stack).replace(/\n/g, '\n  ')}`)
		for (const device of Object.values(devices)) {
			await device.page.screenshot({ path: join(OUT, `failure-${id}-${device.name}.png`), fullPage: true }).catch(() => {})
		}
	}
}

async function main() {
	try {
		await access(join(ROOT, 'dist', 'index.html'))
	} catch {
		console.error('dist/index.html is missing. Run npm run build first.')
		process.exit(1)
	}
	await mkdir(OUT_ROOT, { recursive: true })
	OUT = await mkdtemp(join(OUT_ROOT, 'run-'))
	FILES = join(OUT, 'files')
	await mkdir(FILES)
	const server = await startServer()
	// The server runs detached, so it outlives this process unless stopped. Stop it however the run ends.
	try {
		const executablePath =
			process.env.CHROMIUM_PATH ||
			['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => existsSync(p))
		const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true })
		try {
			await runScenarios(browser)
		} finally {
			await browser.close()
		}
	} finally {
		stopServer(server)
	}

	const failed = results.filter((r) => !r.ok)
	console.log(`\n${results.length - failed.length} of ${results.length} scenarios passed. Screenshots: ${OUT}`)
	process.exit(failed.length === 0 ? 0 : 1)
}

async function runScenarios(browser) {
	await scenario('a', 'Phone first launch names the device and shows Today', async () => {
		const phone = (devices.phone = await newDevice(browser, 'phone'))
		await byTestId(phone, 'device-name-input').waitFor()
		await shot(phone, 'name-device')
		await byTestId(phone, 'device-name-input').fill('phone')
		await byTestId(phone, 'device-name-save').click()
		await byTestId(phone, 'screen-today').waitFor()
		assert(await byTestId(phone, 'tab-today').isVisible(), 'phone: the tab bar is visible on Today')
		await shot(phone, 'today-empty')
	})

	await scenario('b', 'Warm-up warning: none after Surya Kriya, shown without it, never blocks', async () => {
		const phone = devices.phone
		await openPracticeForm(phone, 'surya-kriya')
		assertEqual(await byTestId(phone, 'measure-surya-kriya/cycles').inputValue(), '1', 'Surya Kriya Default Cycles')
		await shot(phone, 'form-surya-kriya')
		await saveForm(phone)
		await advance(MINUTE)

		await openPracticeForm(phone, 'surya-shakti')
		await byTestId(phone, 'measure-surya-shakti/slow/cycles').fill('0')
		await byTestId(phone, 'measure-surya-shakti/fast/cycles').fill('12')
		assertEqual(await byTestId(phone, 'warmup-warning').count(), 0, 'Warm-up warning after a Surya Kriya the same day')
		await shot(phone, 'form-surya-shakti-warmed-up')
		await saveForm(phone)
		const toast = await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Logged Surya Shakti'), 'toast after logging Surya Shakti')
		assert(!toast.includes('slow Cycles'), `toast has no Warm-up warning, got ${JSON.stringify(toast)}`)

		await openEntry(phone, 'Surya Kriya')
		await shot(phone, 'form-edit-surya-kriya')
		await byTestId(phone, 'form-delete').click()
		await byTestId(phone, 'screen-history').waitFor()
		assertEqual((await rowsFor(phone, 'Surya Kriya')).length, 0, 'Surya Kriya rows after delete')
		await advance(10 * MINUTE)

		await openPracticeForm(phone, 'surya-shakti')
		await byTestId(phone, 'measure-surya-shakti/slow/cycles').fill('0')
		await byTestId(phone, 'measure-surya-shakti/fast/cycles').fill('12')
		await waitForText(
			byTestId(phone, 'warmup-warning'),
			(t) => t.trim() === 'Do 3 slow Cycles or 1 Surya Kriya before fast Surya Shakti.',
			'Warm-up warning text without a Surya Kriya',
		)
		await shot(phone, 'form-surya-shakti-warning')
		assert(await byTestId(phone, 'form-save').isEnabled(), 'Save is enabled while the Warm-up warning shows')
		await saveForm(phone)
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Logged Surya Shakti') && t.includes('slow Cycles'), 'toast carries the Warm-up warning')
		await shot(phone, 'today-toast-warning')
		assertEqual((await rowsFor(phone, 'Surya Shakti')).length, 2, 'Surya Shakti rows in History')
	})

	await scenario('c', 'SCK form: Naga Kriya 4, 6, 8 only, Mahath Prana Kriya always 3 Cycles', async () => {
		const phone = devices.phone
		await openPracticeForm(phone, 'sck')
		const naga = phone.page.locator('[data-testid^="measure-sck/naga/repetitions-"]')
		assertEqual(await naga.evaluateAll((els) => els.map((el) => el.getAttribute('value'))), ['4', '6', '8'], 'Naga Kriya choices')
		assert(await byTestId(phone, 'measure-sck/naga/repetitions-8').isChecked(), 'Naga Kriya Default 8 is chosen')
		const mahath = phone.page.locator('li.step', { hasText: 'Mahath Prana Kriya' })
		assertEqual((await mahath.locator('.hint').textContent())?.trim(), 'Always 3 Cycles', 'Mahath Prana Kriya hint')
		assertEqual(await byTestId(phone, 'measure-sck/mahath-prana/repetitions').inputValue(), '15', 'Mahath Prana Kriya Default Repetitions')
		await shotPages(phone, 'form-sck')
		await saveForm(phone)
		assertEqual((await rowsFor(phone, 'Shakti Chalana Kriya')).length, 1, 'SCK rows in History')
		await shot(phone, 'history')
	})

	await scenario('d', 'Phone exports Sync (.jsonl) and 8-column CSV; laptop imports Sync and shows the same Entries', async () => {
		const phone = devices.phone
		const csvFile = await exportCsv(phone)
		assertEqual([...csvFile.buffer.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'CSV UTF-8 byte-order mark')
		const csvText = csvFile.buffer.subarray(3).toString('utf8')
		assertEqual(csvText.split('\r\n')[0], EXPECTED_HEADER, 'v2 8-column CSV header line')

		const file = await exportLog(phone)
		assert(file.name.endsWith('.jsonl'), `Sync file name ${file.name}`)
		const syncLines = file.buffer.toString('utf8').trim().split('\n')
		const meta = JSON.parse(syncLines[0])
		assertEqual(meta.type, 'meta', 'Sync line 1 meta type')
		assertEqual(meta.v, 2, 'Sync format version 2')
		assertEqual(meta.mode, 'full', 'First sync export is full')
		assert(Boolean(meta.config?.catalog), 'Sync meta bundles Config')
		await shot(phone, 'sync-after-export')

		const laptop = (devices.laptop = await newDevice(browser, 'laptop'))
		await byTestId(laptop, 'device-name-input').fill('laptop')
		await byTestId(laptop, 'device-name-save').click()
		await byTestId(laptop, 'screen-today').waitFor()

		const preview = await previewLogImport(laptop, file)
		// Surya Kriya (logged and deleted), two Surya Shakti, one SCK.
		assertEqual(await count(laptop, 'New Revisions from other devices'), 5, 'incoming Revisions')
		const changes = preview.locator('[data-testid="import-changes"] > li')
		const listed = await changes.evaluateAll((els) => els.map((el) => el.innerText.replace(/\s+/g, ' ')))
		assertEqual(listed.length, 3, `new Entries in the preview: ${JSON.stringify(listed)}`)
		assert(listed.every((t) => t.includes('New')), `every listed Entry is tagged New: ${JSON.stringify(listed)}`)
		assertEqual(listed.filter((t) => t.includes('Surya Shakti')).length, 2, 'Surya Shakti Entries in the preview')
		assertEqual(listed.filter((t) => t.includes('Shakti Chalana Kriya')).length, 1, 'SCK Entries in the preview')
		await shotPages(laptop, 'sync-import-preview')
		await confirmLogImport(laptop)

		const onLaptop = await historyRows(laptop)
		await shot(laptop, 'history-after-import')
		assertEqual(onLaptop, await historyRows(phone), 'laptop History equals phone History')
	})

	await scenario('e', 'Conflict: phone edits, laptop deletes, both see one Conflict, a restore converges', async () => {
		const { phone, laptop } = devices
		await openEntry(phone, 'Shakti Chalana Kriya')
		await byTestId(phone, 'measure-sck/naga/repetitions-6').check()
		assert(await byTestId(phone, 'measure-sck/naga/repetitions-6').isChecked(), 'Naga Kriya 6 is chosen')
		await saveForm(phone)

		// The laptop's change comes a minute later, so its delete is the current version on both.
		await advance(MINUTE)
		await openEntry(laptop, 'Shakti Chalana Kriya')
		await byTestId(laptop, 'form-delete').click()
		await byTestId(laptop, 'screen-history').waitFor()

		const fromPhone = await exportLog(phone)
		const fromLaptop = await exportLog(laptop)
		await previewLogImport(phone, fromLaptop)
		await shot(phone, 'sync-import-preview-conflict', byTestId(phone, 'import-counts'))
		await confirmLogImport(phone)
		await previewLogImport(laptop, fromPhone)
		await confirmLogImport(laptop)

		const phoneRows = await historyRows(phone)
		assertEqual(await historyRows(laptop), phoneRows, 'laptop History equals phone History after the exchange')
		assertEqual(phoneRows.filter((r) => r.text.includes('Shakti Chalana Kriya')).length, 0, 'SCK is deleted, the later change')

		for (const device of [phone, laptop]) {
			await openTab(device, 'sync')
			await waitForCount(device.page.locator('[data-testid^="conflict-e"]'), 1, `${device.name}: Conflicts on the Sync screen`)
			await shot(device, 'sync-conflict', device.page.locator('[data-testid^="conflict-e"]'))
		}

		const restore = phone.page.locator('[data-testid^="conflict-restore-"]')
		await waitForCount(restore, 1, 'phone: Restore buttons on the Conflict')
		const restoreCard = phone.page.locator('.rev-card', { has: restore })
		assert(((await restoreCard.textContent()) ?? '').includes('Naga Kriya 6'), 'the Revision offered for Restore is the edit with Naga Kriya 6')
		await restore.click()
		await waitForCount(phone.page.locator('[data-testid^="conflict-e"]'), 0, 'phone: open Conflicts after Restore')

		await syncLog(phone, laptop)
		await waitForCount(laptop.page.locator('[data-testid^="conflict-e"]'), 0, 'laptop: open Conflicts after the sync')
		for (const device of [phone, laptop]) {
			const sck = await rowsFor(device, 'Shakti Chalana Kriya')
			assertEqual(sck.length, 1, `${device.name}: SCK rows`)
			assert(sck[0].text.includes('Naga Kriya 6'), `${device.name}: SCK shows Naga Kriya 6, got ${JSON.stringify(sck[0].text)}`)
		}
		assertEqual(await historyRows(laptop), await historyRows(phone), 'laptop History equals phone History after the restore')
	})

	await scenario('f', 'Likely duplicate: Shoonya two minutes apart, answered Same session on the phone', async () => {
		const { phone, laptop } = devices
		await openPracticeForm(phone, 'shoonya')
		await byTestId(phone, 'performed-at').fill('2026-12-08T08:00')
		await shot(phone, 'form-shoonya')
		await saveForm(phone)
		await openPracticeForm(laptop, 'shoonya')
		await byTestId(laptop, 'performed-at').fill('2026-12-08T08:02')
		await saveForm(laptop)

		await syncLog(phone, laptop)
		await syncLog(laptop, phone)
		for (const device of [phone, laptop]) {
			await openTab(device, 'sync')
			await waitForCount(device.page.locator('[data-testid^="duplicate-e"]'), 1, `${device.name}: likely duplicates`)
		}
		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'badge-duplicates'), (t) => t.includes('1 likely duplicate'), 'phone: Today badge for the likely duplicate')
		await openTab(phone, 'sync')
		await shot(phone, 'sync-duplicate', phone.page.locator('[data-testid^="duplicate-e"]'))

		await phone.page.locator('[data-testid^="duplicate-same-"]').click()
		await waitForCount(phone.page.locator('[data-testid^="duplicate-e"]'), 0, 'phone: likely duplicates after Same session')
		await syncLog(phone, laptop)
		await waitForCount(laptop.page.locator('[data-testid^="duplicate-e"]'), 0, 'laptop: likely duplicates after the sync')
		for (const device of [phone, laptop]) {
			assertEqual((await rowsFor(device, 'Shoonya Meditation')).length, 1, `${device.name}: Shoonya rows`)
		}
	})

	await scenario('g', 'Spreadsheet edit: a changed cell and a new row import once, and a second import changes nothing', async () => {
		const { phone, laptop } = devices
		const exported = await exportCsv(phone)
		const text = exported.buffer.subarray(3).toString('utf8')
		const lines = text.split('\r\n')
		assertEqual(lines.at(-1), '', 'the file ends with CRLF')
		assertEqual(lines[0], EXPECTED_HEADER, 'v2 8-column CSV header')
		const target = lines.findIndex((l, i) => i > 0 && l.includes(',Surya Shakti,') && l.includes('fast/cycles=12'))
		assert(target > 0, 'a live Surya Shakti row with fast/cycles=12 in the CSV export')
		lines[target] = lines[target].replace('fast/cycles=12', 'fast/cycles=21')

		lines.splice(lines.length - 1, 0, "2026-12-08,06:15,'+08:00,Shoonya Meditation,17,minutes=17,,")
		const edited = { name: 'practice-entries-edited.csv', buffer: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(lines.join('\r\n'), 'utf8')]) }
		await writeFile(join(FILES, edited.name), edited.buffer)

		const preview = await previewLogImport(laptop, edited)
		assertEqual(await count(laptop, 'Spreadsheet edits to save'), 2, 'spreadsheet edits in the preview')
		const listed = await preview.locator('[data-testid="import-changes"] > li').evaluateAll((els) => els.map((el) => el.innerText.replace(/\s+/g, ' ')))
		const surya = listed.filter((t) => t.includes('Surya Shakti'))
		assertEqual(surya.length, 1, `Surya Shakti changes in the preview: ${JSON.stringify(listed)}`)
		assert(/12\s*→\s*21/.test(surya[0]), `the preview shows fast 12 → 21, got ${JSON.stringify(surya[0])}`)
		const shoonya = listed.filter((t) => t.includes('Shoonya Meditation'))
		assertEqual(shoonya.length, 1, `Shoonya changes in the preview: ${JSON.stringify(listed)}`)
		assert(shoonya[0].includes('New') && shoonya[0].includes('17'), `the preview shows the new 17-minute Shoonya Entry, got ${JSON.stringify(shoonya[0])}`)
		assertEqual(await byTestId(laptop, 'import-errors').count(), 0, 'row errors in the preview')
		await shot(laptop, 'sync-import-spreadsheet-preview', byTestId(laptop, 'import-changes'))
		await confirmLogImport(laptop)

		const suryaRows = await rowsFor(laptop, 'Surya Shakti')
		assertEqual(suryaRows.filter((r) => r.text.includes('Fast 21')).length, 1, `laptop: Surya Shakti with Fast 21 in ${JSON.stringify(suryaRows)}`)
		const shoonyaRows = await rowsFor(laptop, 'Shoonya Meditation')
		assertEqual(shoonyaRows.length, 2, 'laptop: Shoonya rows after the import')
		assert(shoonyaRows.some((r) => r.text.includes('17')), `laptop: the 17-minute Shoonya Entry in ${JSON.stringify(shoonyaRows)}`)
		await shot(laptop, 'history-after-spreadsheet')

		const again = await previewLogImport(laptop, edited)
		assertEqual(await again.locator('[data-testid="import-changes"]').count(), 0, 'Entries changed by the second import')
		assert(((await again.textContent()) ?? '').includes('No Entry on this device changes.'), 'the second preview says nothing changes')
		assertEqual(await count(laptop, 'Spreadsheet edits to save'), 0, 'spreadsheet edits in the second preview')
		assertEqual(await count(laptop, 'New Revisions from other devices'), 0, 'incoming Revisions in the second preview')
		assertEqual((await byTestId(laptop, 'import-log-confirm').textContent())?.trim(), 'Nothing to import', 'confirm label on the second preview')
		await shot(laptop, 'sync-import-nothing', byTestId(laptop, 'import-log-preview'))
		await byTestId(laptop, 'import-log-cancel').click()
		assertEqual((await rowsFor(laptop, 'Shoonya Meditation')).length, 2, 'laptop: Shoonya rows after the second preview')
	})

	await scenario('h', 'Config: a rename on the phone travels to the laptop and old Entries follow it', async () => {
		const { phone, laptop } = devices
		await openTab(phone, 'settings')
		await byTestId(phone, 'edit-practice-shoonya').locator('summary').click()
		await byTestId(phone, 'practice-name-shoonya').fill('Shoonya')
		await shot(phone, 'settings-rename', byTestId(phone, 'practice-name-shoonya'))
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast')

		await openTab(phone, 'sync')
		const config = await download(phone, 'export-config')
		assert(config.name.endsWith('.json'), `Config file name ${config.name}`)

		await openTab(laptop, 'sync')
		await byTestId(laptop, 'import-log-input').setInputFiles({ name: config.name, mimeType: 'application/json', buffer: config.buffer })
		await byTestId(laptop, 'import-config-preview').waitFor()
		const lines = await byTestId(laptop, 'import-config-lines').locator('li').allTextContents()
		assertEqual(lines, ['Rename Practice shoonya: Shoonya Meditation → Shoonya'], 'Config preview lines')
		await shot(laptop, 'sync-config-preview', byTestId(laptop, 'import-config-preview'))
		await byTestId(laptop, 'import-config-confirm').click()
		await byTestId(laptop, 'import-config-preview').waitFor({ state: 'detached' })

		await openTab(laptop, 'today')
		assertEqual((await byTestId(laptop, 'practice-shoonya').textContent())?.trim(), 'Shoonya', 'laptop: Shoonya button on Today')
		const rows = await historyRows(laptop)
		assertEqual(rows.filter((r) => r.text.includes('Shoonya Meditation')).length, 0, 'laptop: rows still named Shoonya Meditation')
		const names = await laptop.page.locator('.entry-practice').allTextContents()
		assertEqual(names.filter((n) => n === 'Shoonya').length, 2, 'laptop: Shoonya Entries under the new name')
	})

	await scenario('i', 'Routine: Shambhavi twice a day with a 40-day Mandala', async () => {
		const phone = devices.phone
		await openTab(phone, 'settings')
		await byTestId(phone, 'routine-add').click()
		await byTestId(phone, 'routine-practice').selectOption('shambhavi')
		await byTestId(phone, 'routine-times').fill('2')
		await byTestId(phone, 'routine-mandala').check()
		assertEqual(await byTestId(phone, 'routine-mandala-days').inputValue(), '40', 'Mandala days Default')
		await shot(phone, 'settings-routine-form', byTestId(phone, 'routine-form'))
		await byTestId(phone, 'routine-save').click()
		await byTestId(phone, 'routine-shambhavi').waitFor()
		await shot(phone, 'settings-routine', byTestId(phone, 'routine-shambhavi'))

		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '0 of 2', 'Shambhavi before logging')
		await shot(phone, 'today-routine')
		await byTestId(phone, 'routine-log-shambhavi').click()
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '1 of 2', 'Shambhavi after one tap')
		await byTestId(phone, 'routine-log-shambhavi').click()
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'Shambhavi after two taps')
		await shot(phone, 'today-routine-done')

		await openTab(phone, 'stats')
		assertEqual((await byTestId(phone, 'streak-shambhavi').locator('.streak-num').textContent())?.trim(), '1', 'Shambhavi Streak')
		const mandala = (await byTestId(phone, 'mandala-shambhavi').innerText()).replace(/\s+/g, ' ')
		assert(mandala.includes('Day 1 of 40'), `Mandala progress reads Day 1 of 40, got ${JSON.stringify(mandala)}`)
		assert(mandala.includes('1 day met'), `Mandala progress counts 1 day met, got ${JSON.stringify(mandala)}`)
		await shotPages(phone, 'stats')
	})

	await scenario('j', 'Reload keeps the data on every device', async () => {
		for (const device of Object.values(devices)) {
			const before = await historyRows(device)
			assert(before.length > 0, `${device.name}: History before reload is not empty`)
			await device.page.reload()
			await byTestId(device, 'screen-history').waitFor()
			assertEqual(await historyRows(device), before, `${device.name}: History after reload`)
			await openTab(device, 'settings')
			assertEqual(await byTestId(device, 'device-name-input').inputValue(), device.name, `${device.name}: device name after reload`)
		}
		await openTab(devices.phone, 'today')
		await waitForText(byTestId(devices.phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'phone: Shambhavi Routine after reload')
		await openTab(devices.laptop, 'today')
		assertEqual((await byTestId(devices.laptop, 'practice-shoonya').textContent())?.trim(), 'Shoonya', 'laptop: renamed Practice after reload')
	})

	await scenario('m', 'Undo: a logged Entry and a quick-logged Routine are deleted, and an undone delete returns without a Conflict', async () => {
		const phone = devices.phone
		const undo = async () => {
			await byTestId(phone, 'toast-action').click()
			await byTestId(phone, 'toast').waitFor({ state: 'detached' })
		}
		await openPracticeForm(phone, 'isha-kriya')
		await saveForm(phone)
		await undo()
		await openTab(phone, 'history')
		await waitForCount(phone.page.locator('[data-testid^="entry-"]', { hasText: 'Isha Kriya' }), 0, 'phone: Isha Kriya rows in History after Undo')

		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'Shambhavi before the quick Log')
		await byTestId(phone, 'routine-log-shambhavi').click()
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '3 of 2', 'Shambhavi after the quick Log')
		await undo()
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'Shambhavi after Undo of the quick Log')

		await openPracticeForm(phone, 'isha-kriya')
		await saveForm(phone)
		await advance(MINUTE)
		await openEntry(phone, 'Isha Kriya')
		await byTestId(phone, 'form-delete').click()
		await byTestId(phone, 'screen-history').waitFor()
		await undo()
		await waitForCount(phone.page.locator('[data-testid^="entry-"]', { hasText: 'Isha Kriya' }), 1, 'phone: Isha Kriya rows after Undo of a delete')
		await openTab(phone, 'sync')
		await waitForCount(phone.page.locator('[data-testid^="conflict-e"]'), 0, 'phone: open Conflicts after Undo of a delete')
		await waitForCount(phone.page.locator('[data-testid^="conflict-resolved-e"]', { hasText: 'Isha Kriya' }), 0, 'phone: resolved Isha Kriya Conflicts after Undo of a delete')
	})

	await scenario('n', 'A Log import confirmed after another tab changed the Log plans again, and the confirmed edit wins', async () => {
		const laptop = devices.laptop
		const exported = await exportCsv(laptop)
		const lines = exported.buffer.subarray(3).toString('utf8').split('\r\n')
		const target = lines.findIndex((l, i) => i > 0 && l.includes('minutes=17'))
		assert(target > 0, 'a live 17-minute Shoonya row in the laptop CSV export')
		lines[target] = lines[target].replace('minutes=17', 'minutes=20')
		const edited = { name: 'practice-entries-shoonya-20.csv', buffer: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(lines.join('\r\n'), 'utf8')]) }
		const preview = await previewLogImport(laptop, edited)
		assert(/17\s*→\s*20/.test((await preview.locator('[data-testid="import-changes"]').innerText()) ?? ''), 'the first preview shows Shoonya 17 → 20')

		await advance(MINUTE)
		const tab = { name: 'laptop-tab2', context: laptop.context, page: await laptop.context.newPage() }
		tab.page.on('pageerror', (e) => pageErrors.push(`laptop tab 2: ${e.message}`))
		await tab.page.goto(BASE)
		await byTestId(tab, 'screen-today').waitFor()
		await openTab(tab, 'history')
		await tab.page.locator('[data-testid^="entry-"]', { hasText: '17' }).click()
		await byTestId(tab, 'screen-entry').waitFor()
		await byTestId(tab, 'measure-shoonya/minutes').fill('25')
		await saveForm(tab)
		await tab.page.close()
		await advance(MINUTE)

		await byTestId(laptop, 'import-log-confirm').click()
		await byTestId(laptop, 'import-log-replanned').waitFor()
		const again = await byTestId(laptop, 'import-changes').innerText()
		assert(/25\s*→\s*20/.test(again), `the new preview shows Shoonya 25 → 20, got ${JSON.stringify(again)}`)
		await shot(laptop, 'sync-import-replanned', byTestId(laptop, 'import-log-preview'))
		await confirmLogImport(laptop)
		const shoonya = await rowsFor(laptop, 'Shoonya')
		assert(shoonya.some((r) => r.text.includes('20 min')), `laptop: the confirmed 20-minute Shoonya in ${JSON.stringify(shoonya)}`)
		assert(!shoonya.some((r) => r.text.includes('25 min')), `laptop: no 25-minute Shoonya in ${JSON.stringify(shoonya)}`)
		await openTab(laptop, 'sync')
		await waitForCount(laptop.page.locator('[data-testid^="conflict-e"]'), 0, 'laptop: open Conflicts after the import')
	})

	await scenario('o', 'An Entry of a Practice missing from the Catalog can be read and deleted; an unsaved Catalog edit survives a tab switch', async () => {
		const { phone, laptop } = devices
		await openTab(phone, 'settings')
		await byTestId(phone, 'catalog-practice-add').click()
		await byTestId(phone, 'new-practice-name').fill('Kapalbhati')
		await byTestId(phone, 'new-practice-add').click()
		await byTestId(phone, 'catalog-save').waitFor()
		await openTab(phone, 'today')
		await openTab(phone, 'settings')
		assert(await byTestId(phone, 'catalog-save').isVisible(), 'phone: the unsaved Catalog edit is still there after a tab switch')
		await byTestId(phone, 'edit-practice-kapalbhati').waitFor()
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast')

		await openPracticeForm(phone, 'kapalbhati')
		await saveForm(phone)
		const rawSync = await exportLog(phone)
		// Strip embedded config so laptop imports only Revisions without the new Practice in its Catalog.
		const revOnlyLines = rawSync.buffer.toString('utf8').trim().split('\n').slice(1)
		const revOnlyFile = { name: 'revisions-only.jsonl', buffer: Buffer.from(`${revOnlyLines.join('\n')}\n`, 'utf8') }
		const preview = await previewLogImport(laptop, revOnlyFile)
		const warnings = await byTestId(laptop, 'import-warnings').innerText()
		assert(warnings.includes('kapalbhati'), `laptop: the preview warns about the unknown Practice, got ${JSON.stringify(warnings)}`)
		assert((await preview.innerText()).includes('kapalbhati/minutes 1'), 'laptop: the preview shows the unknown Practice values')
		await confirmLogImport(laptop)

		const rows = await rowsFor(laptop, 'kapalbhati')
		assertEqual(rows.length, 1, 'laptop: kapalbhati rows in History')
		assert(rows[0].text.includes('kapalbhati/minutes 1'), `laptop: the kapalbhati row shows its value, got ${JSON.stringify(rows[0].text)}`)
		await byTestId(laptop, rows[0].id).click()
		await byTestId(laptop, 'unknown-practice').waitFor()
		await shot(laptop, 'entry-unknown-practice')
		await byTestId(laptop, 'form-delete').click()
		await byTestId(laptop, 'screen-history').waitFor()
		await waitForCount(laptop.page.locator('[data-testid^="entry-"]', { hasText: 'kapalbhati' }), 0, 'laptop: kapalbhati rows after Delete')
	})

	await scenario('p', 'Import preview calls an incoming edit of an Entry deleted here Restored, not New', async () => {
		const { phone, laptop } = devices
		await syncLog(phone, laptop)
		await openEntry(phone, 'Isha Kriya')
		await byTestId(phone, 'form-delete').click()
		await byTestId(phone, 'screen-history').waitFor()
		await advance(MINUTE)
		await openEntry(laptop, 'Isha Kriya')
		await byTestId(laptop, 'measure-isha-kriya/times').fill('2')
		await saveForm(laptop)
		const preview = await previewLogImport(phone, await exportLog(laptop))
		const item = preview.locator('[data-testid="import-changes"] > li', { hasText: 'Isha Kriya' })
		const text = (await item.innerText()).replace(/\s+/g, ' ')
		assert(text.includes('Restored'), `phone: the preview says the Entry is restored, got ${JSON.stringify(text)}`)
		assert(!text.includes('New'), `phone: the preview does not call the Entry New, got ${JSON.stringify(text)}`)
		assert(/1\s*→\s*2/.test(text), `phone: the preview shows times 1 → 2, got ${JSON.stringify(text)}`)
		await shot(phone, 'sync-import-restored', item)
		await byTestId(phone, 'import-log-cancel').click()
	})

	await scenario('q', 'Catalog: a value outside new allowed values stays shown, and a hidden Group leaves every Practice picker', async () => {
		const phone = devices.phone
		await openPracticeForm(phone, 'sck')
		await saveForm(phone)

		await openTab(phone, 'settings')
		const sck = byTestId(phone, 'edit-practice-sck')
		await sck.locator('summary').click()
		const naga = sck.locator('.cat-step').nth(6)
		await naga.getByLabel('Allowed values').fill('4, 6')
		await naga.getByLabel('Default').fill('6')
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast after the allowed values change')

		const rows = (await rowsFor(phone, 'Shakti Chalana Kriya')).filter((r) => r.text.includes('Naga Kriya 8'))
		assertEqual(rows.length, 1, 'phone: SCK rows with Naga Kriya 8')
		await byTestId(phone, rows[0].id).click()
		await byTestId(phone, 'screen-entry').waitFor()
		assert(await byTestId(phone, 'measure-sck/naga/repetitions-8').isChecked(), 'phone: the old Naga Kriya 8 is shown and chosen')
		assert(await byTestId(phone, 'measure-sck/naga/repetitions-outside').isVisible(), 'phone: the form says 8 is outside the allowed values')
		await shot(phone, 'form-naga-outside', byTestId(phone, 'measure-sck/naga/repetitions'))
		await byTestId(phone, 'form-back').click()

		await openTab(phone, 'settings')
		const sck2 = byTestId(phone, 'edit-practice-sck')
		await sck2.locator('summary').click()
		const naga2 = sck2.locator('.cat-step').nth(6)
		await naga2.getByLabel('Allowed values').fill('4, 6, 8')
		await naga2.getByLabel('Default').fill('8')
		const group = byTestId(phone, 'group-kriyas-and-meditations')
		await group.locator('.cat-row').first().getByLabel('Hide').check()
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast after hiding the Group')

		await openPracticeForm(phone, 'surya-kriya')
		const offered = await byTestId(phone, 'practice-select').locator('option').evaluateAll((els) => els.map((el) => el.getAttribute('value')))
		assert(!offered.includes('shambhavi') && !offered.includes('sck'), `phone: the New Entry Practice list leaves out the hidden Group, got ${JSON.stringify(offered)}`)
		await byTestId(phone, 'form-back').click()
		await openTab(phone, 'settings')
		await byTestId(phone, 'routine-add').click()
		const routineOptions = await byTestId(phone, 'routine-practice').locator('option').evaluateAll((els) => els.map((el) => el.getAttribute('value')))
		assert(!routineOptions.includes('shambhavi'), `phone: the Routine Practice list leaves out the hidden Group, got ${JSON.stringify(routineOptions)}`)
		await byTestId(phone, 'routine-form').getByRole('button', { name: 'Cancel' }).click()

		await byTestId(phone, 'group-kriyas-and-meditations').locator('.cat-row').first().getByLabel('Hide').uncheck()
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast after showing the Group')
	})

	await scenario('r', 'A renamed phone stays one device: Shoonya 10 minutes after one logged under the old name is no likely duplicate', async () => {
		const { phone, laptop } = devices
		const shoonyaBefore = (await rowsFor(laptop, 'Shoonya')).length
		await openPracticeForm(phone, 'shoonya')
		await byTestId(phone, 'performed-at').fill('2026-12-08T09:00')
		await saveForm(phone)

		await openTab(phone, 'settings')
		await byTestId(phone, 'device-name-input').fill('pixel')
		await byTestId(phone, 'device-name-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Device renamed'), 'phone: Device renamed toast')
		await shot(phone, 'settings-renamed', byTestId(phone, 'device-name-input'))

		await openPracticeForm(phone, 'shoonya')
		await byTestId(phone, 'performed-at').fill('2026-12-08T09:10')
		await saveForm(phone)

		const file = await exportLog(phone)
		const revs = file.buffer
			.toString('utf8')
			.trim()
			.split('\n')
			.slice(1)
			.map((l) => JSON.parse(l))
		const idsOf = (name) => [...new Set(revs.filter((r) => r.device === name).map((r) => r.deviceId))]
		const phoneIds = idsOf('phone')
		assertEqual(phoneIds.length, 1, `one deviceId on Revisions named phone, got ${JSON.stringify(phoneIds)}`)
		assert(/^d[0-9a-hjkmnp-tv-z]{10}$/.test(phoneIds[0]), `the phone's deviceId ${phoneIds[0]} is d plus 10 base32 characters`)
		assertEqual(idsOf('pixel'), phoneIds, 'Revisions named pixel carry the deviceId of Revisions named phone')
		const laptopIds = idsOf('laptop')
		assertEqual(laptopIds.length, 1, `one deviceId on Revisions named laptop, got ${JSON.stringify(laptopIds)}`)
		assert(laptopIds[0] !== phoneIds[0], 'the laptop has its own deviceId')

		await previewLogImport(laptop, file)
		const cfgToggle = byTestId(laptop, 'import-sync-apply-config')
		if ((await cfgToggle.count()) > 0 && (await cfgToggle.isChecked())) await cfgToggle.uncheck()
		await confirmLogImport(laptop)
		await syncLog(laptop, phone)
		for (const device of [phone, laptop]) {
			await openTab(device, 'sync')
			await waitForCount(device.page.locator('[data-testid^="duplicate-e"]'), 0, `${device.name}: likely duplicates after the rename and a sync`)
			await openTab(device, 'today')
			await waitForCount(byTestId(device, 'badge-duplicates'), 0, `${device.name}: Today badge for likely duplicates`)
		}
		assertEqual((await rowsFor(laptop, 'Shoonya')).length, shoonyaBefore + 2, 'laptop: both new Shoonya Entries arrived')
		await openTab(laptop, 'sync')
		await shot(laptop, 'sync-after-rename')
	})

	await scenario('s', 'Deactivating a Routine met today keeps today colored; turning it back on tomorrow starts a second Routine', async () => {
		const phone = devices.phone
		/** Heatmap cell classes from the first day through today, in day order. */
		const cells = () => phone.page.locator('.heatmap-svg rect').evaluateAll((els) => els.map((el) => el.getAttribute('class') ?? ''))
		const todayIndex = (classes) => classes.findIndex((c) => c.split(' ').includes('hm-today'))

		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'Shambhavi is met today')
		await openTab(phone, 'stats')
		const before = await cells()
		const met = todayIndex(before)
		assert(before[met].split(' ').includes('hm-4'), `today is fully colored before the change, got ${JSON.stringify(before[met])}`)

		await openTab(phone, 'settings')
		await byTestId(phone, 'routine-deactivate-shambhavi').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Routine deactivated'), 'phone: Routine deactivated toast')
		const ended = byTestId(phone, 'routine-ended-shambhavi')
		await waitForText(ended, (t) => t.includes('ended 8 Dec 2026'), 'phone: the Routine is listed as ended on 8 Dec 2026')
		assert(await byTestId(phone, 'routine-turn-on-shambhavi').isVisible(), 'phone: an ended Routine offers Turn back on')
		await shot(phone, 'settings-routine-ended', ended)

		await openTab(phone, 'stats')
		const after = await cells()
		assert(after[met].split(' ').includes('hm-4'), `today stays fully colored after the Routine is deactivated, got ${JSON.stringify(after[met])}`)
		const readout = (await phone.page.locator('.heatmap-readout').textContent()) ?? ''
		assert(readout.includes('all Routines met'), `the heatmap readout for today, got ${JSON.stringify(readout)}`)
		await shotPages(phone, 'stats-routine-ended')

		await advance(24 * 60 * MINUTE)
		await openTab(phone, 'today')
		await byTestId(phone, 'routines-none-today').waitFor()
		assertEqual(await byTestId(phone, 'routine-count-shambhavi').count(), 0, 'phone: no Shambhavi Routine on Today the day after it ended')
		await shot(phone, 'today-routine-ended')
		await openTab(phone, 'stats')
		const nextDay = await cells()
		const yesterday = todayIndex(nextDay) - 1
		assert(nextDay[yesterday].split(' ').includes('hm-4'), `the day the Routine ended stays fully colored, got ${JSON.stringify(nextDay[yesterday])}`)
		assertEqual(await byTestId(phone, 'mandala-shambhavi').count(), 0, 'phone: no Mandala for the ended Routine')

		await openTab(phone, 'settings')
		await byTestId(phone, 'routine-turn-on-shambhavi').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Routine back on'), 'phone: Routine back on toast')
		await byTestId(phone, 'routine-shambhavi').waitFor()
		assertEqual(await byTestId(phone, 'routine-ended-shambhavi').count(), 1, 'phone: the ended Routine stays listed')
		await shot(phone, 'settings-routine-back-on', byTestId(phone, 'routine-shambhavi'))
		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '0 of 2', 'phone: Shambhavi on Today after Turn back on')
		await openTab(phone, 'stats')
		const backOn = await cells()
		assert(backOn[todayIndex(backOn) - 1].split(' ').includes('hm-4'), 'the day the first Routine ended stays fully colored after Turn back on')
		assert(backOn[todayIndex(backOn)].split(' ').includes('hm-0'), `today, with no Shambhavi yet, is uncolored, got ${JSON.stringify(backOn[todayIndex(backOn)])}`)
	})

	await scenario('t', 'A location hash with a broken percent escape opens Today, before and after a reload', async () => {
		const phone = devices.phone
		await phone.page.goto(`${BASE}#/log/%E0%A4`)
		await byTestId(phone, 'screen-today').waitFor()
		await phone.page.reload()
		await byTestId(phone, 'screen-today').waitFor()
		await shot(phone, 'today-after-broken-hash')
		await phone.page.goto(`${BASE}#/today`)
	})

	await scenario('u', 'A Shoonya of 15.5 minutes from a spreadsheet saves after a note-only edit', async () => {
		const phone = devices.phone
		const text = (await exportCsv(phone)).buffer.subarray(3).toString('utf8')
		const lines = text.split('\r\n')
		lines.splice(lines.length - 1, 0, "2026-12-09,04:30,'+08:00,Shoonya,15.5,minutes=15.5,,")
		const edited = { name: 'practice-entries-decimal.csv', buffer: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(lines.join('\r\n'), 'utf8')]) }
		await previewLogImport(phone, edited)
		assertEqual(await count(phone, 'Spreadsheet edits to save'), 1, 'phone: spreadsheet edits in the preview')
		await confirmLogImport(phone)

		const rows = (await rowsFor(phone, 'Shoonya')).filter((r) => r.text.includes('15.5'))
		assertEqual(rows.length, 1, 'phone: History rows with 15.5 Shoonya minutes')
		await byTestId(phone, rows[0].id).click()
		await byTestId(phone, 'screen-entry').waitFor()
		assertEqual(await byTestId(phone, 'measure-shoonya/minutes').inputValue(), '15.5', 'Shoonya minutes in the form')
		await byTestId(phone, 'note').fill('Sat by the window')
		await shot(phone, 'form-shoonya-decimal')
		await saveForm(phone)
		await byTestId(phone, rows[0].id).click()
		await byTestId(phone, 'screen-entry').waitFor()
		assertEqual(await byTestId(phone, 'note').inputValue(), 'Sat by the window', 'note after the save')
		assertEqual(await byTestId(phone, 'measure-shoonya/minutes').inputValue(), '15.5', 'Shoonya minutes after the save')
		await byTestId(phone, 'form-back').click()
	})

	await scenario('u2', 'The one less and one more buttons step a decimal measure to the exact decimal', async () => {
		const phone = devices.phone
		await openPracticeForm(phone, 'shoonya')
		const minutes = byTestId(phone, 'measure-shoonya/minutes')
		const stepper = minutes.locator('xpath=..')
		await minutes.fill('2.3')
		await stepper.getByRole('button', { name: /one less$/ }).click()
		assertEqual(await minutes.inputValue(), '1.3', 'Shoonya minutes after one less from 2.3')
		await minutes.fill('0.7')
		await stepper.getByRole('button', { name: /one more$/ }).click()
		assertEqual(await minutes.inputValue(), '1.7', 'Shoonya minutes after one more from 0.7')
		await minutes.fill('15.125')
		await stepper.getByRole('button', { name: /one more$/ }).click()
		assertEqual(await minutes.inputValue(), '16.125', 'Shoonya minutes after one more from 15.125')
		await minutes.fill('0.4')
		await stepper.getByRole('button', { name: /one less$/ }).click()
		assertEqual(await minutes.inputValue(), '0', 'Shoonya minutes after one less from 0.4 stops at 0')
		await byTestId(phone, 'form-back').click()
	})

	await scenario('v', 'A device rename that IndexedDB fails to save shows an error and keeps the typed name', async () => {
		const laptop = devices.laptop
		await openTab(laptop, 'settings')
		await laptop.page.evaluate(() => {
			const put = IDBObjectStore.prototype.put
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === 'settings' && args[1] === 'device') throw new DOMException('The disk is full', 'QuotaExceededError')
				return put.apply(this, args)
			}
			window.restorePut = () => (IDBObjectStore.prototype.put = put)
		})
		await byTestId(laptop, 'device-name-input').fill('study laptop')
		await byTestId(laptop, 'device-name-save').click()
		const toast = await waitForText(byTestId(laptop, 'toast'), (t) => t.includes('Could not save the device name'), 'laptop: toast after the failed rename')
		assert(toast.includes('The disk is full'), `the toast gives the reason, got ${JSON.stringify(toast)}`)
		assertEqual(await byTestId(laptop, 'device-name-input').inputValue(), 'study laptop', 'laptop: the typed name after the failed rename')
		assert(await byTestId(laptop, 'device-name-save').isEnabled(), 'laptop: Rename is enabled again after the failure')
		await shot(laptop, 'settings-rename-failed')

		await laptop.page.evaluate(() => window.restorePut())
		await byTestId(laptop, 'device-name-input').fill('laptop')
		assert(await byTestId(laptop, 'device-name-save').isDisabled(), 'laptop: the old name is unchanged, so Rename is disabled')
	})

	await scenario('w', 'A Catalog edit typed while Save Catalog is pending stays unsaved', async () => {
		const phone = devices.phone
		await openTab(phone, 'settings')
		await addCatalogPractice(phone, 'Nadi Shuddhi')
		// A 'complete' listener on a transaction that ends after the release still runs.
		await holdCommits(phone)
		const lateListenerRan = await phone.page.evaluate(
			() =>
				new Promise((resolve) => {
					const open = indexedDB.open('e2e-hold-check')
					open.onupgradeneeded = () => open.result.createObjectStore('s')
					open.onsuccess = () => {
						const db = open.result
						const tx = db.transaction('s', 'readwrite')
						tx.objectStore('s').put(1, 'k')
						const done = (ran) => {
							db.close()
							indexedDB.deleteDatabase('e2e-hold-check')
							resolve(ran)
						}
						tx.addEventListener('complete', () => done(true))
						window.releaseCommits()
						setTimeout(() => done(false), 2000)
					}
				}),
		)
		assert(lateListenerRan, 'a complete listener added before releaseCommits() runs when its transaction ends after the release')
		await holdCommits(phone)
		await byTestId(phone, 'catalog-save').click()
		await addCatalogPractice(phone, 'Bhramari')
		await phone.page.evaluate(() => window.releaseCommits())
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast')
		await byTestId(phone, 'edit-practice-bhramari').waitFor()
		assert(await byTestId(phone, 'catalog-save').isVisible(), 'phone: the edit typed during the save is still unsaved')
		assertEqual(await byTestId(phone, 'catalog-stale').count(), 0, 'phone: the stale warning after the save of this same draft')
		await shot(phone, 'settings-catalog-edit-during-save', byTestId(phone, 'catalog-save'))
		await byTestId(phone, 'catalog-save').click()
		await byTestId(phone, 'catalog-save').waitFor({ state: 'detached' })
		await openPracticeForm(phone, 'bhramari')
		await byTestId(phone, 'form-back').click()
	})

	await scenario('w2', 'A second Save Catalog clicked while the first is pending leaves no stale or unsaved Catalog', async () => {
		const phone = devices.phone
		await openTab(phone, 'settings')
		await addCatalogPractice(phone, 'Jala Neti')
		await holdCommits(phone)
		await byTestId(phone, 'catalog-save').click()
		await addCatalogPractice(phone, 'Sutra Neti')
		if (await byTestId(phone, 'catalog-save').isEnabled()) await byTestId(phone, 'catalog-save').click()
		await phone.page.evaluate(() => window.releaseCommits())
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast')
		await byTestId(phone, 'edit-practice-sutra-neti').waitFor()
		await waitForCount(byTestId(phone, 'catalog-stale'), 0, 'phone: the stale warning after saving only drafts made here')
		if (await byTestId(phone, 'catalog-save').isVisible()) await byTestId(phone, 'catalog-save').click()
		await byTestId(phone, 'catalog-save').waitFor({ state: 'detached' })
		await openPracticeForm(phone, 'jala-neti')
		await byTestId(phone, 'form-back').click()
		await openPracticeForm(phone, 'sutra-neti')
		await byTestId(phone, 'form-back').click()
	})

	await scenario('w3', 'Discard clicked while Save Catalog is pending never lets a later save drop the saved changes', async () => {
		const phone = devices.phone
		await openTab(phone, 'settings')
		await addCatalogPractice(phone, 'Simha Kriya')
		await holdCommits(phone)
		await byTestId(phone, 'catalog-save').click()
		if (await byTestId(phone, 'catalog-discard').isEnabled()) await byTestId(phone, 'catalog-discard').click()
		await addCatalogPractice(phone, 'Hatha Kriya')
		await phone.page.evaluate(() => window.releaseCommits())
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast')
		await byTestId(phone, 'edit-practice-hatha-kriya').waitFor()
		await shot(phone, 'settings-catalog-discard-during-save', byTestId(phone, 'catalog-save'))
		await byTestId(phone, 'catalog-save').click()
		await byTestId(phone, 'catalog-save').waitFor({ state: 'detached' })
		await waitForCount(byTestId(phone, 'edit-practice-simha-kriya'), 1, 'phone: the Practice saved before the Discard is still in the Catalog')
		await openPracticeForm(phone, 'simha-kriya')
		await byTestId(phone, 'form-back').click()
	})

	await scenario('x', 'Heatmap days are selectable by keyboard', async () => {
		const phone = devices.phone
		await openTab(phone, 'stats')
		const days = phone.page.locator('.heatmap-svg rect')
		const readout = phone.page.locator('.heatmap-readout')
		const tabStops = await days.evaluateAll((els) => els.map((el) => el.getAttribute('tabindex')))
		assertEqual(tabStops.filter((t) => t === '0').length, 1, 'heatmap days in the Tab order')
		assert(
			tabStops.every((t) => t === '0' || t === '-1'),
			`every other day is focusable by arrow keys only, got ${JSON.stringify([...new Set(tabStops)])}`,
		)
		const todayLabel = await phone.page.locator('.heatmap-svg rect.hm-today').getAttribute('aria-label')
		assert(todayLabel?.includes('Entr'), `today has a label with its share or Entries, got ${JSON.stringify(todayLabel)}`)

		// Tab from the control just before the heatmap reaches the selected day, which is today.
		await phone.page.locator('.heatmap-svg rect[tabindex="0"]').evaluate((el) => {
			const all = [...document.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex="0"]')]
			all[all.indexOf(el) - 1].focus()
		})
		await phone.page.keyboard.press('Tab')
		const focused = () => phone.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
		assertEqual(await focused(), todayLabel, 'the focused element after Tab')

		await phone.page.keyboard.press('ArrowLeft')
		const weekBefore = await focused()
		assert(weekBefore && weekBefore !== todayLabel, `ArrowLeft focuses another day, got ${JSON.stringify(weekBefore)}`)
		await waitForText(readout, (t) => t === weekBefore, 'readout after ArrowLeft')
		await phone.page.keyboard.press('ArrowUp')
		const dayBefore = await focused()
		await waitForText(readout, (t) => t === dayBefore, 'readout after ArrowUp')
		await phone.page.keyboard.press('ArrowDown')
		await waitForText(readout, (t) => t === weekBefore, 'readout after ArrowDown')
		await shot(phone, 'stats-heatmap-keyboard', readout)

		// A pointer can select another day while focus stays; Enter and Space select the focused day again.
		const box = await days.first().boundingBox()
		await phone.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		await waitForText(readout, (t) => t !== weekBefore, 'readout after hovering the first day')
		await phone.page.keyboard.press('Enter')
		await waitForText(readout, (t) => t === weekBefore, 'readout after Enter')
		await phone.page.mouse.move(0, 0)
		await phone.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		await waitForText(readout, (t) => t !== weekBefore, 'readout after hovering the first day again')
		await phone.page.keyboard.press(' ')
		await waitForText(readout, (t) => t === weekBefore, 'readout after Space')
		await phone.page.keyboard.press('ArrowRight')
		await waitForText(readout, (t) => t === todayLabel, 'readout after ArrowRight back to today')
		await phone.page.mouse.move(0, 0)
	})

	await scenario('y', 'At 1280 px wide the navigation rail stays in view while the screen scrolls', async () => {
		const phone = devices.phone
		await phone.page.setViewportSize({ width: 1280, height: 800 })
		try {
			await openTab(phone, 'settings')
			const scrolled = await phone.page.evaluate(() => {
				window.scrollTo(0, document.documentElement.scrollHeight)
				return window.scrollY
			})
			assert(scrolled > 200, `Settings scrolls at 1280x800, scrollY ${scrolled}`)
			const top = await phone.page.locator('.tabbar').evaluate((el) => el.getBoundingClientRect().top)
			assertEqual(top, 0, 'navigation rail top in px after scrolling to the bottom')
			await shot(phone, 'settings-1280-scrolled')
			await phone.page.evaluate(() => window.scrollTo(0, 0))
		} finally {
			await phone.page.setViewportSize({ width: 390, height: 844 })
		}
	})

	await scenario('z', 'Same session on a likely duplicate whose kept Entry another tab deleted saves nothing and says why', async () => {
		const { phone, laptop } = devices
		const before = new Set((await historyRows(phone)).map((r) => r.id))
		await openPracticeForm(phone, 'shoonya')
		await byTestId(phone, 'performed-at').fill('2026-12-08T18:00')
		await saveForm(phone)
		await openPracticeForm(laptop, 'shoonya')
		await byTestId(laptop, 'performed-at').fill('2026-12-08T18:03')
		await saveForm(laptop)
		await syncLog(laptop, phone)
		const pair = (await historyRows(phone)).filter((r) => !before.has(r.id)).map((r) => r.id.slice('entry-'.length))
		assertEqual(pair.length, 2, 'phone: new Shoonya Entries after the sync')
		const [kept, other] = [...pair].sort()
		await openTab(phone, 'sync')
		await waitForCount(phone.page.locator('[data-testid^="duplicate-e"]'), 1, 'phone: likely duplicates before the other tab deletes')

		const tab = { name: 'phone-tab2', context: phone.context, page: await phone.context.newPage() }
		tab.page.on('pageerror', (e) => pageErrors.push(`phone tab 2: ${e.message}`))
		await tab.page.goto(BASE)
		await openTab(tab, 'history')
		await byTestId(tab, `entry-${kept}`).click()
		await byTestId(tab, 'form-delete').click()
		await byTestId(tab, 'screen-history').waitFor()
		await tab.page.close()

		await phone.page.locator('[data-testid^="duplicate-same-"]').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('deleted since this list was shown'), 'phone: toast for the stale likely duplicate')
		await waitForCount(phone.page.locator('[data-testid^="duplicate-e"]'), 0, 'phone: likely duplicates after the refused answer')
		const live = (await historyRows(phone)).map((r) => r.id.slice('entry-'.length))
		assert(!live.includes(kept), `phone: the Entry the other tab deleted stays deleted, got ${JSON.stringify(live)}`)
		assert(live.includes(other), `phone: the other Entry stays live, got ${JSON.stringify(live)}`)
	})

	await scenario('z2', 'Switching language to Chinese translates screens and default catalog names cleanly, supports reset default, persists across reload, and switches back', async () => {
		const phone = devices.phone
		await openTab(phone, 'settings')
		await byTestId(phone, 'lang-zh-CN').click()
		// Switching language clears any stale toast from the previous language.
		await waitForCount(byTestId(phone, 'toast'), 0, 'phone: stale toast cleared on language switch')
		await waitForText(byTestId(phone, 'tab-today').locator('.tab-label'), (t) => t.trim() === '今日', 'phone: Today tab translates to Chinese')
		await waitForText(byTestId(phone, 'tab-history').locator('.tab-label'), (t) => t.trim() === '历史', 'phone: History tab translates to Chinese')
		await waitForText(byTestId(phone, 'tab-stats').locator('.tab-label'), (t) => t.trim() === '统计', 'phone: Stats tab translates to Chinese')
		await waitForText(byTestId(phone, 'tab-sync').locator('.tab-label'), (t) => t.trim() === '同步', 'phone: Sync tab translates to Chinese')
		await waitForText(byTestId(phone, 'tab-settings').locator('.tab-label'), (t) => t.trim() === '设置', 'phone: Settings tab translates to Chinese')

		// Reset renamed Shoonya back to default so it translates between Chinese and English.
		await byTestId(phone, 'edit-practice-shoonya').locator('summary').click()
		await byTestId(phone, 'practice-reset-shoonya').waitFor()
		await byTestId(phone, 'practice-reset-shoonya').click()
		assertEqual(await byTestId(phone, 'practice-name-shoonya').inputValue(), '苏尼亚冥想', 'phone: reset default shows Chinese seed name')
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('目录已保存'), 'phone: Chinese Catalog saved toast')
		await phone.page.locator('.toast-close').click()
		await phone.page.evaluate(() => window.scrollTo(0, 0))
		await shot(phone, 'settings-zh-CN')

		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'practice-shambhavi'), (t) => t.trim() === '香巴维大手印', 'phone: unmodified seed practice shows Chinese name')
		await waitForText(byTestId(phone, 'practice-shoonya'), (t) => t.trim() === '苏尼亚冥想', 'phone: reset seed practice shows Chinese name')
		await shot(phone, 'today-zh-CN')

		// EntryForm translates steps and hints in Chinese.
		await openPracticeForm(phone, 'sck')
		const sckText = await byTestId(phone, 'screen-entry').innerText()
		assert(sckText.includes('马哈特生命能量克里亚') && sckText.includes('固定 3 轮'), `phone: SCK form translates step and hint, got ${JSON.stringify(sckText)}`)
		await shot(phone, 'entry-sck-zh-CN')
		await byTestId(phone, 'form-back').click()

		// History, Stats, Sync in Chinese.
		await openTab(phone, 'history')
		await shot(phone, 'history-zh-CN')
		await openTab(phone, 'stats')
		await shot(phone, 'stats-zh-CN')
		await openTab(phone, 'sync')
		await shot(phone, 'sync-zh-CN')

		// Dark mode in Chinese.
		await phone.page.emulateMedia({ colorScheme: 'dark' })
		await openTab(phone, 'today')
		await shot(phone, 'today-zh-CN-dark')
		await phone.page.emulateMedia({ colorScheme: 'light' })

		// Reload persists Chinese.
		await phone.page.reload()
		await byTestId(phone, 'screen-today').waitFor()
		await waitForText(byTestId(phone, 'tab-today'), (t) => t.trim() === '今日', 'phone: Chinese locale persists across reload')

		// Switch back to English and verify reset Shoonya translates back to English.
		await openTab(phone, 'settings')
		await byTestId(phone, 'lang-en').click()
		await waitForText(byTestId(phone, 'tab-today'), (t) => t.trim() === 'Today', 'phone: Today tab switches back to English')
		await openTab(phone, 'today')
		await waitForText(byTestId(phone, 'practice-shoonya'), (t) => t.trim() === 'Shoonya Meditation', 'phone: reset seed practice translates back to English')
	})

	await scenario('z3', 'Past-day switcher on Today, History search/filter, Save & add another, and heatmap click-to-log', async () => {
		const phone = devices.phone
		await openTab(phone, 'today')
		// Step back to Yesterday (2026-12-08) where Shambhavi Routine was met 2 of 2.
		await byTestId(phone, 'today-prev-day').click()
		await byTestId(phone, 'past-day-banner').waitFor()
		await waitForText(byTestId(phone, 'past-day-banner'), (t) => t.includes('Tue 8 Dec'), 'phone: past-day banner shows Tue 8 Dec')
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'phone: Yesterday shows 2 of 2 Shambhavi')
		await shot(phone, 'today-past-day')

		// Quick-log Shambhavi on Yesterday increments Yesterday to 3 of 2 without changing Today (0 of 2).
		await byTestId(phone, 'routine-log-shambhavi').click()
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '3 of 2', 'phone: Yesterday increments to 3 of 2')
		await byTestId(phone, 'toast-action').click()
		await byTestId(phone, 'toast').waitFor({ state: 'detached' })
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '2 of 2', 'phone: Undo restores Yesterday to 2 of 2')

		// Opening a Practice form from a past day and returning preserves the selected past day.
		await byTestId(phone, 'practice-upa-yoga').click()
		await byTestId(phone, 'screen-entry').waitFor()
		await byTestId(phone, 'form-back').click()
		await byTestId(phone, 'screen-today').waitFor()
		await waitForText(byTestId(phone, 'past-day-banner'), (t) => t.includes('Tue 8 Dec'), 'phone: returning from EntryForm keeps Tue 8 Dec selected')

		await byTestId(phone, 'today-back-to-today').click()
		await waitForCount(byTestId(phone, 'past-day-banner'), 0, 'phone: Back to Today clears past-day banner')
		await waitForText(byTestId(phone, 'routine-count-shambhavi'), (t) => t.trim() === '0 of 2', 'phone: Today remains 0 of 2')

		// History search, filter, and "+ Log past" with "Save & add another".
		await openTab(phone, 'history')
		const allCount = await phone.page.locator('[data-testid^="entry-"]').count()
		await byTestId(phone, 'history-filter-shoonya').click()
		const shoonyaCount = await phone.page.locator('[data-testid^="entry-"]').count()
		assert(shoonyaCount > 0 && shoonyaCount < allCount, `Shoonya filter narrows History (${shoonyaCount} of ${allCount})`)
		await byTestId(phone, 'history-search').fill('window')
		await waitForCount(phone.page.locator('[data-testid^="entry-"]'), 1, 'phone: search narrows to the Sat by the window Entry')
		await shot(phone, 'history-filtered')
		await byTestId(phone, 'history-filter-all').click()
		await byTestId(phone, 'history-search').fill('')
		await waitForCount(phone.page.locator('[data-testid^="entry-"]'), allCount, 'phone: clearing search and filter restores all rows')

		await byTestId(phone, 'history-add-past').click()
		await byTestId(phone, 'screen-entry').waitFor()
		await byTestId(phone, 'practice-select').selectOption('upa-yoga')
		// Exercise the custom inline date calendar and tactile time stepper.
		await byTestId(phone, 'when-date-toggle').click()
		await byTestId(phone, 'single-calendar').waitFor()
		await byTestId(phone, 'single-cal-day-2026-12-07').click()
		await byTestId(phone, 'when-time-toggle').click()
		await byTestId(phone, 'single-time-panel').waitFor()
		await byTestId(phone, 'quick-time-morning').click()
		await byTestId(phone, 'time-min-q-30').click()
		await byTestId(phone, 'time-min-inc').click()
		await byTestId(phone, 'time-min-inc').click()
		assertEqual(await byTestId(phone, 'performed-at').inputValue(), '2026-12-07T06:32', 'custom time picker supports 1-minute precision')
		await byTestId(phone, 'time-min-dec').click()
		await byTestId(phone, 'time-min-dec').click()
		await shot(phone, 'form-custom-time-picker')
		await byTestId(phone, 'when-time-toggle').click()
		await byTestId(phone, 'past-date-badge').waitFor()
		await shot(phone, 'form-past-single')
		await byTestId(phone, 'form-save-another').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Logged Upa Yoga'), 'phone: Save & add another logs first Upa Yoga')
		assertEqual(await byTestId(phone, 'performed-at').inputValue(), '2026-12-07T06:35', 'Save & add another bumps time by 5 min and stays open')
		await byTestId(phone, 'form-back').click()
		await byTestId(phone, 'screen-history').waitFor()
		assertEqual((await rowsFor(phone, 'Upa Yoga')).length, 1, 'phone: Upa Yoga from Save & add another appears in History')

		// Stats heatmap click-to-log opens EntryForm prefilled for the selected day.
		await openTab(phone, 'stats')
		await phone.page.locator('.heatmap-svg rect').nth(100).dispatchEvent('pointerdown')
		await byTestId(phone, 'heatmap-log-day').click()
		await byTestId(phone, 'screen-entry').waitFor()
		await byTestId(phone, 'past-date-badge').waitFor()
		await byTestId(phone, 'form-back').click()
	})

	await scenario('z4', 'Multi-day calendar backfill with batch Undo, desktop layout shots, and Theme switch', async () => {
		const phone = devices.phone
		await openTab(phone, 'today')
		await byTestId(phone, 'today-log-past').click()
		await byTestId(phone, 'screen-entry').waitFor()
		await byTestId(phone, 'practice-select').selectOption('yoga-namaskar')
		await byTestId(phone, 'cal-day-2026-12-04').click()
		await byTestId(phone, 'cal-day-2026-12-05').click()
		await byTestId(phone, 'cal-day-2026-12-06').click()
		await byTestId(phone, 'batch-sessions-2').click()
		await waitForText(byTestId(phone, 'batch-summary'), (t) => t.includes('6 Entries across 3 days'), 'phone: batch summary shows 6 Entries across 3 days')
		await shotPages(phone, 'form-past-batch')

		await saveForm(phone)
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Added 6 Entries'), 'phone: batch save toast')
		assertEqual((await rowsFor(phone, 'Yoga Namaskar')).length, 6, 'phone: 6 Yoga Namaskar Entries in History')

		// Undo removes all 6 atomically.
		await byTestId(phone, 'toast-action').click()
		await byTestId(phone, 'toast').waitFor({ state: 'detached' })
		await openTab(phone, 'history')
		await waitForCount(phone.page.locator('[data-testid^="entry-"]').filter({ hasText: 'Yoga Namaskar' }), 0, 'phone: batch Undo removes all 6 Entries')

		// Re-add 3 consecutive days of Yoga Namaskar so Stats displays the Streak & updated KPIs.
		await openTab(phone, 'today')
		await byTestId(phone, 'today-log-past').click()
		await byTestId(phone, 'screen-entry').waitFor()
		await byTestId(phone, 'practice-select').selectOption('yoga-namaskar')
		await byTestId(phone, 'cal-day-2026-12-06').click()
		await byTestId(phone, 'cal-day-2026-12-07').click()
		await byTestId(phone, 'cal-day-2026-12-08').click()
		await saveForm(phone)
		await openTab(phone, 'stats')
		assertEqual((await byTestId(phone, 'streak-yoga-namaskar').locator('.streak-num').textContent())?.trim(), '3', 'Yoga Namaskar 3-day Streak after backfill')

		// Theme switch in Settings toggles data-theme and returns to system.
		await openTab(phone, 'settings')
		await byTestId(phone, 'theme-dark').click()
		assertEqual(await phone.page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'Theme dark sets data-theme="dark"')
		await byTestId(phone, 'theme-light').click()
		assertEqual(await phone.page.evaluate(() => document.documentElement.dataset.theme), 'light', 'Theme light sets data-theme="light"')
		await byTestId(phone, 'theme-system').click()
		assertEqual(await phone.page.evaluate(() => document.documentElement.dataset.theme ?? null), null, 'Theme system clears data-theme')

		// Desktop 1280px layout verification for Today and Stats.
		await phone.page.setViewportSize({ width: 1280, height: 800 })
		try {
			await openTab(phone, 'today')
			await shot(phone, 'today-1280')
			await openTab(phone, 'stats')
			await shot(phone, 'stats-1280')
		} finally {
			await phone.page.setViewportSize({ width: 390, height: 844 })
		}
	})

	await scenario('z5', 'Delta Sync exports only new Revisions and bundled Config toggle respects unchecked vs checked', async () => {
		const { phone, laptop } = devices
		// Establish a fresh Full Sync baseline on phone, then log one new Entry and rename Isha Kriya.
		const fullFile = await exportLog(phone)
		const fullLineCount = fullFile.buffer.toString('utf8').trim().split('\n').length
		await openTab(phone, 'sync')
		await waitForCount(byTestId(phone, 'export-sync-delta'), 0, 'phone: Delta Sync button hidden immediately after full export')

		await openPracticeForm(phone, 'isha-kriya')
		await byTestId(phone, 'note').fill('delta-sync-check')
		await saveForm(phone)

		await openTab(phone, 'settings')
		await byTestId(phone, 'edit-practice-isha-kriya').locator('summary').click()
		await byTestId(phone, 'practice-name-isha-kriya').fill('Isha Kriya Guided')
		await byTestId(phone, 'catalog-save').click()
		await waitForText(byTestId(phone, 'toast'), (t) => t.includes('Catalog saved'), 'phone: Catalog saved toast for Isha Kriya rename')

		await openTab(phone, 'sync')
		await waitForText(byTestId(phone, 'export-sync-delta'), (t) => t.includes('1 Revision'), 'phone: Delta Sync button shows 1 Revision')
		const deltaFile = await download(phone, 'export-sync-delta')
		assert(deltaFile.name.endsWith('-delta.jsonl'), `Delta Sync file name ${deltaFile.name}`)
		const deltaLines = deltaFile.buffer.toString('utf8').trim().split('\n')
		const deltaMeta = JSON.parse(deltaLines[0])
		assertEqual(deltaMeta.mode, 'delta', 'Delta Sync meta mode is delta')
		assert(Boolean(deltaMeta.since), 'Delta Sync meta includes since cursor')
		assertEqual(deltaLines.length, 2, `Delta Sync has 1 meta + 1 Revision (full had ${fullLineCount})`)
		await waitForCount(byTestId(phone, 'export-sync-delta'), 0, 'phone: Delta Sync button hidden after delta export')

		// First import on laptop with bundled Config UNCHECKED: new Entry arrives, preview and local Catalog keep local name.
		const preview1 = await previewLogImport(laptop, deltaFile)
		await byTestId(laptop, 'import-delta-badge').waitFor()
		await byTestId(laptop, 'import-sync-apply-config').uncheck()
		assert(
			(await preview1.locator('[data-testid="import-changes"]').innerText()).includes('Isha Kriya'),
			'laptop: unchecked bundled Config previews with local Practice name',
		)
		assert(
			!(await preview1.locator('[data-testid="import-changes"]').innerText()).includes('Isha Kriya Guided'),
			'laptop: unchecked bundled Config does not preview incoming Practice name',
		)
		await confirmLogImport(laptop)
		await openTab(laptop, 'today')
		assertEqual((await byTestId(laptop, 'practice-isha-kriya').textContent())?.trim(), 'Isha Kriya', 'laptop: local Practice name unchanged when Config unchecked')
		assert((await historyRows(laptop)).some((r) => r.text.includes('delta-sync-check')), 'laptop: delta Entry arrived in History')

		// Re-import the same Delta Sync with bundled Config CHECKED: 0 new Revisions, button says Update Config.
		await previewLogImport(laptop, deltaFile)
		assert(await byTestId(laptop, 'import-sync-apply-config').isChecked(), 'laptop: bundled Config checkbox defaults to checked')
		assertEqual((await byTestId(laptop, 'import-log-confirm').textContent())?.trim(), 'Update Config', 'laptop: confirm label for config-only Sync import')
		await confirmLogImport(laptop)
		await openTab(laptop, 'today')
		assertEqual((await byTestId(laptop, 'practice-isha-kriya').textContent())?.trim(), 'Isha Kriya Guided', 'laptop: Practice name updated when Config checked')
	})

	await scenario('z6', 'History paginates at 50 Entries with Load more and exports all live rows to 8-column CSV', async () => {
		const laptop = devices.laptop
		const CROCK = '0123456789abcdefghjkmnpqrstvwxyz'
		const crock = (n, len) => {
			let s = ''
			let v = n
			for (let i = 0; i < len; i++) {
				s = CROCK[v % 32] + s
				v = Math.floor(v / 32)
			}
			return s
		}
		const lines = []
		for (let i = 1; i <= 55; i++) {
			const day = `2026-10-${String(1 + (i % 28)).padStart(2, '0')}`
			const hh = String(6 + (i % 10)).padStart(2, '0')
			const mm = String(i % 60).padStart(2, '0')
			lines.push(
				JSON.stringify({
					revisionId: 'r' + crock(90000 + i, 16),
					entryId: 'e' + crock(90000 + i, 12),
					recordedAt: `2026-10-29T00:00:${String(i % 60).padStart(2, '0')}.${String(i).padStart(3, '0')}Z`,
					device: 'archive',
					deviceId: 'd0000000099',
					practiceId: 'upa-yoga',
					performedAt: `${day}T${hh}:${mm}:00+08:00`,
					values: { 'upa-yoga/minutes': 10 },
					...(i === 55 ? { note: 'pagination-tail-entry' } : {}),
				}),
			)
		}
		const batchFile = { name: 'archive-55.jsonl', buffer: Buffer.from(`${lines.join('\n')}\n`, 'utf8') }
		await previewLogImport(laptop, batchFile)
		assertEqual(await count(laptop, 'New Revisions from other devices'), 55, 'laptop: 55 archive Revisions planned')
		await confirmLogImport(laptop)

		await openTab(laptop, 'history')
		const firstPageCount = await laptop.page.locator('[data-testid^="entry-"]').count()
		assertEqual(firstPageCount, 50, 'laptop: History renders 50 Entries on page 1')
		await byTestId(laptop, 'history-load-more').waitFor()
		await byTestId(laptop, 'history-load-more').click()
		await waitForCount(byTestId(laptop, 'history-load-more'), 0, 'laptop: Load more disappears once all Entries are shown')
		const fullCount = await laptop.page.locator('[data-testid^="entry-"]').count()
		assert(fullCount >= 60, `laptop: History shows all Entries after Load more, got ${fullCount}`)

		await byTestId(laptop, 'history-search').fill('pagination-tail-entry')
		await waitForCount(laptop.page.locator('[data-testid^="entry-"]'), 1, 'laptop: search finds the archive tail Entry')
		await byTestId(laptop, 'history-search').fill('')
		assertEqual(await laptop.page.locator('[data-testid^="entry-"]').count(), 50, 'laptop: clearing search resets History pagination back to 50')

		const csv = await exportCsv(laptop)
		const csvLines = csv.buffer.subarray(3).toString('utf8').trim().split('\r\n')
		assertEqual(csvLines[0], EXPECTED_HEADER, 'laptop: exported CSV keeps 8-column header')
		assertEqual(csvLines.length - 1, fullCount, 'laptop: exported CSV row count matches total live Entries')
	})

	await scenario('k', 'Every screen renders at 390 px wide in light and dark with no sideways scroll', async () => {
		for (const scheme of ['light', 'dark']) {
			for (const device of Object.values(devices)) {
				await device.page.emulateMedia({ colorScheme: scheme })
				for (const tab of ['today', 'history', 'stats', 'sync', 'settings']) {
					await openTab(device, tab)
					const overflow = await device.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
					assertEqual(overflow, 0, `${device.name} ${tab} ${scheme}: sideways overflow in px`)
					if (device.name === 'phone') await shotPages(device, `${tab}-${scheme}`)
				}
			}
		}
		await devices.phone.page.emulateMedia({ colorScheme: 'dark' })
		await openPracticeForm(devices.phone, 'sck')
		await shotPages(devices.phone, 'form-sck-dark')
		await byTestId(devices.phone, 'form-back').click()
		await devices.phone.page.emulateMedia({ colorScheme: 'light' })
	})

	await scenario('l', 'No page errors on either device', async () => {
		assertEqual(pageErrors, [], 'page errors and console errors')
	})
}

main().catch((error) => {
	console.error(error)
	process.exit(1)
})
