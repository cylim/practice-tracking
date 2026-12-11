// Platform-agnostic application state controller shared by Web and WeChat Mini Program.
// Holds the Log, Config, DeviceSettings, and Locale; derives Entries, Conflicts, and
// likely duplicates; and performs every transactional write, export preparation, and import plan.
import { entriesFromWinners, today, winningRevisions } from '../domain/entries'
import { newDeviceId } from '../domain/ids'
import type { Config, DeviceSettings, Entry, EntryDraft, EntryId, Revision, RevisionId, UtcDateTime } from '../domain/types'
import type { Locale } from '../i18n/types'
import { decodeFileBytes, encodeLogCsv, parseLogCsv, type ParsedLog, type RowError } from '../log/csv'
import { findConflicts, findDuplicates, planImport, type Conflict, type DuplicatePair, type ImportPlan } from '../log/merge'
import * as revise from '../log/revise'
import type { DuplicateAnswer, WriteContext } from '../log/revise'
import { diffConfig, encodeConfigJson, parseConfigJson } from '../store/config-file'
import type { Store } from '../store/store'
import { configFileName, logFileName } from './format'

export interface LogImportPreview {
	readonly fileName: string
	/** 1-based lines of the file that were not UTF-8 and were read as Windows-1252. */
	readonly windows1252Lines: readonly number[]
	readonly parsed: ParsedLog
	readonly plan: ImportPlan
	readonly errors: readonly RowError[]
	/** How many Revisions the Log held when `plan` was made. The Log only grows, so a different count means it changed. */
	readonly basis: number
}

/** What confirming a Log import did: saved the previewed plan, or found the Log changed and planned again for a new preview. */
export type LogImportResult = { readonly saved: number } | { readonly replanned: LogImportPreview }

export type ConfigImportPreview =
	| { readonly ok: true; readonly fileName: string; readonly config: Config; readonly lines: readonly string[] }
	| { readonly ok: false; readonly fileName: string; readonly errors: readonly string[] }

export interface ExportFilePayload {
	readonly fileName: string
	readonly content: string
	readonly mimeType: string
}

export interface LoadedSnapshot {
	readonly store: Store
	readonly revisions: readonly Revision[]
	readonly config: Config
	readonly device: DeviceSettings | null
	readonly locale: Locale
}

export interface ControllerIO {
	/** Delivers an exported file (browser download on Web, share/save on WeChat). */
	saveFile(file: ExportFilePayload): void | Promise<void>
}

export interface PracticeController {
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
	/** Exports the Log CSV, passes it to `io.saveFile`, and updates `lastExportedAt`. */
	exportLog(): Promise<ExportFilePayload>
	/** Exports the Config JSON and passes it to `io.saveFile`. */
	exportConfig(): Promise<ExportFilePayload>
	planLogImportBytes(fileName: string, bytes: Uint8Array): Promise<LogImportPreview>
	/**
	 * Saves the preview's incoming Revisions and spreadsheet edits when the Log has not changed
	 * since the preview. Otherwise saves nothing and returns a new preview to confirm.
	 */
	applyLogImport(preview: LogImportPreview): Promise<LogImportResult>
	planConfigImportText(fileName: string, text: string): ConfigImportPreview
	applyConfigImport(config: Config): Promise<void>
}

export async function loadSnapshot(store: Store, defaultLocale: Locale): Promise<LoadedSnapshot> {
	const [revisions, config, device, storedLocale] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice(), store.getLocale()])
	return { store, revisions, config, device, locale: storedLocale ?? defaultLocale }
}

