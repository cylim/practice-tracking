import { describe, expect, it } from 'vitest'
import { SEED_CONFIG } from '../domain/catalog'
import type { Config, DeviceId, DeviceSettings, EntryDraft, EntryId, LocalDateTime, MeasureKey, PracticeId, Revision } from '../domain/types'
import type { Locale } from '../i18n/types'
import { encodeUtf8 } from '../platform/encoding'
import type { Store } from '../store/store'
import { createPracticeController, loadSnapshot, type ExportFilePayload, type LoadedSnapshot } from './controller'

function createMemoryStore(initial?: {
	revisions?: Revision[]
	config?: Config
	device?: DeviceSettings | null
	locale?: Locale | null
}): Store & { failWrites?: Error; failReads?: Error } {
	const revisions: Revision[] = [...(initial?.revisions ?? [])]
	let config: Config = initial?.config ?? SEED_CONFIG
	let device: DeviceSettings | null = initial?.device ?? null
	let locale: Locale | null = initial?.locale ?? null

	const store: Store & { failWrites?: Error; failReads?: Error } = {
		async allRevisions() {
			if (store.failReads) throw store.failReads
			return [...revisions]
		},
		async addRevisionsIfUnchanged(basis, list) {
			if (store.failWrites) throw store.failWrites
			if (revisions.length !== basis) return null
			const existing = new Set(revisions.map((r) => r.revisionId))
			let added = 0
			for (const r of list) {
				if (existing.has(r.revisionId)) continue
				revisions.push(r)
				existing.add(r.revisionId)
				added++
			}
			return added
		},
		async reviseEntries(entryIds, build) {
			if (store.failWrites) throw store.failWrites
			const allowed = new Set(entryIds)
			const created = build((id) => (allowed.has(id) ? revisions.filter((r) => r.entryId === id) : []))
			revisions.push(...created)
			return created
		},
		async getConfig() {
			return config
		},
		async setConfig(next) {
			if (store.failWrites) throw store.failWrites
			config = next
		},
		async getDevice() {
			return device
		},
		async setDevice(next) {
			if (store.failWrites) throw store.failWrites
			device = next
		},
		async getLocale() {
			return locale
		},
		async setLocale(next) {
			locale = next
		},
		close() {},
	}
	return store
}

const shoonyaDraft = (time = '2026-12-08T06:00:00+08:00'): EntryDraft => ({
	practiceId: 'shoonya' as PracticeId,
	performedAt: time as LocalDateTime,
	values: { ['shoonya/minutes' as MeasureKey]: 15 },
	note: '',
})

