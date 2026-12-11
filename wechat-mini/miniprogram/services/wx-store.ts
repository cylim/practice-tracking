// WeChat Mini Program Store implementation for @practice-tracking/core.
// Revisions live in wx.env.USER_DATA_PATH (up to 200 MB) so a long practice history never
// hits the 1 MB wx.setStorageSync key limit. Config, device settings, and locale live in
// wx storage. Writes serialize through an in-memory promise queue to keep Store semantics atomic.
import { isLocale, SEED_CONFIG, type Config, type DeviceSettings, type EntryId, type Locale, type Revision, type Store } from '../core/index'

export const REVISIONS_FILENAME = 'practice-revisions.json'
export const REVISIONS_TMP_FILENAME = `${REVISIONS_FILENAME}.tmp`
const KEY_REVISIONS_FALLBACK = 'pt:revisions'
const KEY_CONFIG = 'pt:config'
const KEY_DEVICE = 'pt:device'
const KEY_LOCALE = 'pt:locale'

export interface WxStorageAdapter {
	getStorageSync(key: string): unknown
	setStorageSync(key: string, value: unknown): void
	readFileText?(fileName: string): string | null
	writeFileText?(fileName: string, content: string): void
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
				}
			: {}),
	}
}

const isConfig = (v: unknown): v is Config => typeof v === 'object' && v !== null && 'catalog' in v && 'routines' in v
const isDevice = (v: unknown): v is DeviceSettings => typeof v === 'object' && v !== null && 'deviceId' in v && 'deviceName' in v

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T
}

export function createWxStore(adapter: WxStorageAdapter = createDefaultWxAdapter()): Store {
	let writeQueue: Promise<unknown> = Promise.resolve()
	let cachedRevisions: Revision[] | null = null

	const serialized = <T>(work: () => T | Promise<T>): Promise<T> => {
		const next = writeQueue.then(work, work)
		writeQueue = next.then(
			() => undefined,
			() => undefined,
		)
		return next
	}

	const readRevisions = (): Revision[] => {
		if (cachedRevisions !== null) return clone(cachedRevisions)
		let loaded: Revision[]
		if (adapter.readFileText) {
			const raw = adapter.readFileText(REVISIONS_FILENAME)
			if (raw === null || raw.trim() === '') {
				loaded = []
			} else {
				let parsed: unknown
				try {
					parsed = JSON.parse(raw)
				} catch (err) {
					throw new Error(`Stored revision file is corrupted: ${err instanceof Error ? err.message : String(err)}`)
				}
				loaded = Array.isArray(parsed) ? (parsed as Revision[]) : []
			}
		} else {
			const stored = adapter.getStorageSync(KEY_REVISIONS_FALLBACK)
			loaded = Array.isArray(stored) ? clone(stored as Revision[]) : []
		}
		cachedRevisions = clone(loaded)
		return loaded
	}

	const writeRevisions = (revisions: readonly Revision[]): void => {
		const snapshot = clone([...revisions])
		if (adapter.writeFileText) {
			adapter.writeFileText(REVISIONS_FILENAME, JSON.stringify(snapshot))
		} else {
			adapter.setStorageSync(KEY_REVISIONS_FALLBACK, snapshot)
		}
		cachedRevisions = snapshot
	}

	return {
		allRevisions: () => serialized(() => readRevisions()),

		addRevisionsIfUnchanged: (basis, incoming) =>
			serialized(() => {
				const current = readRevisions()
				if (current.length !== basis) return null
				const existingIds = new Set(current.map((r) => r.revisionId))
				let added = 0
				for (const r of incoming) {
					if (existingIds.has(r.revisionId)) continue
					existingIds.add(r.revisionId)
					current.push(clone(r))
					added++
				}
				if (added > 0) writeRevisions(current)
				return added
			}),

		reviseEntries: (entryIds, build) =>
			serialized(() => {
				const current = readRevisions()
				const allowed = new Set(entryIds)
				const byEntry = new Map<EntryId, Revision[]>()
				for (const id of allowed) byEntry.set(id, [])
				for (const r of current) {
					const list = byEntry.get(r.entryId)
					if (list) list.push(clone(r))
				}
				const built = build((id) => byEntry.get(id) ?? [])
				if (built.length > 0) {
					for (const r of built) current.push(clone(r))
					writeRevisions(current)
				}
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