export function createPracticeController(
	data: LoadedSnapshot,
	set: (changes: Partial<LoadedSnapshot>) => void,
	io: ControllerIO,
): PracticeController {
	const { store, revisions, config, device, locale } = data
	// The App shows only the naming form until the device has a name, so no write runs before then.
	const ctxFor = (d: DeviceSettings | null): WriteContext => {
		if (!d) throw new Error('Name this device before logging.')
		return { now: new Date(), device: d.deviceName, deviceId: d.deviceId }
	}
	const history = (entryId: EntryId) => revisions.filter((r) => r.entryId === entryId)
	const winners = winningRevisions(revisions)
	const liveEntries = entriesFromWinners(winners)
	const conflicts = findConflicts(revisions)

	const reviseEntries = async <T extends readonly Revision[]>(
		entryIds: readonly EntryId[],
		build: (historyOf: (entryId: EntryId) => Revision[], writeCtx: WriteContext) => T,
	): Promise<T> => {
		const latestDevice = (await store.getDevice()) ?? device
		const writeCtx = ctxFor(latestDevice)
		let result: T
		try {
			result = await store.reviseEntries(entryIds, (historyOf) => build(historyOf, writeCtx))
		} catch (err) {
			try {
				set({ revisions: await store.allRevisions() })
			} catch {
				// Keep the original write error if reading back also fails.
			}
			throw err
		}
		set({ revisions: await store.allRevisions(), ...(latestDevice && latestDevice !== device ? { device: latestDevice } : {}) })
		return result
	}
	const reviseEntry = async (
		entryIds: readonly EntryId[],
		build: (historyOf: (entryId: EntryId) => Revision[], writeCtx: WriteContext) => Revision,
	): Promise<Revision> => (await reviseEntries(entryIds, (historyOf, writeCtx) => [build(historyOf, writeCtx)] as const))[0]
	const saveConfig = async (next: Config) => {
		await store.setConfig(next)
		set({ config: next })
	}
	const setDevice = async (next: DeviceSettings) => {
		await store.setDevice(next)
		set({ device: next })
	}
	const setLocale = async (next: Locale) => {
		await store.setLocale(next)
		set({ locale: next })
	}

	return {
		revisions,
		config,
		device,
		locale,
		currentEntries: liveEntries,
		winners,
		conflicts,
		openConflicts: conflicts.filter((c) => c.losing.length > 0),
		duplicates: findDuplicates(revisions, liveEntries),
		history,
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
		restoreRevision: (entryId, revisionId) => reviseEntries([entryId], (historyOf, writeCtx) => revise.restoreRevision(historyOf(entryId), revisionId, writeCtx)),
		answerDuplicate: (pair, answer) =>
			reviseEntry([pair.a.entryId, pair.b.entryId], (historyOf, writeCtx) => revise.answerDuplicate(historyOf(pair.a.entryId), historyOf(pair.b.entryId), answer, writeCtx)),
		saveConfig,
		setDeviceName: async (name) => {
			const trimmed = name.trim()
			if (trimmed === '') throw new Error('Device name cannot be blank.')
			const latest = (await store.getDevice()) ?? device
			await setDevice({ deviceName: trimmed, deviceId: latest?.deviceId ?? newDeviceId(), lastExportedAt: latest?.lastExportedAt ?? null })
		},
		setLocale,
		exportLog: async () => {
			const now = new Date()
			const [latestRevisions, latestConfig, latestDevice] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice()])
			const activeDevice = latestDevice ?? device
			const csv = await encodeLogCsv(latestRevisions, latestConfig.catalog, locale)
			const payload: ExportFilePayload = { fileName: logFileName(activeDevice?.deviceName ?? '', today(now)), content: csv, mimeType: 'text/csv;charset=utf-8' }
			await io.saveFile(payload)
			if (activeDevice) {
				const updated: DeviceSettings = { ...activeDevice, lastExportedAt: now.toISOString() as UtcDateTime }
				await store.setDevice(updated)
				set({ device: updated })
			}
			return payload
		},
		exportConfig: async () => {
			const latestConfig = await store.getConfig()
			const payload: ExportFilePayload = { fileName: configFileName(today()), content: encodeConfigJson(latestConfig), mimeType: 'application/json' }
			await io.saveFile(payload)
			return payload
		},
		planLogImportBytes: async (fileName, bytes) => {
			const { text, windows1252Lines } = decodeFileBytes(bytes)
			const [local, latestConfig, latestDevice] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice()])
			const parsed = await parseLogCsv(text, latestConfig.catalog, locale)
			const writeCtx = ctxFor(latestDevice ?? device)
			return { fileName, windows1252Lines, parsed, plan: planImport(local, parsed, latestConfig.catalog, writeCtx, locale), errors: parsed.errors, basis: local.length }
		},
		applyLogImport: async (preview) => {
			const saved = await store.addRevisionsIfUnchanged(preview.basis, [...preview.plan.incoming, ...preview.plan.spreadsheetEdits])
			const [local, latestConfig, latestDevice] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice()])
			set({ revisions: local, config: latestConfig, ...(latestDevice ? { device: latestDevice } : {}) })
			if (saved !== null) return { saved }
			const writeCtx = ctxFor(latestDevice ?? device)
			return { replanned: { ...preview, plan: planImport(local, preview.parsed, latestConfig.catalog, writeCtx, locale), basis: local.length } }
		},
		planConfigImportText: (fileName, text) => {
			const result = parseConfigJson(text, config, locale)
			return result.ok
				? { ok: true, fileName, config: result.config, lines: diffConfig(config, result.config, locale) }
				: { ok: false, fileName, errors: result.errors }
		},
		applyConfigImport: saveConfig,
	}
}
