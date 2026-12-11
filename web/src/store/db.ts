// IndexedDB persistence. The Log is append-only: Revisions are only ever added.
import { openDB, type DBSchema, type IDBPObjectStore } from 'idb'
import { isLocale, SEED_CONFIG, type Config, type DeviceSettings, type EntryId, type Locale, type Revision, type RevisionId, type Store } from '@practice-tracking/core'

export type { Store }

interface Schema extends DBSchema {
	revisions: { key: RevisionId; value: Revision; indexes: { entryId: EntryId } }
	settings: { key: 'config' | 'device' | 'locale'; value: Config | DeviceSettings | Locale }
}

const isConfig = (v: Config | DeviceSettings | Locale): v is Config => typeof v === 'object' && v !== null && 'catalog' in v
const isDevice = (v: Config | DeviceSettings | Locale): v is DeviceSettings => typeof v === 'object' && v !== null && 'deviceId' in v

/** Opens the `practice-tracking` database, creating it on first run. */
export async function openStore(name = 'practice-tracking'): Promise<Store> {
	const db = await openDB<Schema>(name, 1, {
		upgrade(db) {
			db.createObjectStore('revisions', { keyPath: 'revisionId' }).createIndex('entryId', 'entryId')
			db.createObjectStore('settings')
		},
		blocking(_currentVersion, _blockedVersion, event) {
			;(event.target as IDBDatabase | null)?.close()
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
			return stored && isDevice(stored) ? stored : null
		},

		async setDevice(settings) {
			await db.put('settings', settings, 'device')
		},

		async getLocale() {
			const stored = await db.get('settings', 'locale')
			return isLocale(stored) ? stored : null
		},

		async setLocale(locale) {
			await db.put('settings', locale, 'locale')
		},

		close: () => db.close(),
	}
}