describe('createPracticeController', () => {
	it('loads snapshot with default locale and rejects logging before device is named', async () => {
		const store = createMemoryStore()
		let snap = await loadSnapshot(store, 'en')
		expect(snap.locale).toBe('en')
		expect(snap.device).toBeNull()

		const ctrl = createPracticeController(snap, (patch) => {
			snap = { ...snap, ...patch }
		}, { saveFile: () => {} })

		await expect(ctrl.logEntry(shoonyaDraft())).rejects.toThrow(/Name this device/)
		await expect(ctrl.setDeviceName('   ')).rejects.toThrow(/blank/i)
	})

	it('preserves another tab rename and deviceId on exportLog and setDeviceName', async () => {
		const device: DeviceSettings = {
			deviceName: 'phone',
			deviceId: 'd0000000001' as DeviceId,
			lastExportedAt: null,
		}
		const store = createMemoryStore({ device })
		let tabA = await loadSnapshot(store, 'en')
		const saved: ExportFilePayload[] = []
		const ctrlA = createPracticeController(
			tabA,
			(patch) => {
				tabA = { ...tabA, ...patch }
			},
			{
				saveFile: (f) => {
					saved.push(f)
				},
			},
		)

		// Another tab renames the device in storage while tabA still holds stale snapshot.
		await store.setDevice({ ...device, deviceName: 'pixel' })

		await ctrlA.exportSync()
		expect(saved).toHaveLength(1)
		expect(saved[0]?.fileName).toContain('pixel')
		expect(saved[0]?.fileName.endsWith('.jsonl')).toBe(true)
		const storedAfterExport = await store.getDevice()
		expect(storedAfterExport?.deviceName).toBe('pixel')
		expect(storedAfterExport?.deviceId).toBe(device.deviceId)
		expect(storedAfterExport?.lastExportedAt).not.toBeNull()

		// A stale tab calling setDeviceName preserves both deviceId and lastExportedAt.
		await ctrlA.setDeviceName('pixel-9')
		const storedAfterRename = await store.getDevice()
		expect(storedAfterRename?.deviceName).toBe('pixel-9')
		expect(storedAfterRename?.deviceId).toBe(device.deviceId)
		expect(storedAfterRename?.lastExportedAt).toBe(storedAfterExport?.lastExportedAt)
	})

	it('preserves the original write error when readback also fails in reviseEntries', async () => {
		const store = createMemoryStore({
			device: { deviceName: 'phone', deviceId: 'd0000000001' as DeviceId, lastExportedAt: null },
		})
		let snap: LoadedSnapshot = await loadSnapshot(store, 'en')
		const ctrl = createPracticeController(
			snap,
			(patch) => {
				snap = { ...snap, ...patch }
			},
			{ saveFile: () => {} },
		)

		store.failWrites = new Error('QuotaExceededError')
		store.failReads = new Error('SecondaryReadFailure')
		await expect(ctrl.logEntry(shoonyaDraft())).rejects.toThrow('QuotaExceededError')
	})

	it('supports log, edit, delete, and restoreRevision lifecycle', async () => {
		const store = createMemoryStore({
			device: { deviceName: 'phone', deviceId: 'd0000000001' as DeviceId, lastExportedAt: null },
		})
		let snap = await loadSnapshot(store, 'en')
		const make = () =>
			createPracticeController(
				snap,
				(patch) => {
					snap = { ...snap, ...patch }
				},
				{ saveFile: () => {} },
			)

		const created = await make().logEntry(shoonyaDraft())
		expect(make().currentEntries).toHaveLength(1)

		await make().editEntry(created.entryId, { ...shoonyaDraft(), note: 'quiet' })
		expect(make().currentEntries[0]?.note).toBe('quiet')

		await make().deleteEntry(created.entryId)
		expect(make().currentEntries).toHaveLength(0)

		await make().restoreRevision(created.entryId, created.revisionId)
		expect(make().currentEntries).toHaveLength(1)
		expect(make().currentEntries[0]?.note).toBe('')
	})

	it('plans and applies CSV imports against fresh storage and replans on concurrent edits', async () => {
		const store = createMemoryStore({
			device: { deviceName: 'phone', deviceId: 'd0000000001' as DeviceId, lastExportedAt: null },
		})
		let snap = await loadSnapshot(store, 'en')
		const make = () =>
			createPracticeController(
				snap,
				(patch) => {
					snap = { ...snap, ...patch }
				},
				{ saveFile: () => {} },
			)

		const csv = 'date,time,tz,practice,values\r\n2026-12-08,06:15,+08:00,Shoonya Meditation,15\r\n'
		const preview = await make().planImportBytes('import.csv', encodeUtf8(csv))
		expect(preview.kind).toBe('csv')
		if (preview.kind !== 'csv') throw new Error('expected csv preview')
		expect(preview.errors).toEqual([])
		expect(preview.plan.spreadsheetEdits).toHaveLength(1)

		// Concurrent write invalidates basis.
		await make().logEntry(shoonyaDraft('2026-12-08T07:00:00+08:00'))
		const firstAttempt = await make().applyLogImport(preview)
		expect('replanned' in firstAttempt).toBe(true)
		if (!('replanned' in firstAttempt)) throw new Error('expected replanned')

		const secondAttempt = await make().applyLogImport(firstAttempt.replanned)
		expect(secondAttempt).toEqual({ saved: 1, configUpdated: false })
		expect(make().currentEntries).toHaveLength(2)

		// deleteEntries skips already-deleted entries cleanly.
		const ids: EntryId[] = make().currentEntries.map((e) => e.entryId)
		const deleted = await make().deleteEntries([...ids, ...ids])
		expect(deleted).toHaveLength(2)
		expect(make().currentEntries).toHaveLength(0)
	})

	it('does not overwrite an Entry logged while exportSync awaits saveFile', async () => {
		const store = createMemoryStore({
			device: { deviceName: 'phone', deviceId: 'd0000000001' as DeviceId, lastExportedAt: null },
		})
		let snap = await loadSnapshot(store, 'en')
		let releaseExport!: () => void
		const exportWait = new Promise<void>((resolve) => {
			releaseExport = resolve
		})
		const make = () =>
			createPracticeController(
				snap,
				(patch) => {
					snap = { ...snap, ...patch }
				},
				{ saveFile: () => exportWait },
			)

		const exporting = make().exportSync()
		// Log a new Entry while exportSync is suspended in saveFile.
		await make().logEntry(shoonyaDraft('2026-12-08T08:00:00+08:00'))
		expect(snap.index.revisions).toHaveLength(1)

		releaseExport()
		await exporting
		expect(snap.index.revisions).toHaveLength(1)
		expect(snap.device?.lastExportedAt).not.toBeNull()
	})

	it('exports delta sync and imports one-file Sync (.jsonl) with bundled Config', async () => {
		const storeA = createMemoryStore({
			device: { deviceName: 'phone', deviceId: 'd0000000001' as DeviceId, lastExportedAt: null },
		})
		let snapA = await loadSnapshot(storeA, 'en')
		const exportedFiles: ExportFilePayload[] = []
		const makeA = () =>
			createPracticeController(
				snapA,
				(patch) => {
					snapA = { ...snapA, ...patch }
				},
				{ saveFile: (f) => void exportedFiles.push(f) },
			)

		await makeA().logEntry(shoonyaDraft('2026-12-08T06:00:00+08:00'))
		const fullSync = await makeA().exportSync({ mode: 'full' })
		expect(fullSync.mode).toBe('full')
		expect(fullSync.revisionCount).toBe(1)

		// Add a Routine and a second Entry after first sync, then export delta.
		await makeA().saveConfig({
			...snapA.config,
			routines: [{ id: 'rt1', practiceId: 'shoonya' as PracticeId, timesPerDay: 1, since: '2026-12-08' as never }],
		})
		await makeA().logEntry(shoonyaDraft('2026-12-08T18:00:00+08:00'))
		const deltaSync = await makeA().exportSync({ mode: 'delta' })
		expect(deltaSync.mode).toBe('delta')
		expect(deltaSync.revisionCount).toBe(1)

		// Import full then delta onto device B, applying bundled Config.
		const storeB = createMemoryStore({
			device: { deviceName: 'laptop', deviceId: 'd0000000002' as DeviceId, lastExportedAt: null },
		})
		let snapB = await loadSnapshot(storeB, 'en')
		const makeB = () =>
			createPracticeController(
				snapB,
				(patch) => {
					snapB = { ...snapB, ...patch }
				},
				{ saveFile: () => {} },
			)

		const prevFull = await makeB().planImportBytes(fullSync.fileName, encodeUtf8(fullSync.content))
		expect(prevFull.kind).toBe('sync')
		if (prevFull.kind !== 'sync') throw new Error('expected sync')
		expect(await makeB().applyLogImport(prevFull, { applyConfig: true })).toEqual({ saved: 1, configUpdated: false })

		const prevDelta = await makeB().planImportBytes(deltaSync.fileName, encodeUtf8(deltaSync.content))
		expect(prevDelta.kind).toBe('sync')
		if (prevDelta.kind !== 'sync') throw new Error('expected sync')
		expect(prevDelta.configLines).toHaveLength(1)
		expect(await makeB().applyLogImport(prevDelta, { applyConfig: true })).toEqual({ saved: 1, configUpdated: true })
		expect(makeB().currentEntries).toHaveLength(2)
		expect(makeB().config.routines).toHaveLength(1)
	})

	it('uses the latest stored device name when logging after another tab renames the device', async () => {
		const device: DeviceSettings = { deviceName: 'phone', deviceId: 'd0000000001' as DeviceId, lastExportedAt: null }
		const store = createMemoryStore({ device })
		let snap = await loadSnapshot(store, 'en')
		const ctrl = createPracticeController(
			snap,
			(patch) => {
				snap = { ...snap, ...patch }
			},
			{ saveFile: () => {} },
		)
		await store.setDevice({ ...device, deviceName: 'pixel' })
		const created = await ctrl.logEntry(shoonyaDraft())
		expect(created.device).toBe('pixel')
		expect(snap.device?.deviceName).toBe('pixel')
	})

	it('ignores legacy v1 lastExportedAt for delta sync until a v2 full export completes, and reconciles cross-tab writes', async () => {
		const revisions: Revision[] = []
		let config = SEED_CONFIG
		let device: DeviceSettings | null = {
			deviceName: 'phone',
			deviceId: 'd0000000001' as DeviceId,
			lastExportedAt: '2026-12-08T00:00:00.000Z' as Revision['recordedAt'],
		}
		const store: Store = {
			allRevisions: async () => [...revisions],
			currentSyncCursor: async () => revisions.length,
			snapshotForSync: async (sinceCursor) => ({
				revisions: sinceCursor !== undefined && sinceCursor !== null ? revisions.slice(sinceCursor) : [...revisions],
				cursor: revisions.length,
			}),
			revisionsSinceCursor: async (cursor) => ({
				revisions: revisions.slice(cursor),
				cursor: revisions.length,
			}),
			addRevisionsIfUnchanged: async (basis, incoming) => {
				if (revisions.length !== basis) return null
				revisions.push(...incoming)
				return incoming.length
			},
			reviseEntries: async (entryIds, build) => {
				const allowed = new Set(entryIds)
				const built = build((id) => (allowed.has(id) ? revisions.filter((r) => r.entryId === id) : []))
				revisions.push(...built)
				return built
			},
			getConfig: async () => config,
			setConfig: async (next) => {
				config = next
			},
			getDevice: async () => device,
			setDevice: async (next) => {
				device = next
			},
			getLocale: async () => 'en',
			setLocale: async () => {},
			close: () => {},
		}

		let snapA = await loadSnapshot(store, 'en')
		let snapB = await loadSnapshot(store, 'en')
		const ctrlA = () =>
			createPracticeController(
				snapA,
				(patch) => {
					snapA = { ...snapA, ...patch }
				},
				{ saveFile: () => {} },
				() => snapA,
			)
		const ctrlB = () =>
			createPracticeController(
				snapB,
				(patch) => {
					snapB = { ...snapB, ...patch }
				},
				{ saveFile: () => {} },
				() => snapB,
			)

		// Even though legacy lastExportedAt is set, pendingDeltaCount is 0 and delta falls back to full until v2 sync runs.
		await ctrlA().logEntry(shoonyaDraft('2026-12-08T06:00:00+08:00'))
		expect(ctrlA().pendingDeltaCount).toBe(0)
		const firstExport = await ctrlA().exportSync({ mode: 'delta' })
		expect(firstExport.mode).toBe('full')
		expect(firstExport.revisionCount).toBe(1)

		// Tab B writes an Entry; Tab A's next write reconciles Tab B's Entry into Tab A's index.
		await ctrlB().logEntry(shoonyaDraft('2026-12-08T07:00:00+08:00'))
		await ctrlA().logEntry(shoonyaDraft('2026-12-08T08:00:00+08:00'))
		expect(ctrlA().currentEntries).toHaveLength(3)
		expect(ctrlA().pendingDeltaCount).toBe(2)

		const deltaExport = await ctrlA().exportSync({ mode: 'delta' })
		expect(deltaExport.mode).toBe('delta')
		expect(deltaExport.revisionCount).toBe(2)
	})
})
