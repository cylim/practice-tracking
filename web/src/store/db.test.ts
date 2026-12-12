import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { describe, expect, it } from 'vitest'
import { configToJsonObject, SEED_CONFIG, type Config, type DeviceSettings, type Revision, type Routine } from '@practice-tracking/core'
import { openStore } from './db'

let dbCount = 0
const freshName = () => `practice-tracking-test-${++dbCount}`

const rev = (revisionId: string, over: Partial<Revision> = {}): Revision =>
	({
		v: 1,
		revisionId,
		entryId: 'e000000000001',
		parentRevisionId: null,
		recordedAt: '2026-12-07T22:10:00.000Z',
		device: 'phone',
		deviceId: 'd0000000001',
		deleted: false,
		practiceId: 'sck',
		performedAt: '2026-12-08T06:10:00+08:00',
		values: { 'sck/naga/repetitions': 6, 'sck/nadha/done': 1 },
		note: 'early, ते',
		pairedWith: null,
		...over,
	}) as Revision

const byId = (a: Revision, b: Revision) => (a.revisionId < b.revisionId ? -1 : 1)

describe('openStore', () => {
	it('returns the seed Config and no device on first run', async () => {
		const store = await openStore(freshName())
		expect(await store.getConfig()).toEqual(SEED_CONFIG)
		expect(await store.getDevice()).toBeNull()
		expect(await store.allRevisions()).toEqual([])
		store.close()
	})

	it('hands build the Revisions of each named Entry and adds what it returns', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		const other = rev('r0000000000000003', { entryId: 'e000000000002' } as Partial<Revision>)
		await store.addRevisionsIfUnchanged(0, [a, other])
		const b = rev('r0000000000000002', { parentRevisionId: a.revisionId } as Partial<Revision>)
		const seen: Revision[][] = []
		const written = await store.reviseEntries([a.entryId], (historyOf) => {
			seen.push(historyOf(a.entryId), historyOf('e000000000009' as Revision['entryId']))
			return [b]
		})
		expect(seen).toEqual([[a], []])
		expect(written).toEqual([b])
		expect((await store.allRevisions()).sort(byId)).toEqual([a, b, other])
		store.close()
	})

	it('adds nothing when build throws', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		await store.addRevisionsIfUnchanged(0, [a])
		const failed = store.reviseEntries([a.entryId], () => {
			throw new Error('no winner')
		})
		await expect(failed).rejects.toThrow('no winner')
		expect(await store.allRevisions()).toEqual([a])
		store.close()
	})

	it('stores the union of overlapping batches and counts only new Revisions', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		const b = rev('r0000000000000002', { parentRevisionId: a.revisionId })
		const c = rev('r0000000000000003', { entryId: 'e000000000002' as Revision['entryId'] })
		expect(await store.addRevisionsIfUnchanged(0, [a, b])).toBe(2)
		expect(await store.addRevisionsIfUnchanged(2, [b, c, c])).toBe(1)
		expect(await store.addRevisionsIfUnchanged(3, [])).toBe(0)
		expect((await store.allRevisions()).sort(byId)).toEqual([a, b, c])
		store.close()
	})

	it('adds nothing and returns null when another connection added Revisions since the basis', async () => {
		const name = freshName()
		const tabA = await openStore(name)
		const tabB = await openStore(name)
		const a = rev('r0000000000000001')
		const b = rev('r0000000000000002', { entryId: 'e000000000002' as Revision['entryId'] })
		await tabB.addRevisionsIfUnchanged(0, [a])
		expect(await tabA.addRevisionsIfUnchanged(0, [b])).toBeNull()
		expect(await tabA.allRevisions()).toEqual([a])
		tabA.close()
		tabB.close()
	})

	it('keeps the first stored copy when a revisionId comes again with other values', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		await store.addRevisionsIfUnchanged(0, [a])
		expect(await store.addRevisionsIfUnchanged(1, [rev('r0000000000000001', { note: 'changed' })])).toBe(0)
		expect(await store.allRevisions()).toEqual([a])
		store.close()
	})

	it('round-trips Revision values, deletes, and pairing unchanged', async () => {
		const store = await openStore(freshName())
		const deleted = rev('r0000000000000009', {
			deleted: true,
			values: {},
			note: '=SUM(A1)',
			pairedWith: 'e000000000007' as Revision['entryId'],
			parentRevisionId: 'r0000000000000008' as Revision['revisionId'],
		})
		const yoga = rev('r000000000000000a', { practiceId: 'yogasanas' as Revision['practiceId'], values: { 'yogasanas/postures': 65, 'yogasanas/seconds': 15.5 } as Revision['values'] })
		await store.addRevisionsIfUnchanged(0, [deleted, yoga])
		expect((await store.allRevisions()).sort(byId)).toEqual([deleted, yoga])
		store.close()
	})

	it('persists the Config, device, and Log across close and reopen', async () => {
		const name = freshName()
		const config: Config = {
			...SEED_CONFIG,
			routines: [{ id: 'shambhavi-twice', practiceId: 'shambhavi', timesPerDay: 2, since: '2026-12-01', mandala: { startDate: '2026-12-01', days: 40 } } as Routine],
		}
		const device: DeviceSettings = { deviceName: 'Pixel', deviceId: 'd0000000001' as DeviceSettings['deviceId'], lastExportedAt: '2026-12-07T22:10:04.120Z' as DeviceSettings['lastExportedAt'] }
		const first = await openStore(name)
		await first.setConfig(config)
		await first.setDevice(device)
		await first.addRevisionsIfUnchanged(0, [rev('r0000000000000001')])
		first.close()

		const second = await openStore(name)
		expect(await second.getConfig()).toEqual(config)
		expect(await second.getDevice()).toEqual(device)
		expect(await second.allRevisions()).toEqual([rev('r0000000000000001')])
		second.close()
	})

	it('keeps a stored Config that lacks seed measures as the Practitioner saved it', async () => {
		const name = freshName()
		const trimmed: Config = {
			...SEED_CONFIG,
			catalog: { ...SEED_CONFIG.catalog, practices: SEED_CONFIG.catalog.practices.slice(0, 2), measureKeys: SEED_CONFIG.catalog.measureKeys.slice(0, 2) },
		}
		const first = await openStore(name)
		await first.setConfig(trimmed)
		first.close()
		const second = await openStore(name)
		expect(await second.getConfig()).toEqual(trimmed)
		second.close()
	})

	it('queries Revisions strictly after a cursor via the recordedAt index', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001', { recordedAt: '2026-12-07T22:00:00.000Z' as Revision['recordedAt'] })
		const b = rev('r0000000000000002', { recordedAt: '2026-12-07T22:10:00.000Z' as Revision['recordedAt'] })
		const c = rev('r0000000000000003', { recordedAt: '2026-12-07T22:20:00.000Z' as Revision['recordedAt'] })
		await store.addRevisionsIfUnchanged(0, [a, b, c])
		const delta = await store.revisionsSince!('2026-12-07T22:10:00.000Z' as Revision['recordedAt'])
		expect(delta).toEqual([c])
		store.close()
	})

	it('upgrades an existing v1 database to v2 by adding the recordedAt index without losing data', async () => {
		const name = freshName()
		const a = rev('r0000000000000001', { recordedAt: '2026-12-07T22:00:00.000Z' as Revision['recordedAt'] })
		const b = rev('r0000000000000002', { entryId: 'e000000000002' as Revision['entryId'], recordedAt: '2026-12-07T22:30:00.000Z' as Revision['recordedAt'] })
		const v1 = await openDB(name, 1, {
			upgrade(db) {
				const revStore = db.createObjectStore('revisions', { keyPath: 'revisionId' })
				revStore.createIndex('entryId', 'entryId')
				db.createObjectStore('settings')
			},
		})
		await v1.add('revisions', a)
		await v1.add('revisions', b)
		v1.close()

		const upgraded = await openStore(name)
		expect((await upgraded.allRevisions()).sort(byId)).toEqual([a, b])
		expect(await upgraded.revisionsSince!('2026-12-07T22:15:00.000Z' as Revision['recordedAt'])).toEqual([b])
		upgraded.close()
	})

	it('tracks monotonic syncCursor across late imports and commits Revisions and Config atomically', async () => {
		const name = freshName()
		const store = await openStore(name)
		const first = rev('r0000000000000001', { recordedAt: '2026-12-08T10:00:00.000Z' as Revision['recordedAt'] })
		await store.addRevisionsIfUnchanged(0, [first])
		const fullSnap = await store.snapshotForSync!()
		expect(fullSnap.revisions).toEqual([first])
		expect(fullSnap.cursor).toBe(1)

		// Import a late Revision authored earlier than `first`, alongside a Config update.
		const latePeerRev = rev('r0000000000000002', {
			entryId: 'e000000000002' as Revision['entryId'],
			recordedAt: '2026-12-07T01:00:00.000Z' as Revision['recordedAt'],
		})
		const nextConfig: Config = {
			...SEED_CONFIG,
			routines: [{ id: 'rt-atomic', practiceId: 'shambhavi', timesPerDay: 2, since: '2026-12-01' } as Routine],
		}
		const wrongConfigRes = await store.commitImport!({
			basis: 1,
			revisions: [latePeerRev],
			configUpdate: { expectedConfigJson: '{"mismatch":true}', nextConfig },
		})
		expect(wrongConfigRes).toEqual({ ok: false })
		expect(await store.allRevisions()).toEqual([first])

		const okRes = await store.commitImport!({
			basis: 1,
			revisions: [latePeerRev],
			configUpdate: { expectedConfigJson: JSON.stringify(configToJsonObject(SEED_CONFIG)), nextConfig },
		})
		expect(okRes).toEqual({ ok: true, saved: 1, configUpdated: true, cursor: 2 })
		expect(await store.getConfig()).toEqual(nextConfig)

		// Delta snapshot after cursor 1 includes the late-imported peer Revision despite its older recordedAt!
		const deltaSnap = await store.snapshotForSync!(fullSnap.cursor)
		expect(deltaSnap.revisions).toEqual([latePeerRev])
		expect(deltaSnap.cursor).toBe(2)
		store.close()
	})
})
