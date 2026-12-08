// The app's one source of state: opens the Store, holds the Log, Config, and DeviceSettings,
// derives Entries, Conflicts, and likely duplicates, and performs every write.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { currentEntries, today, winningRevisions } from '../domain/entries'
import { newDeviceId } from '../domain/ids'
import type { Config, DeviceSettings, Entry, EntryDraft, EntryId, Revision, RevisionId, UtcDateTime } from '../domain/types'
import { decodeFileBytes, encodeLogCsv, parseLogCsv, type ParsedLog, type RowError } from '../log/csv'
import { findConflicts, findDuplicates, planImport, type Conflict, type DuplicatePair, type ImportPlan } from '../log/merge'
import * as revise from '../log/revise'
import type { DuplicateAnswer, WriteContext } from '../log/revise'
import { diffConfig, encodeConfigJson, parseConfigJson } from '../store/config-file'
import { openStore, type Store } from '../store/db'
import { downloadText } from './download'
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

export interface AppState {
	readonly revisions: readonly Revision[]
	readonly config: Config
	/** Null until the Practitioner names this device. */
	readonly device: DeviceSettings | null
	readonly currentEntries: readonly Entry[]
	/** The winning Revision of every Entry, deleted ones included. */
	readonly winners: ReadonlyMap<EntryId, Revision>
	readonly conflicts: readonly Conflict[]
	/** Conflicts with a losing branch whose content the Entry does not show. */
	readonly openConflicts: readonly Conflict[]
	readonly duplicates: readonly DuplicatePair[]
	history(entryId: EntryId): Revision[]
	logEntry(draft: EntryDraft): Promise<Revision>
	editEntry(entryId: EntryId, draft: EntryDraft): Promise<Revision>
	deleteEntry(entryId: EntryId): Promise<Revision>
	/** Makes that Revision's content current and settles the Entry's Conflicts. */
	restoreRevision(entryId: EntryId, revisionId: RevisionId): Promise<readonly Revision[]>
	answerDuplicate(pair: DuplicatePair, answer: DuplicateAnswer): Promise<Revision>
	saveConfig(config: Config): Promise<void>
	setDeviceName(name: string): Promise<void>
	exportLog(): Promise<void>
	exportConfig(): void
	planLogImport(file: File): Promise<LogImportPreview>
	/**
	 * Saves the preview's incoming Revisions and spreadsheet edits when the Log has not changed
	 * since the preview. Otherwise saves nothing and returns a new preview to confirm.
	 */
	applyLogImport(preview: LogImportPreview): Promise<LogImportResult>
	planConfigImport(file: File): Promise<ConfigImportPreview>
	applyConfigImport(config: Config): Promise<void>
}

interface Loaded {
	readonly store: Store
	readonly revisions: readonly Revision[]
	readonly config: Config
	readonly device: DeviceSettings | null
}

type Load = { readonly status: 'loading' } | { readonly status: 'failed'; readonly message: string } | { readonly status: 'ready'; readonly data: Loaded }

const AppContext = createContext<AppState | null>(null)

export function useApp(): AppState {
	const state = useContext(AppContext)
	if (!state) throw new Error('useApp must be used inside AppProvider')
	return state
}

async function load(): Promise<Loaded> {
	const store = await openStore()
	const [revisions, config, device] = await Promise.all([store.allRevisions(), store.getConfig(), store.getDevice()])
	return { store, revisions, config, device }
}

