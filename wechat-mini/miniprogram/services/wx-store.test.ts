import { describe, expect, it } from 'vitest'
import { SEED_CONFIG, type Config, type DeviceSettings, type EntryId, type Revision, type RevisionId } from '../core/index'
import { createWxStore, type WxStorageAdapter } from './wx-store'

function memoryAdapter(withFs = true): WxStorageAdapter & { files: Map<string, string>; kv: Map<string, unknown> } {
	const kv = new Map<string, unknown>()
	const files = new Map<string, string>()
	return {
		kv,
		files,
		getStorageSync: (key) => kv.get(key),
		setStorageSync: (key, val) => void kv.set(key, val),
		...(withFs
			? {
					readFileText: (name) => files.get(name) ?? null,
					writeFileText: (name, content) => void files.set(name, content),
				}
			: {}),
	}
}

const rev = (revisionId: string, over: Partial<Revision> = {}): Revision =>
	({
		v: 1,
		revisionId,
		entryId: 'e000000000001',
		parentRevisionId: null,
		recordedAt: '2026-12-07T22:10:00.000Z',
		device: '微信',
		deviceId: 'd0000000001',
		deleted: false,
		practiceId: 'shambhavi',
		performedAt: '2026-12-08T06:10:00+08:00',
		values: { 'shambhavi/times': 1 },
		note: '早课',
		pairedWith: null,
		...over,
	}) as Revision

describe('createWxStore', () => {
	it('returns seed Config, null device, null locale, and empty revisions on first run', async () => {
		const store = createWxStore(memoryAdapter(true))
		expect(await store.getConfig()).toEqual(SEED_CONFIG)
		expect(await store.getDevice()).toBeNull()
		expect(await store.getLocale()).toBeNull()
		expect(await store.allRevisions()).toEqual([])
	})

	it('stores revisions in FileSystemManager file and respects basis check', async () => {
		const adapter = memoryAdapter(true)
		const store = createWxStore(adapter)
		const a = rev('r0000000000000001')
		const b = rev('r0000000000000002', { entryId: 'e000000000002' as EntryId })
		expect(await store.addRevisionsIfUnchanged(0, [a])).toBe(1)
		expect(adapter.files.has('practice-revisions.json')).toBe(true)
		// Stale basis returns null and writes nothing.
		expect(await store.addRevisionsIfUnchanged(0, [b])).toBeNull()
		expect(await store.allRevisions()).toEqual([a])
		// Duplicate revisionId is skipped.
		expect(await store.addRevisionsIfUnchanged(1, [a, b])).toBe(1)
		expect(await store.allRevisions()).toEqual([a, b])
	})

	it('falls back cleanly to wx storage when FileSystemManager is unavailable', async () => {
		const adapter = memoryAdapter(false)
		const store = createWxStore(adapter)
		const a = rev('r0000000000000001')
		expect(await store.addRevisionsIfUnchanged(0, [a])).toBe(1)
		expect(await store.allRevisions()).toEqual([a])
	})

	it('serializes reviseEntries atomically and rolls back when build throws', async () => {
		const store = createWxStore(memoryAdapter(true))
		const a = rev('r0000000000000001')
		await store.addRevisionsIfUnchanged(0, [a])
		const b = rev('r0000000000000002', { parentRevisionId: a.revisionId as RevisionId })
		const written = await store.reviseEntries([a.entryId], (historyOf) => {
			expect(historyOf(a.entryId)).toEqual([a])
			return [b]
		})
		expect(written).toEqual([b])
		await expect(
			store.reviseEntries([a.entryId], () => {
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')
		expect(await store.allRevisions()).toEqual([a, b])
	})

	it('persists config, device, and locale across store re-instantiation', async () => {
		const adapter = memoryAdapter(true)
		const first = createWxStore(adapter)
		const device: DeviceSettings = { deviceName: '我的微信', deviceId: 'd0000000001' as DeviceSettings['deviceId'], lastExportedAt: null }
		const config: Config = { ...SEED_CONFIG }
		await first.setDevice(device)
		await first.setConfig(config)
		await first.setLocale('en')

		const second = createWxStore(adapter)
		expect(await second.getDevice()).toEqual(device)
		expect(await second.getConfig()).toEqual(config)
		expect(await second.getLocale()).toBe('en')
	})

	it('caches revisions in memory and surfaces a clear error on corrupted JSON', async () => {
		let reads = 0
		const files = new Map<string, string>()
		const store = createWxStore({
			getStorageSync: () => undefined,
			setStorageSync: () => {},
			readFileText: (name) => {
				reads++
				return files.get(name) ?? null
			},
			writeFileText: (name, content) => {
				files.set(name, content)
			},
		})
		const a = rev('r0000000000000001')
		await store.addRevisionsIfUnchanged(0, [a])
		await store.allRevisions()
		await store.allRevisions()
		expect(reads).toBe(1)

		const corrupted = createWxStore({
			getStorageSync: () => undefined,
			setStorageSync: () => {},
			readFileText: () => '{broken',
			writeFileText: () => {},
		})
		await expect(corrupted.allRevisions()).rejects.toThrow(/corrupted/i)
	})

	it('does not cache transient filesystem read failures as empty history', async () => {
		const existing = rev('r0000000000000001')
		let shouldFail = true
		const files = new Map<string, string>([['practice-revisions.json', JSON.stringify([existing])]])
		const store = createWxStore({
			getStorageSync: () => undefined,
			setStorageSync: () => {},
			readFileText: (name) => {
				if (shouldFail) throw new Error('EIO: temporary read error')
				return files.get(name) ?? null
			},
			writeFileText: (name, content) => {
				files.set(name, content)
			},
		})
		await expect(store.allRevisions()).rejects.toThrow(/EIO/)

		shouldFail = false
		expect(await store.allRevisions()).toEqual([existing])
		const added = rev('r0000000000000002')
		expect(await store.addRevisionsIfUnchanged(1, [added])).toBe(1)
		expect(await store.allRevisions()).toEqual([existing, added])
	})
})
