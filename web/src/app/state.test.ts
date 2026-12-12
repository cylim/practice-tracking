import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	buildLogIndex,
	encodeLogCsv,
	StaleDuplicateError,
	type DeviceId,
	type DeviceSettings,
	type Entry,
	type EntryDraft,
	type LocalDateTime,
	type MeasureKey,
	type PracticeId,
	type Revision,
	type Store,
} from '@practice-tracking/core'
import { openStore } from '../store/db'
import { downloadText } from './download'
import { buildState } from './state'

vi.mock('./download', () => ({ downloadText: vi.fn() }))

let dbCount = 0
const freshName = () => `practice-tracking-state-test-${++dbCount}`

const device = (deviceName: string, deviceId: string): DeviceSettings => ({ deviceName, deviceId: deviceId as DeviceId, lastExportedAt: null })

const sck = (note: string): EntryDraft => ({
	practiceId: 'sck' as PracticeId,
	performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
	values: { ['sck/naga/repetitions' as MeasureKey]: 6 },
	note,
})

const opened: Store[] = []
afterEach(() => {
	for (const store of opened.splice(0)) store.close()
	vi.mocked(downloadText).mockClear()
})

/**
 * One browser tab: the app state built once from the Store. It never re-renders, so its
 * in-memory Log stays as it was when the tab loaded, like a tab that has not seen another tab's writes.
 */
async function openTab(store: Store, set: Parameters<typeof buildState>[1] = () => {}) {
	opened.push(store)
	const [revisions, config, settings, locale] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice(), store.getLocale()])
	const index = buildLogIndex(revisions, config.catalog)
	const syncCursor = store.currentSyncCursor ? await store.currentSyncCursor() : revisions.length
	return buildState({ store, index, revisionVersion: index.version, syncCursor, config, device: settings, locale: locale ?? 'en' }, set)
}

async function storeWithDevice(name: string, settings: DeviceSettings) {
	const store = await openStore(name)
	await store.setDevice(settings)
	return store
}

/** A Store that, once armed, lets another tab commit right after the next call made through it returns. */
function interleaved(store: Store) {
	let otherTab: (() => Promise<unknown>) | null = null
	const wrapped = {} as Record<string, unknown>
	for (const [key, value] of Object.entries(store)) {
		wrapped[key] = async (...args: unknown[]) => {
			const result = await (value as (...a: unknown[]) => unknown)(...args)
			const run = otherTab
			otherTab = null
			if (run) await run()
			return result
		}
	}
	return { store: wrapped as unknown as Store, arm: (run: () => Promise<unknown>) => void (otherTab = run) }
}

describe('exportSync and exportLog', () => {
	it('includes Revisions another tab saved after this tab loaded', async () => {
		const name = freshName()
		const tabA = await openTab(await storeWithDevice(name, device('phone', 'd0000000001')))
		const tabB = await openTab(await openStore(name))
		const saved = await tabB.logEntry(sck('from tab b'))

		await tabA.exportSync({ mode: 'full' })
		const [syncCall] = vi.mocked(downloadText).mock.calls
		expect(syncCall?.[1]).toContain(saved.revisionId)

		vi.mocked(downloadText).mockClear()
		await tabA.exportLog()
		const [csvCall] = vi.mocked(downloadText).mock.calls
		expect(csvCall?.[1]).toContain(saved.entryId)
	})
})

