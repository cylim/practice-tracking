// One-file NDJSON Sync & Backup codec (v2).
// Line 1: {"type":"meta","v":2,"mode":"full"|"delta",...,"config":{...}}
// Lines 2..N: compact single-line JSON Revisions (default/null/empty fields omitted on write, restored on parse).
import { normalizeNote } from '../domain/entries'
import { isDeviceId, isEntryId, isRevisionId } from '../domain/ids'
import type { Config, DeviceId, EntryId, MeasureKey, PracticeId, Revision, RevisionId, UtcDateTime } from '../domain/types'
import { getMessages, type Locale, type Messages } from '../i18n/index'
import { configToJsonObject, validateConfigObject } from '../store/config-file'
import { parsePerformedAt, parseRecordedAt, type ParsedLog, type ParsedRow, type RowError } from './csv'

export interface SyncMeta {
	readonly v: 2
	readonly mode: 'full' | 'delta'
	readonly since?: UtcDateTime
	readonly exportedAt?: UtcDateTime
	readonly device?: string
	readonly deviceId?: DeviceId
}

export interface EncodeSyncOptions {
	readonly exportedAt?: UtcDateTime
	readonly device?: string
	readonly deviceId?: DeviceId
	/** Explicit mode (`full` or `delta`). When set to `delta`, writes `revisions` as provided without re-filtering by `since`. */
	readonly mode?: 'full' | 'delta'
	/** Informational cursor timestamp (`Delta sync since ...`). When `mode` is omitted, filters `recordedAt > since`. */
	readonly since?: UtcDateTime
}

export interface ParsedSyncFile extends ParsedLog {
	readonly meta: SyncMeta | null
	readonly config: Config | null
	readonly configErrors: readonly string[]
}

const BOM = '\uFEFF'

/**
 * Encodes one Revision as a compact single-line JSON string.
 * Omits default/empty fields (`v: 1`, `parentRevisionId: null`, `deleted: false`,
 * `note: ""`, `pairedWith: null`, empty `values`) to shrink file size by ~25% while keeping
 * standard JSON readable by any tool.
 */
export function encodeRevisionLine(r: Revision): string {
	const obj: Record<string, unknown> = {
		revisionId: r.revisionId,
		entryId: r.entryId,
		recordedAt: r.recordedAt,
		device: r.device,
		deviceId: r.deviceId,
		practiceId: r.practiceId,
		performedAt: r.performedAt,
	}
	if (r.parentRevisionId !== null) obj.parentRevisionId = r.parentRevisionId
	if (r.deleted) obj.deleted = true
	const hasValues = Object.keys(r.values).length > 0
	if (hasValues) obj.values = r.values
	const note = normalizeNote(r.note)
	if (note !== '') obj.note = note
	if (r.pairedWith !== null) obj.pairedWith = r.pairedWith
	return JSON.stringify(obj)
}

/**
 * Encodes a complete or delta Sync `.jsonl` file containing Config + Revisions.
 */
export function encodeSyncJsonl(revisions: readonly Revision[], config: Config, options: EncodeSyncOptions = {}): string {
	const { since, exportedAt, device, deviceId } = options
	const mode: 'full' | 'delta' = options.mode ?? (since ? 'delta' : 'full')
	const filtered = options.mode === undefined && since ? revisions.filter((r) => r.recordedAt > since) : revisions
	const sorted = [...filtered].sort((a, b) =>
		a.recordedAt < b.recordedAt ? -1 : a.recordedAt > b.recordedAt ? 1 : a.revisionId < b.revisionId ? -1 : a.revisionId > b.revisionId ? 1 : 0,
	)

	const meta: Record<string, unknown> = {
		type: 'meta',
		v: 2,
		mode,
		...(since ? { since } : {}),
		...(exportedAt ? { exportedAt } : {}),
		...(device ? { device } : {}),
		...(deviceId ? { deviceId } : {}),
		config: configToJsonObject(config),
	}

	const lines: string[] = [JSON.stringify(meta)]
	for (const r of sorted) {
		lines.push(encodeRevisionLine(r))
	}
	return lines.join('\n') + '\n'
}

