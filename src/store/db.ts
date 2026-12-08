// IndexedDB persistence. The Log is append-only: Revisions are only ever added.
import { openDB, type DBSchema, type IDBPObjectStore } from 'idb'
import { SEED_CONFIG } from '../domain/catalog'
import type { Config, DeviceSettings, EntryId, Revision, RevisionId } from '../domain/types'

export interface Store {
	/** Every Revision on this device. */
	allRevisions(): Promise<Revision[]>
	/**
	 * Adds Revisions when the Log still holds `basis` Revisions, checked in the same transaction, so no
	 * other tab writes in between. A revisionId already present is skipped. Returns how many were new,
	 * or null, having added nothing, when the Log holds a different number.
	 */
	addRevisionsIfUnchanged(basis: number, revisions: readonly Revision[]): Promise<number | null>
	/**
	 * Reads the Revisions of `entryIds` and adds the Revisions `build` makes from them, in one transaction,
	 * so a write from another tab lands before the read or after the add, never between. `historyOf` returns
	 * an empty list for an Entry outside `entryIds`. Returns what `build` returned. If `build` throws, nothing is added.
	 */
	reviseEntries<T extends readonly Revision[]>(entryIds: readonly EntryId[], build: (historyOf: (entryId: EntryId) => Revision[]) => T): Promise<T>
	/** The Config, or the seed Config on first run. */
	getConfig(): Promise<Config>
	setConfig(config: Config): Promise<void>
	/** Null until the Practitioner names this device. */
	getDevice(): Promise<DeviceSettings | null>
	setDevice(settings: DeviceSettings): Promise<void>
	close(): void
}

interface Schema extends DBSchema {
	revisions: { key: RevisionId; value: Revision; indexes: { entryId: EntryId } }
	settings: { key: 'config' | 'device'; value: Config | DeviceSettings }
}

const isConfig = (v: Config | DeviceSettings): v is Config => 'catalog' in v

/** Opens the `practice-tracking` database, creating it on first run. */
export async function openStore(name = 'practice-tracking'): Promise<Store> {
	const db = await openDB<Schema>(name, 1, {
		upgrade(db) {
			db.createObjectStore('revisions', { keyPath: 'revisionId' }).createIndex('entryId', 'entryId')
			db.createObjectStore('settings')
		},
	})

	/** Runs `work` in one readwrite transaction on the Log and resolves once the transaction commits. */
	const inWriteTransaction = async <T>(work: (store: IDBPObjectStore<Schema, ['revisions'], 'revisions', 'readwrite'>) => Promise<T>): Promise<T> => {
		const tx = db.transaction('revisions', 'readwrite')
		const [result] = await Promise.all([work(tx.store), tx.done])
		return result
	}

	return {
		allRevisions: () => db.getAll('revisions'),

		addRevisionsIfUnchanged: (basis, revisions) =>
			inWriteTransaction(async (log) => {
				if ((await log.count()) !== basis) return null
				let added = 0
				for (const r of revisions) {
					if ((await log.getKey(r.revisionId)) !== undefined) continue
					await log.add(r)
					added++
				}
				return added
			}),

		reviseEntries: (entryIds, build) =>
			inWriteTransaction(async (log) => {
				const histories = new Map(await Promise.all(entryIds.map(async (id) => [id, await log.index('entryId').getAll(id)] as const)))
				const built = build((id) => histories.get(id) ?? [])
				for (const r of built) await log.add(r)
				return built
			}),

		async getConfig() {
			// The stored Config is the Practitioner's own, even when it lacks seed measures.
			const stored = await db.get('settings', 'config')
			return stored && isConfig(stored) ? stored : SEED_CONFIG
		},

		async setConfig(config) {
			await db.put('settings', config, 'config')
		},

		async getDevice() {
			const stored = await db.get('settings', 'device')
			return stored && !isConfig(stored) ? stored : null
		},

		async setDevice(settings) {
			await db.put('settings', settings, 'device')
		},

		close: () => db.close(),
	}
}