export function AppProvider({ children, loading, failed }: { children: ReactNode; loading: ReactNode; failed: (message: string) => ReactNode }) {
	const [state, setState] = useState<Load>({ status: 'loading' })

	useEffect(() => {
		let cancelled = false
		let opened: Store | null = null
		load().then(
			(data) => {
				opened = data.store
				if (cancelled) data.store.close()
				else setState({ status: 'ready', data })
			},
			(error: unknown) => {
				if (!cancelled) setState({ status: 'failed', message: error instanceof Error ? error.message : String(error) })
			},
		)
		// Ask the browser not to evict the Log under storage pressure. Clearing site data still deletes it.
		void navigator.storage?.persist?.().catch(() => false)
		return () => {
			cancelled = true
			opened?.close()
		}
	}, [])

	const data = state.status === 'ready' ? state.data : null
	const value = useMemo(() => {
		if (!data) return null
		// Functional update, so two writes that finish together both land.
		const patch = (changes: Partial<Loaded>) => setState((s) => (s.status === 'ready' ? { status: 'ready', data: { ...s.data, ...changes } } : s))
		return buildState(data, patch)
	}, [data])

	if (state.status === 'loading') return loading
	if (state.status === 'failed') return failed(state.message)
	return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function buildState(data: Loaded, set: (changes: Partial<Loaded>) => void): AppState {
	const { store, revisions, config, device } = data
	const deviceName = device?.deviceName ?? ''
	// The App shows only the naming form until the device has a name, so no write runs before then.
	const ctx = (): WriteContext => {
		if (!device) throw new Error('Name this device before logging.')
		return { now: new Date(), device: device.deviceName, deviceId: device.deviceId }
	}
	const history = (entryId: EntryId) => revisions.filter((r) => r.entryId === entryId)
	const winners = winningRevisions(revisions)
	const conflicts = findConflicts(revisions)

	// Every change to an Entry reads its history from the Store, never from this render's `revisions`,
	// and saves in the same transaction, so it builds on every earlier write, another tab's included.
	// A failed write shows the Store too, so a change refused because another tab moved on shows what that tab did.
	const reviseEntries = async <T extends readonly Revision[]>(entryIds: readonly EntryId[], build: (historyOf: (entryId: EntryId) => Revision[]) => T): Promise<T> => {
		try {
			return await store.reviseEntries(entryIds, build)
		} finally {
			set({ revisions: await store.allRevisions() })
		}
	}
	const reviseEntry = async (entryIds: readonly EntryId[], build: (historyOf: (entryId: EntryId) => Revision[]) => Revision): Promise<Revision> =>
		(await reviseEntries(entryIds, (historyOf) => [build(historyOf)] as const))[0]
	const saveConfig = async (next: Config) => {
		await store.setConfig(next)
		set({ config: next })
	}
	const setDevice = async (next: DeviceSettings) => {
		await store.setDevice(next)
		set({ device: next })
	}

	return {
		revisions,
		config,
		device,
		currentEntries: currentEntries(revisions),
		winners,
		conflicts,
		openConflicts: conflicts.filter((c) => c.losing.length > 0),
		duplicates: findDuplicates(revisions),
		history,
		logEntry: (draft) => reviseEntry([], () => revise.createEntry(draft, ctx())),
		editEntry: (entryId, draft) => reviseEntry([entryId], (historyOf) => revise.editEntry(historyOf(entryId), draft, ctx())),
		deleteEntry: (entryId) => reviseEntry([entryId], (historyOf) => revise.deleteEntry(historyOf(entryId), ctx())),
		restoreRevision: (entryId, revisionId) => reviseEntries([entryId], (historyOf) => revise.restoreRevision(historyOf(entryId), revisionId, ctx())),
		answerDuplicate: (pair, answer) =>
			reviseEntry([pair.a.entryId, pair.b.entryId], (historyOf) => revise.answerDuplicate(historyOf(pair.a.entryId), historyOf(pair.b.entryId), answer, ctx())),
		saveConfig,
		// The first name makes the deviceId. A rename keeps it, so Revisions from before and after stay one device's.
		setDeviceName: (name) =>
			setDevice({ deviceName: name.trim(), deviceId: device?.deviceId ?? newDeviceId(), lastExportedAt: device?.lastExportedAt ?? null }),
		exportLog: async () => {
			const now = new Date()
			// The Store, not this render's `revisions`, so the file holds what another tab saved too.
			const csv = await encodeLogCsv(await store.allRevisions(), config.catalog)
			downloadText(logFileName(deviceName, today(now)), csv, 'text/csv;charset=utf-8')
			if (device) await setDevice({ ...device, lastExportedAt: now.toISOString() as UtcDateTime })
		},
		exportConfig: () => downloadText(configFileName(today()), encodeConfigJson(config), 'application/json'),
		planLogImport: async (file) => {
			const { text, windows1252Lines } = decodeFileBytes(new Uint8Array(await file.arrayBuffer()))
			const parsed = await parseLogCsv(text, config.catalog)
			const local = await store.allRevisions()
			return { fileName: file.name, windows1252Lines, parsed, plan: planImport(local, parsed, config.catalog, ctx()), errors: parsed.errors, basis: local.length }
		},
		applyLogImport: async (preview) => {
			// The basis check and the save are one transaction, so another tab cannot write between them.
			const saved = await store.addRevisionsIfUnchanged(preview.basis, [...preview.plan.incoming, ...preview.plan.spreadsheetEdits])
			const local = await store.allRevisions()
			set({ revisions: local })
			if (saved !== null) return { saved }
			return { replanned: { ...preview, plan: planImport(local, preview.parsed, config.catalog, ctx()), basis: local.length } }
		},
		planConfigImport: async (file) => {
			const result = parseConfigJson(await file.text(), config)
			return result.ok
				? { ok: true, fileName: file.name, config: result.config, lines: diffConfig(config, result.config) }
				: { ok: false, fileName: file.name, errors: result.errors }
		},
		applyConfigImport: saveConfig,
	}
}