class LineProblem extends Error {}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Validates a parsed JSON object into a canonical Revision, or throws on invalid fields. */
export function parseRevisionObject(raw: unknown, msg: Messages['logImport']): Revision {
	if (!isObj(raw)) throw new LineProblem(msg.invalidJsonLine('expected object'))

	if (raw.v !== undefined && raw.v !== 1) throw new LineProblem(msg.unsupportedVersion(String(raw.v)))

	const revisionIdText = typeof raw.revisionId === 'string' ? raw.revisionId.trim() : ''
	if (!isRevisionId(revisionIdText)) throw new LineProblem(msg.invalidRevisionId('revisionId', revisionIdText))

	const entryIdText = typeof raw.entryId === 'string' ? raw.entryId.trim() : ''
	if (!isEntryId(entryIdText)) throw new LineProblem(msg.invalidEntryId('entryId', entryIdText))

	let parentRevisionId: RevisionId | null = null
	if (raw.parentRevisionId !== undefined && raw.parentRevisionId !== null && raw.parentRevisionId !== '') {
		const p = typeof raw.parentRevisionId === 'string' ? raw.parentRevisionId.trim() : String(raw.parentRevisionId)
		if (!isRevisionId(p)) throw new LineProblem(msg.invalidRevisionId('parentRevisionId', p))
		parentRevisionId = p
	}

	const recordedAtText = typeof raw.recordedAt === 'string' ? raw.recordedAt.trim() : ''
	const recordedAt = parseRecordedAt(recordedAtText)
	if (!recordedAt) throw new LineProblem(msg.recordedAtInvalid(recordedAtText))

	const device = typeof raw.device === 'string' ? raw.device : ''
	const deviceIdText = typeof raw.deviceId === 'string' ? raw.deviceId.trim() : ''
	if (deviceIdText === '') throw new LineProblem(msg.deviceIdBlank)
	if (!isDeviceId(deviceIdText)) throw new LineProblem(msg.invalidDeviceId(deviceIdText))

	let deleted = false
	if (raw.deleted !== undefined) {
		if (typeof raw.deleted !== 'boolean') throw new LineProblem(msg.invalidFlag('deleted', String(raw.deleted)))
		deleted = raw.deleted
	}

	const practiceIdText = typeof raw.practiceId === 'string' ? raw.practiceId.trim() : ''
	if (practiceIdText === '') throw new LineProblem(msg.practiceIdBlank)

	const performedAtText = typeof raw.performedAt === 'string' ? raw.performedAt.trim() : ''
	if (performedAtText === '') throw new LineProblem(msg.performedAtBlank)
	const performedAt = parsePerformedAt(performedAtText)
	if (!performedAt) throw new LineProblem(msg.performedAtInvalid(performedAtText))

	const values: Record<MeasureKey, number> = {}
	if (raw.values !== undefined) {
		if (!isObj(raw.values)) throw new LineProblem(msg.invalidJsonLine('values must be an object'))
		for (const [k, v] of Object.entries(raw.values)) {
			if (typeof v !== 'number' || !Number.isFinite(v)) {
				throw new LineProblem(msg.measureNotNumber(k, String(v)))
			}
			values[k as MeasureKey] = v
		}
	}

	const note = raw.note === undefined ? '' : typeof raw.note === 'string' ? normalizeNote(raw.note) : (() => {
		throw new LineProblem(msg.invalidJsonLine('note must be a string'))
	})()

	let pairedWith: EntryId | null = null
	if (raw.pairedWith !== undefined && raw.pairedWith !== null && raw.pairedWith !== '') {
		const pw = typeof raw.pairedWith === 'string' ? raw.pairedWith.trim() : String(raw.pairedWith)
		if (!isEntryId(pw)) throw new LineProblem(msg.invalidEntryId('pairedWith', pw))
		pairedWith = pw
	}

	return {
		v: 1,
		revisionId: revisionIdText,
		entryId: entryIdText,
		parentRevisionId,
		recordedAt,
		device,
		deviceId: deviceIdText,
		deleted,
		practiceId: practiceIdText as PracticeId,
		performedAt,
		values,
		note,
		pairedWith,
	}
}

/**
 * Parses a Sync `.jsonl` file synchronously line by line.
 * Line 1 may be a `{"type":"meta","v":2,...}` header (with optional embedded `config`).
 * Every subsequent line is a compact JSON Revision. Invalid lines become RowErrors and do not stop the rest.
 */
