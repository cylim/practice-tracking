// WeChat Mini Program Store implementation for @practice-tracking/core.
// Revisions live in an append-only NDJSON file (`practice-revisions.jsonl`) inside
// wx.env.USER_DATA_PATH (up to 200 MB), so every logged Entry appends ~180 bytes in O(1)
// instead of rewriting the full history. Config, device settings, and locale live in wx storage.
import {
	configToJsonObject,
	encodeRevisionLine,
	getMessages,
	isLocale,
	parseRevisionObject,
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
} from '../core/index'

export const REVISIONS_FILENAME = 'practice-revisions.jsonl'
export const REVISIONS_TMP_FILENAME = `${REVISIONS_FILENAME}.tmp`
export const LEGACY_REVISIONS_FILENAME = 'practice-revisions.json'
const KEY_REVISIONS_FALLBACK = 'pt:revisions'
const KEY_CONFIG = 'pt:config'
const KEY_DEVICE = 'pt:device'
const KEY_LOCALE = 'pt:locale'

export interface WxStorageAdapter {
	getStorageSync(key: string): unknown
	setStorageSync(key: string, value: unknown): void
	readFileText?(fileName: string): string | null
	writeFileText?(fileName: string, content: string): void
	appendFileText?(fileName: string, chunk: string): void
}

function isMissingFileError(err: unknown): boolean {
	const msg =
		err instanceof Error
			? err.message
			: typeof err === 'object' && err !== null && 'errMsg' in err
				? String((err as { errMsg: unknown }).errMsg)
				: String(err)
	return /no such file|ENOENT|not exist/i.test(msg)
}

export function createDefaultWxAdapter(): WxStorageAdapter {
	const userDataPath = typeof wx !== 'undefined' && wx.env?.USER_DATA_PATH ? wx.env.USER_DATA_PATH : ''
	const fs = typeof wx !== 'undefined' && typeof wx.getFileSystemManager === 'function' ? wx.getFileSystemManager() : null

	return {
		getStorageSync: (key) => wx.getStorageSync(key),
		setStorageSync: (key, value) => wx.setStorageSync(key, value),
		...(fs && userDataPath
			? {
					readFileText(fileName: string): string | null {
						const path = `${userDataPath}/${fileName}`
						try {
							return fs.readFileSync(path, 'utf8')
						} catch (err) {
							if (isMissingFileError(err)) return null
							throw err
						}
					},
					writeFileText(fileName: string, content: string): void {
						const path = `${userDataPath}/${fileName}`
						if (typeof fs.renameSync === 'function') {
							const tmpPath = fileName === REVISIONS_FILENAME ? `${userDataPath}/${REVISIONS_TMP_FILENAME}` : `${path}.tmp`
							fs.writeFileSync(tmpPath, content, 'utf8')
							fs.renameSync(tmpPath, path)
							return
						}
						fs.writeFileSync(path, content, 'utf8')
					},
					...(typeof fs.appendFileSync === 'function'
						? {
								appendFileText(fileName: string, chunk: string): void {
									const path = `${userDataPath}/${fileName}`
									try {
										fs.appendFileSync!(path, chunk, 'utf8')
										return
									} catch (err) {
										if (!isMissingFileError(err)) throw err
									}
									fs.writeFileSync(path, chunk, 'utf8')
								},
							}
						: {}),
				}
			: {}),
	}
}

const isConfig = (v: unknown): v is Config => typeof v === 'object' && v !== null && 'catalog' in v && 'routines' in v
const isDevice = (v: unknown): v is DeviceSettings => typeof v === 'object' && v !== null && 'deviceId' in v && 'deviceName' in v

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T
}