describe('applyLogImport', () => {
	async function previewSpreadsheetEdit(name: string) {
		const store = await storeWithDevice(name, device('phone', 'd0000000001'))
		const tab = await openTab(store)
		const original = await tab.logEntry(sck('before sunrise'))
		const config = await store.getConfig()
		const edited = encodeLogCsv([original as Entry], config.catalog).replace('before sunrise', 'after sunrise')
		const preview = await tab.planImport(new File([edited], 'log.csv'))
		if (preview.kind !== 'csv') throw new Error('expected csv preview')
		expect(preview.plan.spreadsheetEdits).toHaveLength(1)
		return { store, original, preview }
	}

	it('saves nothing and plans again when another tab saved since the preview', async () => {
		const name = freshName()
		const { store, preview } = await previewSpreadsheetEdit(name)
		const tabB = await openTab(await openStore(name))
		await tabB.logEntry(sck('from tab b'))
		const before = await store.allRevisions()

		const result = await (await openTab(store)).applyLogImport(preview)

		expect('replanned' in result).toBe(true)
		expect(await store.allRevisions()).toHaveLength(before.length)
	})

	it('never saves a plan that another tab made stale while the import was being confirmed', async () => {
		const name = freshName()
		const { store, original, preview } = await previewSpreadsheetEdit(name)
		const tabB = await openTab(await openStore(name))
		const racing = interleaved(store)
		const tabA = await openTab(racing.store)
		racing.arm(() => tabB.editEntry(original.entryId, sck('edited in tab b')))

		await tabA.applyLogImport(preview)

		// A plan saved onto a Log it was not made from branches off the old winner,
		// so the import's edit and tab B's edit become a Conflict on one device.
		const after = await openTab(await openStore(name))
		expect(after.conflicts).toEqual([])
		expect(after.history(original.entryId)).toHaveLength(3)
	})
})

describe('editEntry', () => {
	it('builds on an edit another tab saved while this tab was saving its own', async () => {
		const name = freshName()
		const store = await storeWithDevice(name, device('phone', 'd0000000001'))
		const original = await (await openTab(store)).logEntry(sck('before sunrise'))
		const tabB = await openTab(await openStore(name))
		const racing = interleaved(store)
		const tabA = await openTab(racing.store)
		racing.arm(() => tabB.editEntry(original.entryId, sck('edited in tab b')))

		await tabA.editEntry(original.entryId, sck('edited in tab a'))

		// Each edit names the Revision it replaced, so two edits that both name the original are a Conflict.
		const after = await openTab(await openStore(name))
		expect(after.conflicts).toEqual([])
		expect(after.history(original.entryId)).toHaveLength(3)
	})
})

describe('answerDuplicate', () => {
	it('saves nothing, rejects as stale, and shows the current Log when another tab deleted the Entry Same session would keep', async () => {
		const name = freshName()
		const store = await storeWithDevice(name, device('phone', 'd0000000001'))
		const setup = await openTab(store)
		const first = await setup.logEntry(sck('first'))
		const second = await setup.logEntry(sck('second'))
		const [kept, other] = first.entryId < second.entryId ? [first, second] : [second, first]
		let shown: readonly Revision[] = []
		const tabA = await openTab(await openStore(name), (changes) => {
			if (changes.index) shown = changes.index.revisions
		})
		await (await openTab(await openStore(name))).deleteEntry(kept.entryId)
		const before = await store.allRevisions()

		await expect(tabA.answerDuplicate({ a: first, b: second }, 'same-session')).rejects.toBeInstanceOf(StaleDuplicateError)

		expect(await store.allRevisions()).toHaveLength(before.length)
		expect((await openTab(await openStore(name))).currentEntries.map((e) => e.entryId)).toEqual([other.entryId])
		expect(shown).toHaveLength(before.length)
	})
})

describe('logEntries and deleteEntries', () => {
	it('logs multiple past Entries atomically and deletes only live Entries on batch Undo', async () => {
		const name = freshName()
		const store = await storeWithDevice(name, device('phone', 'd0000000001'))
		const tabA = await openTab(store)
		const created = await tabA.logEntries([
			{ ...sck('day 1'), performedAt: '2026-12-01T06:30:00+08:00' as LocalDateTime },
			{ ...sck('day 2'), performedAt: '2026-12-02T06:30:00+08:00' as LocalDateTime },
			{ ...sck('day 3'), performedAt: '2026-12-03T06:30:00+08:00' as LocalDateTime },
		])
		expect(created).toHaveLength(3)
		const afterLog = await openTab(await openStore(name))
		expect(afterLog.currentEntries).toHaveLength(3)

		// Delete one Entry separately, then run batch Undo on all three IDs.
		await afterLog.deleteEntry(created[0]!.entryId)
		const tabB = await openTab(await openStore(name))
		const deleted = await tabB.deleteEntries(created.map((r) => r.entryId))
		expect(deleted).toHaveLength(2)

		const afterUndo = await openTab(await openStore(name))
		expect(afterUndo.currentEntries).toEqual([])
	})
})