export function parseSyncJsonl(text: string, currentConfig: Config, locale: Locale = 'en'): ParsedSyncFile {
	const msg = getMessages(locale).logImport
	const body = text.startsWith(BOM) ? text.slice(1) : text
	const rows: ParsedRow[] = []
	const errors: RowError[] = []
	let meta: SyncMeta | null = null
	let config: Config | null = null
	let configErrors: readonly string[] = []

	let pos = 0
	let lineNum = 0
	let firstNonEmptySeen = false
	const len = body.length

	while (pos < len) {
		let nextNl = body.indexOf('\n', pos)
		if (nextNl === -1) nextNl = len
		let end = nextNl
		if (end > pos && body.charCodeAt(end - 1) === 13) end--
		lineNum++
		const lineText = body.slice(pos, end).trim()
		pos = nextNl + 1
		if (lineText === '') continue

		let parsed: unknown
		try {
			parsed = JSON.parse(lineText)
		} catch (e) {
			errors.push({ line: lineNum, message: msg.invalidJsonLine(e instanceof Error ? e.message : String(e)) })
			firstNonEmptySeen = true
			continue
		}

		if (!firstNonEmptySeen && isObj(parsed) && parsed.type === 'meta') {
			firstNonEmptySeen = true
			if (parsed.v !== 2) {
				errors.push({ line: lineNum, message: msg.unsupportedSyncVersion(String(parsed.v)) })
				continue
			}
			const mode = parsed.mode === 'delta' ? 'delta' : 'full'
			const since = typeof parsed.since === 'string' ? (parseRecordedAt(parsed.since) ?? undefined) : undefined
			const exportedAt = typeof parsed.exportedAt === 'string' ? (parseRecordedAt(parsed.exportedAt) ?? undefined) : undefined
			const device = typeof parsed.device === 'string' ? parsed.device : undefined
			const deviceId = typeof parsed.deviceId === 'string' && isDeviceId(parsed.deviceId) ? parsed.deviceId : undefined
			meta = {
				v: 2,
				mode,
				...(since ? { since } : {}),
				...(exportedAt ? { exportedAt } : {}),
				...(device ? { device } : {}),
				...(deviceId ? { deviceId } : {}),
			}
			if (parsed.config !== undefined) {
				const cfgRes = validateConfigObject(parsed.config, currentConfig, locale)
				if (cfgRes.ok) config = cfgRes.config
				else configErrors = cfgRes.errors
			}
			continue
		}

		firstNonEmptySeen = true
		try {
			const revision = parseRevisionObject(parsed, msg)
			rows.push({ kind: 'intact', line: lineNum, revision })
		} catch (e) {
			if (e instanceof LineProblem) errors.push({ line: lineNum, message: e.message })
			else throw e
		}
	}

	return { meta, config, configErrors, rows, errors }
}

/**
 * Detects whether raw file text is a Sync NDJSON file (`.jsonl`), a standalone Config JSON file, or a Spreadsheet CSV file.
 */
export function detectImportFormat(fileName: string, text: string): 'sync-jsonl' | 'config-json' | 'csv' {
	const stripped = (text.startsWith(BOM) ? text.slice(1) : text).trimStart()
	const lower = fileName.toLowerCase()
	if (stripped.startsWith('{')) {
		const firstNl = stripped.indexOf('\n')
		const firstLine = (firstNl === -1 ? stripped : stripped.slice(0, firstNl)).trim()
		try {
			const obj = JSON.parse(firstLine) as unknown
			if (isObj(obj)) {
				if (obj.type === 'meta' || typeof obj.revisionId === 'string') return 'sync-jsonl'
				if ('catalog' in obj || obj.v === 1) return 'config-json'
			}
		} catch {
			// Pretty-printed multi-line JSON is a standalone Config file.
			try {
				const full = JSON.parse(stripped) as unknown
				if (isObj(full) && ('catalog' in full || full.v === 1)) return 'config-json'
			} catch {
				// Fall through to extension check.
			}
		}
		if (lower.endsWith('.json') && !lower.endsWith('.jsonl')) return 'config-json'
		return 'sync-jsonl'
	}
	if (lower.endsWith('.jsonl') || lower.endsWith('.ndjson')) return 'sync-jsonl'
	if (lower.endsWith('.json')) return 'config-json'
	return 'csv'
}