function parseJsonlRevisions(raw: string): Revision[] {
	const msg = getMessages('en').logImport
	const out: Revision[] = []
	let pos = 0
	const len = raw.length
	while (pos < len) {
		let nextNl = raw.indexOf('\n', pos)
		if (nextNl === -1) nextNl = len
		let end = nextNl
		if (end > pos && raw.charCodeAt(end - 1) === 13) end--
		const line = raw.slice(pos, end).trim()
		pos = nextNl + 1
		if (line === '') continue
		let parsed: unknown
		try {
			parsed = JSON.parse(line)
		} catch (err) {
			throw new Error(`Stored revision file is corrupted: ${err instanceof Error ? err.message : String(err)}`)
		}
		out.push(parseRevisionObject(parsed, msg))
	}
	return out
}

export function createWxStore(adapter: WxStorageAdapter = createDefaultWxAdapter()): Store {
	let writeQueue: Promise<unknown> = Promise.resolve()
	let cachedRevisions: Revision[] | null = null
	let idSetCache: Set<RevisionId> | null = null
	let byEntryCache: Map<EntryId, Revision[]> | null = null

	const serialized = <T>(work: () => T | Promise<T>): Promise<T> => {
		const next = writeQueue.then(work, work)
		writeQueue = next.then(
			() => undefined,
			() => undefined,
		)
		return next
	}

	const indexLoaded = (list: Revision[]): void => {
		const ids = new Set<RevisionId>()
		const byEntry = new Map<EntryId, Revision[]>()
		for (const r of list) {
			ids.add(r.revisionId)
			const h = byEntry.get(r.entryId)
			if (h) h.push(r)
			else byEntry.set(r.entryId, [r])
		}
		cachedRevisions = list
		idSetCache = ids
		byEntryCache = byEntry
	}

	const ensureLoaded = (): Revision[] => {
		if (cachedRevisions !== null) return cachedRevisions
		let loaded: Revision[]
		if (adapter.readFileText) {
			const rawJsonl = adapter.readFileText(REVISIONS_FILENAME)
			if (rawJsonl !== null) {
				loaded = rawJsonl.trim() === '' ? [] : parseJsonlRevisions(rawJsonl)
			} else {
				// One-time transparent migration from legacy practice-revisions.json if present.
				const rawLegacy = adapter.readFileText(LEGACY_REVISIONS_FILENAME)
				if (rawLegacy === null || rawLegacy.trim() === '') {
					loaded = []
				} else {
					let parsed: unknown
					try {
						parsed = JSON.parse(rawLegacy)
					} catch (err) {
						throw new Error(`Stored revision file is corrupted: ${err instanceof Error ? err.message : String(err)}`)
					}
					loaded = Array.isArray(parsed) ? (parsed as Revision[]) : []
					if (loaded.length > 0 && adapter.writeFileText) {
						adapter.writeFileText(REVISIONS_FILENAME, loaded.map(encodeRevisionLine).join('\n') + '\n')
					}
				}
			}
		} else {
			const stored = adapter.getStorageSync(KEY_REVISIONS_FALLBACK)
			loaded = Array.isArray(stored) ? clone(stored as Revision[]) : []
		}
		indexLoaded(loaded)
		return cachedRevisions!
	}

	const appendRevisions = (added: readonly Revision[]): void => {
		if (added.length === 0) return
		const list = ensureLoaded()
		const copied = added.map((r) => clone(r))
		if (adapter.appendFileText) {
			const chunk = copied.map(encodeRevisionLine).join('\n') + '\n'
			adapter.appendFileText(REVISIONS_FILENAME, chunk)
		} else if (adapter.writeFileText) {
			const all = [...list, ...copied]
			adapter.writeFileText(REVISIONS_FILENAME, all.map(encodeRevisionLine).join('\n') + '\n')
		} else {
			adapter.setStorageSync(KEY_REVISIONS_FALLBACK, [...list, ...copied])
		}
		for (const r of copied) {
			list.push(r)
			idSetCache!.add(r.revisionId)
			const h = byEntryCache!.get(r.entryId)
			if (h) h.push(r)
			else byEntryCache!.set(r.entryId, [r])
		}
	}

	return {
		allRevisions: () => serialized(() => [...ensureLoaded()]),

		revisionsSince: (since: UtcDateTime) => serialized(() => ensureLoaded().filter((r) => r.recordedAt > since)),

		currentSyncCursor: () => serialized(() => ensureLoaded().length),

		snapshotForSync: (sinceCursor?: number | null): Promise<SyncSnapshot> =>
			serialized(() => {
				const list = ensureLoaded()
				const revisions = sinceCursor !== undefined && sinceCursor !== null ? list.slice(Math.max(0, sinceCursor)) : [...list]
				return { revisions, cursor: list.length }
			}),

		revisionsSinceCursor: (cursor: number): Promise<SyncSnapshot> =>
			serialized(() => {
				const list = ensureLoaded()
				return { revisions: list.slice(Math.max(0, cursor)), cursor: list.length }
			}),

		commitImport: (options: CommitImportOptions): Promise<CommitImportResult> =>
			serialized(() => {
				const current = ensureLoaded()
				if (current.length !== options.basis) return { ok: false }
				let prevConfig: Config | null = null
				if (options.configUpdate) {
					const stored = adapter.getStorageSync(KEY_CONFIG)
					const existing = isConfig(stored) ? stored : SEED_CONFIG
					if (JSON.stringify(configToJsonObject(existing)) !== options.configUpdate.expectedConfigJson) {
						return { ok: false }
					}
					prevConfig = clone(existing)
				}
				const toAdd: Revision[] = []
				const seenInBatch = new Set<RevisionId>()
				for (const r of options.revisions) {
					if (idSetCache!.has(r.revisionId) || seenInBatch.has(r.revisionId)) continue
					seenInBatch.add(r.revisionId)
					toAdd.push(r)
				}
				if (options.configUpdate) {
					adapter.setStorageSync(KEY_CONFIG, clone(options.configUpdate.nextConfig))
				}
				try {
					appendRevisions(toAdd)
				} catch (err) {
					if (prevConfig !== null) {
						try {
							adapter.setStorageSync(KEY_CONFIG, prevConfig)
						} catch {
							// Best-effort rollback of Config if revision append fails.
						}
					}
					throw err
				}
				return { ok: true, saved: toAdd.length, configUpdated: Boolean(options.configUpdate), cursor: current.length }
			}),

		addRevisionsIfUnchanged: (basis, incoming) =>
			serialized(() => {
				const current = ensureLoaded()
				if (current.length !== basis) return null
				const toAdd: Revision[] = []
				const seenInBatch = new Set<RevisionId>()
				for (const r of incoming) {
					if (idSetCache!.has(r.revisionId) || seenInBatch.has(r.revisionId)) continue
					seenInBatch.add(r.revisionId)
					toAdd.push(r)
				}
				appendRevisions(toAdd)
				return toAdd.length
			}),

		reviseEntries: (entryIds, build) =>
			serialized(() => {
				ensureLoaded()
				const allowed = new Set(entryIds)
				const built = build((id) => (allowed.has(id) ? [...(byEntryCache!.get(id) ?? [])] : []))
				if (built.length > 0) appendRevisions(built)
				return built
			}),

		getConfig: () =>
			serialized(() => {
				const stored = adapter.getStorageSync(KEY_CONFIG)
				return isConfig(stored) ? clone(stored) : clone(SEED_CONFIG)
			}),

		setConfig: (config) =>
			serialized(() => {
				adapter.setStorageSync(KEY_CONFIG, clone(config))
			}),

		getDevice: () =>
			serialized(() => {
				const stored = adapter.getStorageSync(KEY_DEVICE)
				return isDevice(stored) ? clone(stored) : null
			}),

		setDevice: (settings) =>
			serialized(() => {
				adapter.setStorageSync(KEY_DEVICE, clone(settings))
			}),

		getLocale: () =>
			serialized(() => {
				const stored = adapter.getStorageSync(KEY_LOCALE)
				return isLocale(stored) ? stored : null
			}),

		setLocale: (locale: Locale) =>
			serialized(() => {
				adapter.setStorageSync(KEY_LOCALE, locale)
			}),

		close: () => {
			// Nothing to close in WeChat local storage / FS.
		},
	}
}
