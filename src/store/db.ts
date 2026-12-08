// IndexedDB persistence. The Log is append-only: Revisions are only ever added.
import { openDB, type DBSchema } from 'idb'
import { SEED_CONFIG } from '../domain/catalog'
import type { Config, DeviceSettings, EntryId, Revision, RevisionId } from '../domain/types'

export interface Store {
	/** Every Revision on this device. */
	allRevisions(): Promise<Revision[]>
	/** Every Revision of one Entry, read now, so a write never builds on a stale copy. */
	revisionsOf(entryId: EntryId): Promise<Revision[]>
	/** Adds Revisions in one transaction. A revisionId already present is skipped. Returns how many were new. */
	addRevisions(revisions: readonly Revision[]): Promise<number>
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

	return {
		allRevisions: () => db.getAll('revisions'),
		revisionsOf: (entryId) => db.getAllFromIndex('revisions', 'entryId', entryId),

		async addRevisions(revisions) {
			const tx = db.transaction('revisions', 'readwrite')
			const add = async () => {
				let added = 0
				for (const r of revisions) {
					if ((await tx.store.getKey(r.revisionId)) !== undefined) continue
					await tx.store.add(r)
					added++
				}
				return added
			}
			const [added] = await Promise.all([add(), tx.done])
			return added
		},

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
