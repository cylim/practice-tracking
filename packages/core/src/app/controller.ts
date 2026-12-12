// Platform-agnostic application state controller shared by Web and WeChat Mini Program.
// Holds an incremental LogIndex, Config, DeviceSettings, and Locale; performs every
// transactional write, Sync (.jsonl) and Spreadsheet CSV export, and unified file import.
import { today, winningRevisions } from '../domain/entries'
import { newDeviceId } from '../domain/ids'
import { buildLogIndex, type LogIndex } from '../domain/log-index'
import type { Config, DeviceSettings, Entry, EntryDraft, EntryId, Revision, RevisionId, UtcDateTime } from '../domain/types'
import type { Locale } from '../i18n/types'
import { decodeFileBytes, encodeLogCsv, parseLogCsv, type ExportCsvOptions, type ParsedLog, type RowError } from '../log/csv'
import { planImport, type Conflict, type DuplicatePair, type ImportPlan } from '../log/merge'
import * as revise from '../log/revise'
import type { DuplicateAnswer, WriteContext } from '../log/revise'
import { detectImportFormat, encodeSyncJsonl, parseSyncJsonl, type SyncMeta } from '../log/sync-file'
import { configsEqual, configToJsonObject, diffConfig, encodeConfigJson, parseConfigJson } from '../store/config-file'
import type { Store } from '../store/store'
import { configFileName, logFileName, syncFileName } from './format'

export interface CsvImportPreview {
	readonly kind: 'csv'
	readonly fileName: string
	/** 1-based lines of the file that were not UTF-8 and were read as Windows-1252. */
	readonly windows1252Lines: readonly number[]
	readonly parsed: ParsedLog
	readonly plan: ImportPlan
	readonly errors: readonly RowError[]
	/** How many Revisions the Log held when `plan` was made. */
	readonly basis: number
}

export interface SyncImportPreview {
	readonly kind: 'sync'
	readonly fileName: string
	readonly meta: SyncMeta | null
	readonly parsed: ParsedLog
	readonly plan: ImportPlan
	readonly config: Config | null
	readonly configLines: readonly string[]
	/** True when `config` differs structurally from the local Config (including ordering). */
	readonly hasConfigDiff: boolean
	/** Serialized canonical JSON of the local Config when this preview was planned. */
	readonly configBasis: string
	readonly configErrors: readonly string[]
	readonly errors: readonly RowError[]
	readonly basis: number
}

export type ConfigImportPreview =
	| { readonly ok: true; readonly fileName: string; readonly config: Config; readonly lines: readonly string[] }
	| { readonly ok: false; readonly fileName: string; readonly errors: readonly string[] }

export type LogImportPreview = SyncImportPreview | CsvImportPreview

export type UnifiedImportPreview =
	| SyncImportPreview
	| CsvImportPreview
	| { readonly kind: 'config'; readonly preview: ConfigImportPreview }

/** What confirming a Sync or CSV import did. */
export type LogImportResult =
	| { readonly saved: number; readonly configUpdated: boolean }
	| { readonly replanned: LogImportPreview }

export interface ExportFilePayload {
	readonly fileName: string
	readonly content: string
	readonly mimeType: string
}

export interface SyncExportResult extends ExportFilePayload {
	readonly mode: 'full' | 'delta'
	readonly revisionCount: number
}

export interface LoadedSnapshot {
	readonly store: Store
	readonly index: LogIndex
	/** Monotonic counter bumped whenever `index` is mutated, so UI frameworks re-render without copying 100k maps. */
	readonly revisionVersion: number
	/** Monotonic local ingestion cursor matching the store's append sequence. */
	readonly syncCursor: number
	readonly config: Config
	readonly device: DeviceSettings | null
	readonly locale: Locale
}

export interface ControllerIO {
	/** Delivers an exported file (browser download on Web, share/save on WeChat). */
	saveFile(file: ExportFilePayload): void | Promise<void>
}

