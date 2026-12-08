import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { SEED_CONFIG } from '../domain/catalog'
import type { Config, DeviceSettings, Revision, Routine } from '../domain/types'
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

	it('reads the Revisions of one Entry', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		const b = rev('r0000000000000002', { parentRevisionId: a.revisionId } as Partial<Revision>)
		const other = rev('r0000000000000003', { entryId: 'e000000000002' } as Partial<Revision>)
		await store.addRevisions([a, other, b])
		expect((await store.revisionsOf(a.entryId)).sort(byId)).toEqual([a, b])
		store.close()
	})

	it('stores the union of overlapping batches and counts only new Revisions', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		const b = rev('r0000000000000002', { parentRevisionId: a.revisionId })
		const c = rev('r0000000000000003', { entryId: 'e000000000002' as Revision['entryId'] })
		expect(await store.addRevisions([a, b])).toBe(2)
		expect(await store.addRevisions([b, c, c])).toBe(1)
		expect(await store.addRevisions([])).toBe(0)
		expect((await store.allRevisions()).sort(byId)).toEqual([a, b, c])
		store.close()
	})

	it('keeps the first stored copy when a revisionId comes again with other values', async () => {
		const store = await openStore(freshName())
		const a = rev('r0000000000000001')
		await store.addRevisions([a])
		expect(await store.addRevisions([rev('r0000000000000001', { note: 'changed' })])).toBe(0)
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
		await store.addRevisions([deleted, yoga])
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
		await first.addRevisions([rev('r0000000000000001')])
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
})
