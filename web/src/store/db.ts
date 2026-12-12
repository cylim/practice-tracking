// IndexedDB persistence. The Log is append-only: Revisions are only ever added.
import { openDB, type DBSchema, type IDBPObjectStore } from 'idb'
import {
	configToJsonObject,
	isLocale,
	SEED_CONFIG,
	type CommitImportOptions,
	type CommitImportResult,
	type Config,
	type DeviceSettings,
	type EntryId,
	type Locale,
	type Revision,
	type RevisionId,
	type Store,
	type SyncSnapshot,
	type UtcDateTime,
} from '@practice-tracking/core'

export type { Store }

interface Schema extends DBSchema {
	revisions: { key: RevisionId; value: Revision; indexes: { entryId: EntryId; recordedAt: UtcDateTime } }
	sync_log: { key: number; value: RevisionId }
	settings: { key: 'config' | 'device' | 'locale'; value: Config | DeviceSettings | Locale }
}

const isConfig = (v: Config | DeviceSettings | Locale): v is Config => typeof v === 'object' && v !== null && 'catalog' in v
const isDevice = (v: Config | DeviceSettings | Locale): v is DeviceSettings => typeof v === 'object' && v !== null && 'deviceId' in v

async function lastSyncLogKey(syncLog: IDBPObjectStore<Schema, readonly ('revisions' | 'sync_log' | 'settings')[], 'sync_log', 'readonly' | 'readwrite'>): Promise<number> {
	const cursor = await syncLog.openKeyCursor(null, 'prev')
	return cursor ? cursor.key : 0
}

/** Opens the `practice-tracking` database, creating or upgrading it as needed. */
export async function openStore(name = 'practice-tracking'): Promise<Store> {
	const db = await openDB<Schema>(name, 3, {
		upgrade(db, oldVersion, _newVersion, tx) {
			if (oldVersion < 1) {
				const revStore = db.createObjectStore('revisions', { keyPath: 'revisionId' })
				revStore.createIndex('entryId', 'entryId')
				revStore.createIndex('recordedAt', 'recordedAt')
				db.createObjectStore('settings')
			} else if (oldVersion < 2) {
				const revStore = tx.objectStore('revisions')
				if (!revStore.indexNames.contains('recordedAt')) {
					revStore.createIndex('recordedAt', 'recordedAt')
				}
			}
			if (oldVersion < 3 && !db.objectStoreNames.contains('sync_log')) {
				db.createObjectStore('sync_log', { autoIncrement: true })
			}
		},
		blocking(_currentVersion, _blockedVersion, event) {
			;(event.target as IDBDatabase | null)?.close()
		},
	})

	/** Runs `work` in one readwrite transaction on `revisions` and `sync_log` and resolves once it commits. */
	const inLogWriteTransaction = async <T>(
		work: (
			log: IDBPObjectStore<Schema, ['revisions', 'sync_log'], 'revisions', 'readwrite'>,
			syncLog: IDBPObjectStore<Schema, ['revisions', 'sync_log'], 'sync_log', 'readwrite'>,
		) => Promise<T>,
	): Promise<T> => {
		const tx = db.transaction(['revisions', 'sync_log'], 'readwrite')
		const [result] = await Promise.all([work(tx.objectStore('revisions'), tx.objectStore('sync_log')), tx.done])
		return result
	}

	const readSinceCursor = async (cursor: number): Promise<SyncSnapshot> => {
		const tx = db.transaction(['revisions', 'sync_log'], 'readonly')
		const syncLog = tx.objectStore('sync_log')
		const revStore = tx.objectStore('revisions')
		const range = cursor > 0 ? IDBKeyRange.lowerBound(cursor, true) : undefined
		const [ids, latestCursor] = await Promise.all([syncLog.getAll(range), lastSyncLogKey(syncLog)])
		const revs = (await Promise.all(ids.map((id) => revStore.get(id)))).filter((r): r is Revision => r !== undefined)
		await tx.done
		return { revisions: revs, cursor: latestCursor }
	}

	return {
		allRevisions: () => db.getAll('revisions'),

		revisionsSince: (since) => db.getAllFromIndex('revisions', 'recordedAt', IDBKeyRange.lowerBound(since, true)),

		currentSyncCursor: async () => {
			const tx = db.transaction('sync_log', 'readonly')
			const key = await lastSyncLogKey(tx.store)
			await tx.done
			return key
		},

		snapshotForSync: async (sinceCursor?: number | null): Promise<SyncSnapshot> => {
			if (sinceCursor !== undefined && sinceCursor !== null) {
				return readSinceCursor(sinceCursor)
			}
			const tx = db.transaction(['revisions', 'sync_log'], 'readonly')
			const [revisions, cursor] = await Promise.all([tx.objectStore('revisions').getAll(), lastSyncLogKey(tx.objectStore('sync_log'))])
			await tx.done
			return { revisions, cursor }
		},

		revisionsSinceCursor: readSinceCursor,

		commitImport: async (options: CommitImportOptions): Promise<CommitImportResult> => {
			const tx = db.transaction(['revisions', 'sync_log', 'settings'], 'readwrite')
			const log = tx.objectStore('revisions')
			const syncLog = tx.objectStore('sync_log')
			const settings = tx.objectStore('settings')
			if ((await log.count()) !== options.basis) {
				await tx.done
				return { ok: false }
			}
			if (options.configUpdate) {
				const stored = await settings.get('config')
				const current = stored && isConfig(stored) ? stored : SEED_CONFIG
				if (JSON.stringify(configToJsonObject(current)) !== options.configUpdate.expectedConfigJson) {
					await tx.done
					return { ok: false }
				}
			}
			let saved = 0
			for (const r of options.revisions) {
				if ((await log.getKey(r.revisionId)) !== undefined) continue
				await log.add(r)
				await syncLog.add(r.revisionId)
				saved++
			}
			let configUpdated = false
			if (options.configUpdate) {
				await settings.put(options.configUpdate.nextConfig, 'config')
				configUpdated = true
			}
			const cursor = await lastSyncLogKey(syncLog)
			await tx.done
			return { ok: true, saved, configUpdated, cursor }
		},

		addRevisionsIfUnchanged: (basis, revisions) =>
			inLogWriteTransaction(async (log, syncLog) => {
				if ((await log.count()) !== basis) return null
				let added = 0
				for (const r of revisions) {
					if ((await log.getKey(r.revisionId)) !== undefined) continue
					await log.add(r)
					await syncLog.add(r.revisionId)
					added++
				}
				return added
			}),

		reviseEntries: (entryIds, build) =>
			inLogWriteTransaction(async (log, syncLog) => {
				const histories = new Map(await Promise.all(entryIds.map(async (id) => [id, await log.index('entryId').getAll(id)] as const)))
				const built = build((id) => histories.get(id) ?? [])
				for (const r of built) {
					await log.add(r)
					await syncLog.add(r.revisionId)
				}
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