export interface PracticeController {
	readonly index: LogIndex
	readonly revisions: readonly Revision[]
	readonly config: Config
	/** Null until the Practitioner names this device. */
	readonly device: DeviceSettings | null
	readonly locale: Locale
	readonly currentEntries: readonly Entry[]
	/** The winning Revision of every Entry, deleted ones included. */
	readonly winners: ReadonlyMap<EntryId, Revision>
	readonly conflicts: readonly Conflict[]
	/** Conflicts with a losing branch whose content the Entry does not show. */
	readonly openConflicts: readonly Conflict[]
	readonly duplicates: readonly DuplicatePair[]
	/** Number of Revisions recorded after `device.lastExportedAt` (0 when never exported). */
	readonly pendingDeltaCount: number
	history(entryId: EntryId): Revision[]
	logEntry(draft: EntryDraft): Promise<Revision>
	/** Saves multiple new Entries atomically in one transaction. */
	logEntries(drafts: readonly EntryDraft[]): Promise<readonly Revision[]>
	editEntry(entryId: EntryId, draft: EntryDraft): Promise<Revision>
	deleteEntry(entryId: EntryId): Promise<Revision>
	/** Deletes multiple live Entries atomically in one transaction, skipping any already deleted. */
	deleteEntries(entryIds: readonly EntryId[]): Promise<readonly Revision[]>
	/** Makes that Revision's content current and settles the Entry's Conflicts. */
	restoreRevision(entryId: EntryId, revisionId: RevisionId): Promise<readonly Revision[]>
	answerDuplicate(pair: DuplicatePair, answer: DuplicateAnswer): Promise<Revision>
	saveConfig(config: Config): Promise<void>
	setDeviceName(name: string): Promise<void>
	setLocale(locale: Locale): Promise<void>
	/** Exports a one-file Sync `.jsonl` (full or delta since `lastExportedAt`) and updates `lastExportedAt`. */
	exportSync(options?: { readonly mode?: 'full' | 'delta' }): Promise<SyncExportResult>
	/** Exports the clean 8-column Live CSV for spreadsheets (does not advance `lastExportedAt`). */
	exportLog(options?: ExportCsvOptions): Promise<ExportFilePayload>
	/** Exports standalone Config JSON. */
	exportConfig(): Promise<ExportFilePayload>
	/** Auto-detects Sync `.jsonl`, Spreadsheet `.csv`, or Config `.json` and builds a preview. */
	planImportBytes(fileName: string, bytes: Uint8Array): Promise<UnifiedImportPreview>
	/** Applies a Sync or CSV preview atomically, optionally applying the bundled Config as well. */
	applyLogImport(preview: LogImportPreview, options?: { readonly applyConfig?: boolean }): Promise<LogImportResult>
	planConfigImportText(fileName: string, text: string): ConfigImportPreview
	applyConfigImport(config: Config): Promise<void>
}

export async function loadSnapshot(store: Store, defaultLocale: Locale): Promise<LoadedSnapshot> {
	const [revisions, config, device, storedLocale, cursor] = await Promise.all([
		store.allRevisions(),
		store.getConfig(),
		store.getDevice(),
		store.getLocale(),
		store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(undefined),
	])
	const index = buildLogIndex(revisions, config.catalog)
	return {
		store,
		index,
		revisionVersion: index.version,
		syncCursor: cursor ?? revisions.length,
		config,
		device,
		locale: storedLocale ?? defaultLocale,
	}
}

export function createPracticeController(
	data: LoadedSnapshot,
	set: (changes: Partial<LoadedSnapshot>) => void,
	io: ControllerIO,
	getSnapshot?: () => LoadedSnapshot,
): PracticeController {
	const { store, index, config, device, locale } = data
	const latestSnapshot = (): LoadedSnapshot => (getSnapshot ? getSnapshot() : data)
	const ctxFor = (d: DeviceSettings | null): WriteContext => {
		if (!d) throw new Error('Name this device before logging.')
		const lastTs = d.lastSyncAt ?? d.lastExportedAt
		const minMs = lastTs ? Date.parse(lastTs) + 1 : 0
		return { now: new Date(Math.max(Date.now(), minMs)), device: d.deviceName, deviceId: d.deviceId }
	}

	const reloadIndex = async (catalog = latestSnapshot().config.catalog): Promise<LogIndex> => {
		const [revisions, cursor] = await Promise.all([
			store.allRevisions(),
			store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(undefined),
		])
		const fresh = buildLogIndex(revisions, catalog)
		set({ index: fresh, revisionVersion: fresh.version, syncCursor: cursor ?? revisions.length })
		return fresh
	}

	const reviseEntries = async <T extends readonly Revision[]>(
		entryIds: readonly EntryId[],
		build: (historyOf: (entryId: EntryId) => Revision[], writeCtx: WriteContext) => T,
	): Promise<T> => {
		const latestDevice = (await store.getDevice()) ?? device
		if (!latestDevice) throw new Error('Name this device before logging.')
		const cursorBefore = latestSnapshot().syncCursor
		let result: T
		try {
			// Compute `now` inside the write transaction callback so committed Revisions never receive a pre-transaction timestamp.
			result = await store.reviseEntries(entryIds, (historyOf) => build(historyOf, ctxFor(latestDevice)))
		} catch (err) {
			try {
				await reloadIndex()
			} catch {
				// Keep the original write error if reading back also fails.
			}
			throw err
		}
		// Reconcile any Revisions committed by other browser tabs since `cursorBefore`, and apply onto the live published index.
		const delta = store.revisionsSinceCursor ? await store.revisionsSinceCursor(cursorBefore) : null
		const live = latestSnapshot()
		if (delta && delta.revisions.length > 0) {
			live.index.applyRevisions(delta.revisions)
		}
		live.index.applyRevisions(result)
		const nextCursor = delta ? Math.max(live.syncCursor, delta.cursor) : live.index.revisionCount
		set({
			index: live.index,
			revisionVersion: live.index.version,
			syncCursor: nextCursor,
			...(latestDevice !== device ? { device: latestDevice } : {}),
		})
		return result
	}

	const reviseEntry = async (
		entryIds: readonly EntryId[],
		build: (historyOf: (entryId: EntryId) => Revision[], writeCtx: WriteContext) => Revision,
	): Promise<Revision> => (await reviseEntries(entryIds, (historyOf, writeCtx) => [build(historyOf, writeCtx)] as const))[0]

	const saveConfig = async (next: Config) => {
		await store.setConfig(next)
		if (next.catalog !== index.catalog) index.setCatalog(next.catalog)
		set({ config: next, revisionVersion: index.version })
	}

	const setDevice = async (next: DeviceSettings) => {
		await store.setDevice(next)
		set({ device: next })
	}

	const setLocale = async (next: Locale) => {
		await store.setLocale(next)
		set({ locale: next })
	}

	const planConfigImportText = (fileName: string, text: string, baseConfig: Config = config): ConfigImportPreview => {
		const result = parseConfigJson(text, baseConfig, locale)
		return result.ok
			? { ok: true, fileName, config: result.config, lines: diffConfig(baseConfig, result.config, locale) }
			: { ok: false, fileName, errors: result.errors }
	}

	return {
		index,
		get revisions() {
			return index.revisions
		},
		config,
		device,
		locale,
		get currentEntries() {
			return index.currentEntries
		},
		get winners() {
			return index.winners
		},
		get conflicts() {
			return index.conflicts
		},
		get openConflicts() {
			return index.openConflicts
		},
		get duplicates() {
			return index.duplicates
		},
		get pendingDeltaCount() {
			if (!device?.lastSyncAt) return 0
			if (device.lastSyncCursor !== undefined && device.lastSyncCursor !== null) {
				return Math.max(0, data.syncCursor - device.lastSyncCursor)
			}
			return index.countRevisionsSince(device.lastSyncAt)
		},
		history: (entryId) => index.history(entryId),
		logEntry: (draft) => reviseEntry([], (_historyOf, writeCtx) => revise.createEntry(draft, writeCtx)),
		logEntries: async (drafts) => {
			if (drafts.length === 0) return []
			return reviseEntries([], (_historyOf, base) =>
				drafts.map((draft, i) => revise.createEntry(draft, { ...base, now: new Date(base.now.getTime() + i) })),
			)
		},
		editEntry: (entryId, draft) => reviseEntry([entryId], (historyOf, writeCtx) => revise.editEntry(historyOf(entryId), draft, writeCtx)),
		deleteEntry: (entryId) => reviseEntry([entryId], (historyOf, writeCtx) => revise.deleteEntry(historyOf(entryId), writeCtx)),
		deleteEntries: async (entryIds) => {
			const uniqueIds = [...new Set(entryIds)]
			if (uniqueIds.length === 0) return []
			return reviseEntries(uniqueIds, (historyOf, base) => {
				const out: Revision[] = []
				for (const id of uniqueIds) {
					const hist = historyOf(id)
					const winner = [...winningRevisions(hist).values()][0]
					if (!winner || winner.deleted) continue
					out.push(revise.deleteEntry(hist, { ...base, now: new Date(base.now.getTime() + out.length) }))
				}
				return out
			})
		},
		restoreRevision: (entryId, revisionId) =>
			reviseEntries([entryId], (historyOf, writeCtx) => revise.restoreRevision(historyOf(entryId), revisionId, writeCtx)),
		answerDuplicate: (pair, answer) =>
			reviseEntry([pair.a.entryId, pair.b.entryId], (historyOf, writeCtx) =>
				revise.answerDuplicate(historyOf(pair.a.entryId), historyOf(pair.b.entryId), answer, writeCtx),
			),
		saveConfig,
		setDeviceName: async (name) => {
			const trimmed = name.trim()
			if (trimmed === '') throw new Error('Device name cannot be blank.')
			const latest = (await store.getDevice()) ?? device
			await setDevice({
				deviceName: trimmed,
				deviceId: latest?.deviceId ?? newDeviceId(),
				lastExportedAt: latest?.lastExportedAt ?? null,
				...(latest?.lastSyncAt !== undefined ? { lastSyncAt: latest.lastSyncAt } : {}),
				...(latest?.lastSyncCursor !== undefined ? { lastSyncCursor: latest.lastSyncCursor } : {}),
			})
		},
		setLocale,
		exportSync: async (options = {}) => {
			const now = new Date()
			const exportedAt = now.toISOString() as UtcDateTime
			const [latestConfig, latestDevice] = await Promise.all([store.getConfig(), store.getDevice()])
			const activeDevice = latestDevice ?? device
			// Only use delta mode after a v2 Sync export has established `lastSyncAt` (never from legacy v1 CSV `lastExportedAt`).
			const hasV2Cursor = Boolean(activeDevice?.lastSyncAt)
			const useDelta = options.mode === 'delta' && hasV2Cursor
			const sinceAt = useDelta ? activeDevice!.lastSyncAt! : undefined
			const sinceCursor = useDelta ? activeDevice!.lastSyncCursor : undefined

			let revisionsToExport: Revision[]
			let exportedCursor: number
			if (store.snapshotForSync) {
				const snap = await store.snapshotForSync(useDelta ? sinceCursor : undefined)
				revisionsToExport = snap.revisions
				exportedCursor = snap.cursor
			} else if (sinceAt) {
				const all = await store.allRevisions()
				revisionsToExport = all.filter((r) => r.recordedAt > sinceAt)
				exportedCursor = all.length
			} else {
				revisionsToExport = await store.allRevisions()
				exportedCursor = revisionsToExport.length
			}

			const mode: 'full' | 'delta' = useDelta ? 'delta' : 'full'
			const content = encodeSyncJsonl(revisionsToExport, latestConfig, {
				mode,
				exportedAt,
				...(activeDevice ? { device: activeDevice.deviceName, deviceId: activeDevice.deviceId } : {}),
				...(sinceAt ? { since: sinceAt } : {}),
			})
			const payload: SyncExportResult = {
				fileName: syncFileName(activeDevice?.deviceName ?? '', today(now), mode === 'delta'),
				content,
				mimeType: 'application/x-ndjson;charset=utf-8',
				mode,
				revisionCount: revisionsToExport.length,
			}
			await io.saveFile(payload)
			if (activeDevice) {
				const updated: DeviceSettings = {
					...activeDevice,
					lastExportedAt: exportedAt,
					lastSyncAt: exportedAt,
					lastSyncCursor: exportedCursor,
				}
				await store.setDevice(updated)
				set({ device: updated, syncCursor: Math.max(latestSnapshot().syncCursor, exportedCursor) })
			}
			return payload
		},
		exportLog: async (options = {}) => {
			const now = new Date()
			const [latestRevisions, latestConfig, latestDevice] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice()])
			const live = latestSnapshot()
			if (latestRevisions.length !== live.index.revisionCount) {
				live.index.applyRevisions(latestRevisions)
				set({ revisionVersion: live.index.version })
			}
			const activeDevice = latestDevice ?? device
			const entries = live.index.entriesInDateRange(options.from, options.to)
			const csv = encodeLogCsv(entries, latestConfig.catalog, locale)
			const payload: ExportFilePayload = {
				fileName: logFileName(activeDevice?.deviceName ?? '', today(now)),
				content: csv,
				mimeType: 'text/csv;charset=utf-8',
			}
			await io.saveFile(payload)
			return payload
		},
		exportConfig: async () => {
			const latestConfig = await store.getConfig()
			const payload: ExportFilePayload = {
				fileName: configFileName(today()),
				content: encodeConfigJson(latestConfig),
				mimeType: 'application/json',
			}
			await io.saveFile(payload)
			return payload
		},
		planImportBytes: async (fileName, bytes) => {
			const { text, windows1252Lines } = decodeFileBytes(bytes)
			const format = detectImportFormat(fileName, text)
			if (format === 'config-json') {
				const latestConfig = await store.getConfig()
				return { kind: 'config', preview: planConfigImportText(fileName, text, latestConfig) }
			}
			const [local, latestConfig, latestDevice, cursor] = await Promise.all([
				store.allRevisions(),
				store.getConfig(),
				store.getDevice(),
				store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(undefined),
			])
			const live = latestSnapshot()
			if (local.length !== live.index.revisionCount) {
				live.index.applyRevisions(local)
				set({ revisionVersion: live.index.version, syncCursor: cursor ?? local.length })
			}
			const writeCtx = ctxFor(latestDevice ?? device)
			if (format === 'sync-jsonl') {
				const parsed = parseSyncJsonl(text, latestConfig, locale)
				const effectiveCatalog = parsed.config?.catalog ?? latestConfig.catalog
				const plan = planImport(local, parsed, effectiveCatalog, writeCtx, locale)
				const hasConfigDiff = parsed.config !== null && !configsEqual(latestConfig, parsed.config)
				const configLines = parsed.config ? diffConfig(latestConfig, parsed.config, locale) : []
				return {
					kind: 'sync',
					fileName,
					meta: parsed.meta,
					parsed,
					plan,
					config: parsed.config,
					configLines,
					hasConfigDiff,
					configBasis: JSON.stringify(configToJsonObject(latestConfig)),
					configErrors: parsed.configErrors,
					errors: parsed.errors,
					basis: local.length,
				}
			}
			const parsed = parseLogCsv(text, latestConfig.catalog, locale)
			return {
				kind: 'csv',
				fileName,
				windows1252Lines,
				parsed,
				plan: planImport(local, parsed, latestConfig.catalog, writeCtx, locale),
				errors: parsed.errors,
				basis: local.length,
			}
		},
		applyLogImport: async (preview, options = {}) => {
			const toAdd = [...preview.plan.incoming, ...preview.plan.spreadsheetEdits]
			const wantsConfig = Boolean(preview.kind === 'sync' && options.applyConfig && preview.config && preview.hasConfigDiff)

			const replan = async (): Promise<{ readonly replanned: LogImportPreview }> => {
				const [local, latestConfig, latestDevice, cursor] = await Promise.all([
					store.allRevisions(),
					store.getConfig(),
					store.getDevice(),
					store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(undefined),
				])
				const freshIndex = buildLogIndex(local, latestConfig.catalog)
				set({
					index: freshIndex,
					revisionVersion: freshIndex.version,
					syncCursor: cursor ?? local.length,
					config: latestConfig,
					...(latestDevice ? { device: latestDevice } : {}),
				})
				const writeCtx = ctxFor(latestDevice ?? device)
				if (preview.kind === 'sync') {
					const effectiveCatalog = preview.config?.catalog ?? latestConfig.catalog
					const hasConfigDiff = preview.config !== null && !configsEqual(latestConfig, preview.config)
					const configLines = preview.config ? diffConfig(latestConfig, preview.config, locale) : []
					return {
						replanned: {
							...preview,
							configLines,
							hasConfigDiff,
							configBasis: JSON.stringify(configToJsonObject(latestConfig)),
							plan: planImport(local, preview.parsed, effectiveCatalog, writeCtx, locale),
							basis: local.length,
						},
					}
				}
				return {
					replanned: {
						...preview,
						plan: planImport(local, preview.parsed, latestConfig.catalog, writeCtx, locale),
						basis: local.length,
					},
				}
			}

			let saved = 0
			let configUpdated = false
			let nextCursor: number | undefined

			if (toAdd.length > 0 || wantsConfig) {
				if (store.commitImport) {
					const commitRes = await store.commitImport({
						basis: preview.basis,
						revisions: toAdd,
						...(wantsConfig && preview.kind === 'sync' && preview.config
							? { configUpdate: { expectedConfigJson: preview.configBasis, nextConfig: preview.config } }
							: {}),
					})
					if (!commitRes.ok) return replan()
					saved = commitRes.saved
					configUpdated = commitRes.configUpdated
					nextCursor = commitRes.cursor
				} else {
					// Fallback for mock Stores without commitImport.
					if (wantsConfig && preview.kind === 'sync') {
						const latestConfig = await store.getConfig()
						if (JSON.stringify(configToJsonObject(latestConfig)) !== preview.configBasis) return replan()
					}
					if (toAdd.length > 0) {
						const res = await store.addRevisionsIfUnchanged(preview.basis, toAdd)
						if (res === null) return replan()
						saved = res
					}
					if (wantsConfig && preview.kind === 'sync' && preview.config) {
						await store.setConfig(preview.config)
						configUpdated = true
					}
				}
			}

			const live = latestSnapshot()
			if (toAdd.length > 0) live.index.applyRevisions(toAdd)
			if (configUpdated && preview.kind === 'sync' && preview.config) {
				if (preview.config.catalog !== live.index.catalog) live.index.setCatalog(preview.config.catalog)
			}

			set({
				index: live.index,
				revisionVersion: live.index.version,
				syncCursor: nextCursor ?? live.index.revisionCount,
				...(configUpdated && preview.kind === 'sync' && preview.config ? { config: preview.config } : {}),
			})
			return { saved, configUpdated }
		},
		planConfigImportText: (fileName, text) => planConfigImportText(fileName, text, config),
		applyConfigImport: saveConfig,
	}
}
