// Live 8-column Spreadsheet CSV codec (v2).
// Columns: date,time,tz,practice,minutes,values,note,entryId
// Exports live Entries only, synchronously, with zero per-row checksums.
import { defaultValues, entryMinutesForPractice, findPractice, practiceMeasureKeys } from '../domain/catalog'
import { instant, normalizeNote, toLocalDateTime } from '../domain/entries'
import { isEntryId, measureKey } from '../domain/ids'
import type {
	Catalog,
	Entry,
	EntryDraft,
	EntryId,
	LocalDate,
	LocalDateTime,
	MeasureKey,
	MeasureValues,
	PracticeDef,
	PracticeId,
	Revision,
	UtcDateTime,
} from '../domain/types'
import { displayPracticeName, getMessages, matchPracticesByName, type Locale, type Messages } from '../i18n/index'
import { decodeUtf8Fatal, decodeWindows1252 } from '../platform/encoding'

/**
 * One parsed row from either a Sync NDJSON file or a Spreadsheet CSV file.
 * - `intact`: a full Revision from a Sync `.jsonl` file.
 * - `csv-entry`: an existing Entry row from Spreadsheet CSV (has `entryId`), diffed against the current winner.
 * - `new`: a brand-new row typed in Spreadsheet CSV (blank `entryId`).
 */
export type ParsedRow =
	| { readonly kind: 'intact'; readonly line: number; readonly revision: Revision }
	| {
			readonly kind: 'csv-entry'
			readonly line: number
			readonly entryId: EntryId
			readonly draft: EntryDraft
			readonly timeHadSeconds: boolean
			readonly tzExplicit: boolean
			/** Columns absent from the CSV header, so edits preserve existing values instead of clearing them. */
			readonly omittedFields?: { readonly values?: boolean; readonly note?: boolean }
	  }
	| { readonly kind: 'new'; readonly line: number; readonly draft: EntryDraft }

export interface RowError {
	/** 1-based line number of the record's first line in the file. */
	readonly line: number
	readonly message: string
}

export interface ParsedLog {
	readonly rows: readonly ParsedRow[]
	readonly errors: readonly RowError[]
}

export interface ExportCsvOptions {
	readonly from?: LocalDate
	readonly to?: LocalDate
}

export const CSV_COLUMNS = ['date', 'time', 'tz', 'practice', 'minutes', 'values', 'note', 'entryId'] as const

const BOM = '\uFEFF'
/**
 * A text cell starting with one of these gets one leading apostrophe,
 * so Excel/Sheets never evaluates it as a formula. Import strips it.
 */
const FORMULA_START = /^[=+\-@']/

// ---------------------------------------------------------------------------
// Export

/**
 * Writes live Entries as an 8-column UTF-8 CSV (with BOM and CRLF line ends):
 * `date,time,tz,practice,minutes,values,note,entryId`.
 * Sorted chronologically by `performedAt`. Optionally bounded to `[from, to]` inclusive.
 */
export function encodeLogCsv(entries: readonly Entry[], catalog: Catalog, locale: Locale = 'en', options: ExportCsvOptions = {}): string {
	const { from, to } = options
	const filtered: Entry[] = []
	let prevMs = -Infinity
	let alreadySorted = true
	for (const e of entries) {
		if (from || to) {
			const day = e.performedAt.slice(0, 10) as LocalDate
			if (from && day < from) continue
			if (to && day > to) continue
		}
		const ms = instant(e.performedAt)
		if (ms < prevMs) alreadySorted = false
		prevMs = ms
		filtered.push(e)
	}
	if (!alreadySorted) {
		const keyed = filtered.map((e) => ({ e, ms: instant(e.performedAt) }))
		keyed.sort((a, b) => a.ms - b.ms || compareText(a.e.recordedAt, b.e.recordedAt) || compareText(a.e.entryId, b.e.entryId))
		for (let i = 0; i < keyed.length; i++) filtered[i] = keyed[i]!.e
	}

	const practiceMap = new Map<PracticeId, PracticeDef>()
	const practiceNameMap = new Map<PracticeId, string>()
	const practiceKeyOrder = new Map<PracticeId, readonly MeasureKey[]>()
	const displayNameCounts = new Map<string, number>()
	for (const p of catalog.practices) {
		practiceMap.set(p.id, p)
		const name = displayPracticeName(p, locale)
		practiceNameMap.set(p.id, name)
		practiceKeyOrder.set(p.id, practiceMeasureKeys(p))
		const lower = name.toLowerCase()
		displayNameCounts.set(lower, (displayNameCounts.get(lower) ?? 0) + 1)
	}

	const lines: string[] = [CSV_COLUMNS.join(',')]
	for (const e of filtered) {
		const date = e.performedAt.slice(0, 10)
		const sec = e.performedAt.slice(17, 19)
		const time = sec === '00' ? e.performedAt.slice(11, 16) : e.performedAt.slice(11, 19)
		const tz = guardText(e.performedAt.slice(19))
		const p = practiceMap.get(e.practiceId)
		const baseName = practiceNameMap.get(e.practiceId) ?? e.practiceId
		const needsDisambiguation = p !== undefined && (displayNameCounts.get(baseName.toLowerCase()) ?? 0) > 1
		const practiceName = guardText(needsDisambiguation ? `${baseName} [${e.practiceId}]` : baseName)
		const mins = p ? entryMinutesForPractice(e.values, p) : null
		const minutes = mins === null ? '' : String(Math.round(mins * 100) / 100)
		const values = guardText(formatValuesCell(e.practiceId, e.values, practiceKeyOrder.get(e.practiceId), p, catalog))
		const note = guardText(normalizeNote(e.note))

		lines.push(
			[date, time, quoteField(tz), quoteField(practiceName), minutes, quoteField(values), quoteField(note), e.entryId].join(','),
		)
	}
	return BOM + lines.join('\r\n') + '\r\n'
}

function encodeValueKey(key: string): string {
	return key.replace(/%/g, '%25').replace(/;/g, '%3B').replace(/=/g, '%3D')
}

function decodeValueKey(raw: string): string {
	return raw.replace(/%3D/gi, '=').replace(/%3B/gi, ';').replace(/%25/gi, '%')
}

/**
 * Formats an Entry's MeasureValues into a compact human-readable cell such as
 * `cycles=1` or `slow/cycles=3; fast/cycles=6`.
 * Strips the `<practiceId>/` prefix for the Practice's own keys; prefixes ambiguous foreign keys with `/`.
 */
export function formatValuesCell(
	practiceId: PracticeId,
	values: MeasureValues,
	preferredOrder?: readonly MeasureKey[],
	practice?: PracticeDef,
	catalog?: Catalog,
): string {
	const prefix = `${practiceId}/`
	const formatKey = (key: string): string => {
		if (key.startsWith(prefix)) {
			const stripped = key.slice(prefix.length)
			// Avoid collision with the leading `/` foreign-key marker.
			return encodeValueKey(stripped.startsWith('/') ? `/${key}` : stripped)
		}
		// Foreign key: if parsing it unprefixed would rewrite it under `practiceId/`, mark it verbatim with leading `/`.
		const needsVerbatimPrefix =
			key.startsWith('/') ||
			!key.includes('/') ||
			(catalog !== undefined && expandShortKey(key, practiceId, practice, catalog) !== key)
		return encodeValueKey(needsVerbatimPrefix ? `/${key}` : key)
	}
	const parts: string[] = []
	const seen = new Set<string>()

	if (preferredOrder) {
		for (const key of preferredOrder) {
			const val = values[key]
			if (val === undefined) continue
			seen.add(key)
			parts.push(`${formatKey(key)}=${String(Number(val))}`)
		}
	}

	const remaining: string[] = []
	for (const key of Object.keys(values)) {
		if (!seen.has(key)) remaining.push(key)
	}
	if (remaining.length > 1) remaining.sort(compareText)
	for (const key of remaining) {
		const val = values[key as MeasureKey]
		if (val === undefined) continue
		parts.push(`${formatKey(key)}=${String(Number(val))}`)
	}

	return parts.join('; ')
}

function compareText(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0
}

function quoteField(value: string): string {
	return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function guardText(text: string): string {
	return FORMULA_START.test(text) ? `'${text}` : text
}

function unguardText(cell: string): string {
	return cell.startsWith("'") && FORMULA_START.test(cell.slice(1)) ? cell.slice(1) : cell
}

// ---------------------------------------------------------------------------
// Timestamps (also reused by sync-file.ts)

interface TimestampParts {
	readonly year: number
	readonly month: number
	readonly day: number
	readonly hour: number
	readonly minute: number
	readonly second: number
	readonly millisecond: number
	/** Minutes east of UTC, or null when the text had no offset. */
	readonly offsetMinutes: number | null
}

const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i
const DATE_ONLY = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/
const TIME_ONLY = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/
const TZ_ONLY = /^(?:UTC\s*)?(Z|[+-]\d{1,2}(?::?\d{2})?)$/i

function parseTimestamp(text: string): TimestampParts | null {
	const m = TIMESTAMP.exec(text.trim())
	if (!m) return null
	const [, y, mo, d, h, mi, s, frac, zone] = m
	const parts = {
		year: Number(y),
		month: Number(mo),
		day: Number(d),
		hour: Number(h),
		minute: Number(mi),
		second: Number(s ?? 0),
		millisecond: Number((frac ?? '').padEnd(3, '0').slice(0, 3)),
		offsetMinutes: parseOffset(zone),
	}
	if (parts.offsetMinutes === undefined) return null
	const check = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second))
	const valid =
		check.getUTCFullYear() === parts.year &&
		check.getUTCMonth() === parts.month - 1 &&
		check.getUTCDate() === parts.day &&
		check.getUTCHours() === parts.hour &&
		check.getUTCMinutes() === parts.minute &&
		check.getUTCSeconds() === parts.second
	return valid ? { ...parts, offsetMinutes: parts.offsetMinutes } : null
}

/** Minutes east of UTC; null when absent; undefined when out of range. */
function parseOffset(zone: string | undefined): number | null | undefined {
	if (zone === undefined || zone === '') return null
	const upper = zone.trim().toUpperCase()
	if (upper === 'Z' || upper === 'UTC') return 0
	const m = TZ_ONLY.exec(upper)
	if (!m) return undefined
	const raw = m[1]!
	if (raw === 'Z') return 0
	const sign = raw.startsWith('-') ? -1 : 1
	const body = raw.slice(1)
	let hours: number
	let minutes: number
	if (body.includes(':')) {
		const [h, mi] = body.split(':')
		hours = Number(h)
		minutes = Number(mi)
	} else if (body.length <= 2) {
		hours = Number(body)
		minutes = 0
	} else {
		hours = Number(body.slice(0, -2))
		minutes = Number(body.slice(-2))
	}
	if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours > 14 || minutes > 59) return undefined
	return sign * (hours * 60 + minutes)
}

const pad2 = (n: number) => String(n).padStart(2, '0')

function buildLocalDateTime(
	year: number,
	month: number,
	day: number,
	hour: number,
	minute: number,
	second: number,
	offsetMinutes: number | null,
): LocalDateTime | null {
	const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second))
	if (
		check.getUTCFullYear() !== year ||
		check.getUTCMonth() !== month - 1 ||
		check.getUTCDate() !== day ||
		check.getUTCHours() !== hour ||
		check.getUTCMinutes() !== minute ||
		check.getUTCSeconds() !== second
	) {
		return null
	}
	if (offsetMinutes === null) {
		const d = new Date(year, month - 1, day, hour, minute, second)
		if (
			d.getFullYear() !== year ||
			d.getMonth() !== month - 1 ||
			d.getDate() !== day ||
			d.getHours() !== hour ||
			d.getMinutes() !== minute ||
			d.getSeconds() !== second
		) {
			return null
		}
		return toLocalDateTime(d)
	}
	const abs = Math.abs(offsetMinutes)
	const sign = offsetMinutes < 0 ? '-' : '+'
	return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${sign}${pad2(Math.trunc(abs / 60))}:${pad2(abs % 60)}` as LocalDateTime
}

/** Canonical LocalDateTime `YYYY-MM-DDTHH:MM:SS±HH:MM`. No offset means the runtime's offset at that time. */
export function parsePerformedAt(text: string): LocalDateTime | null {
	const p = parseTimestamp(text)
	if (!p) return null
	return buildLocalDateTime(p.year, p.month, p.day, p.hour, p.minute, p.second, p.offsetMinutes)
}

/** Canonical UtcDateTime `YYYY-MM-DDTHH:MM:SS.sssZ`. No offset means the runtime's offset at that time. */
export function parseRecordedAt(text: string): UtcDateTime | null {
	const p = parseTimestamp(text)
	if (!p) return null
	const ms =
		p.offsetMinutes === null
			? new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond).getTime()
			: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond) - p.offsetMinutes * 60_000
	return new Date(ms).toISOString() as UtcDateTime
}

// ---------------------------------------------------------------------------
// Import

class RowProblem extends Error {}

interface RawRecord {
	readonly line: number
	readonly fields: readonly string[]
	readonly unterminated: boolean
}

/**
 * Parses v2 Spreadsheet CSV text synchronously.
 * Accepts a byte-order mark or none, comma or semicolon delimiter, CRLF/LF/CR,
 * columns in any order, and extra columns (ignored).
 */
export function parseLogCsv(text: string, catalog: Catalog, locale: Locale = 'en'): ParsedLog {
	const msg = getMessages(locale).logImport
	const body = text.startsWith(BOM) ? text.slice(1) : text
	const delimiter = detectDelimiter(body)
	const records = splitRecords(body, delimiter).filter((r) => r.fields.some((f) => f.trim() !== ''))
	const [header, ...data] = records
	if (!header) return { rows: [], errors: [] }

	const columns = new Map<string, number>()
	header.fields.forEach((name, i) => {
		const trimmed = name.trim()
		if (!columns.has(trimmed)) columns.set(trimmed, i)
	})

	if (!columns.has('date') || (!columns.has('practice') && !columns.has('practiceId'))) {
		return { rows: [], errors: [{ line: header.line, message: msg.headerMissingDate }] }
	}

	const hasValuesCol = columns.has('values')
	const hasNoteCol = columns.has('note')

	const rows: ParsedRow[] = []
	const errors: RowError[] = []
	for (const record of data) {
		const cell = (name: string): string => {
			const i = columns.get(name)
			return i === undefined ? '' : (record.fields[i] ?? '')
		}
		try {
			if (record.unterminated) throw new RowProblem(msg.unterminatedQuote)
			rows.push(parseCsvRow(record.line, cell, { hasValuesCol, hasNoteCol }, delimiter, catalog, msg))
		} catch (e) {
			if (!(e instanceof RowProblem)) throw e
			errors.push({ line: record.line, message: e.message })
		}
	}
	return { rows, errors }
}

function parseCsvRow(
	line: number,
	cell: (name: string) => string,
	presence: { readonly hasValuesCol: boolean; readonly hasNoteCol: boolean },
	delimiter: string,
	catalog: Catalog,
	msg: Messages['logImport'],
): ParsedRow {
	const dateRaw = cell('date').trim()
	const timeRaw = cell('time').trim()
	const tzRaw = unguardText(cell('tz').trim()).trim()

	if (dateRaw === '') throw new RowProblem(msg.dateBlank)

	let performedAt: LocalDateTime | null = null
	let timeHadSeconds = false
	let tzExplicit = tzRaw !== ''

	// Allow combined date+time in `date` column if `time` is blank (e.g., hand-edited ISO timestamp).
	const combined = timeRaw === '' ? parseTimestamp(dateRaw) : null
	if (combined) {
		const offset = tzRaw !== '' ? parseOffset(tzRaw) : combined.offsetMinutes
		if (offset === undefined) throw new RowProblem(msg.tzInvalid(tzRaw))
		performedAt = buildLocalDateTime(combined.year, combined.month, combined.day, combined.hour, combined.minute, combined.second, offset)
		timeHadSeconds = /:\d{2}:\d{2}/.test(dateRaw)
		tzExplicit = tzRaw !== '' || combined.offsetMinutes !== null
	} else {
		const dm = DATE_ONLY.exec(dateRaw)
		if (!dm) throw new RowProblem(msg.dateInvalid(dateRaw))
		if (timeRaw === '') throw new RowProblem(msg.timeBlank)
		const tm = TIME_ONLY.exec(timeRaw)
		if (!tm) throw new RowProblem(msg.timeInvalid(timeRaw))
		const offset = parseOffset(tzRaw)
		if (offset === undefined) throw new RowProblem(msg.tzInvalid(tzRaw))
		timeHadSeconds = tm[3] !== undefined
		performedAt = buildLocalDateTime(Number(dm[1]), Number(dm[2]), Number(dm[3]), Number(tm[1]), Number(tm[2]), Number(tm[3] ?? 0), offset)
		if (!performedAt) {
			// Check whether date or time was out of range.
			const checkDate = new Date(Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])))
			if (
				checkDate.getUTCFullYear() !== Number(dm[1]) ||
				checkDate.getUTCMonth() !== Number(dm[2]) - 1 ||
				checkDate.getUTCDate() !== Number(dm[3])
			) {
				throw new RowProblem(msg.dateInvalid(dateRaw))
			}
			throw new RowProblem(msg.timeInvalid(timeRaw))
		}
	}

	if (!performedAt) throw new RowProblem(msg.dateInvalid(dateRaw))

	const entryIdText = cell('entryId').trim()
	const isExisting = entryIdText !== ''
	if (isExisting && !isEntryId(entryIdText)) {
		throw new RowProblem(msg.invalidEntryId('entryId', entryIdText))
	}

	const practiceIdCell = unguardText(cell('practiceId').trim())
	const practiceNameCell = unguardText(cell('practice').trim())
	const practiceId = resolvePractice(practiceIdCell, practiceNameCell, catalog, isExisting, msg)
	const practiceDef = findPractice(catalog, practiceId)

	const rawValues = unguardText(cell('values').trim()).trim()
	const rawMinutes = cell('minutes').trim()
	let values: Record<MeasureKey, number>
	if (rawValues === '') {
		if (!isExisting && practiceDef) {
			const singleMinMeasure =
				practiceDef.steps.length === 0 &&
				practiceDef.measures.length === 1 &&
				practiceDef.measures[0]?.kind === 'count' &&
				practiceDef.measures[0].unit === 'minutes'
					? practiceDef.measures[0]
					: null
			if (rawMinutes !== '' && singleMinMeasure) {
				const minVal = parseMeasure(rawMinutes, delimiter)
				if (minVal === null) throw new RowProblem(msg.measureNotNumber('minutes', rawMinutes))
				values = { [measureKey(practiceDef.id, singleMinMeasure.id)]: minVal }
			} else {
				values = defaultValues(practiceDef)
			}
		} else {
			values = {}
		}
	} else {
		values = parseValuesCell(rawValues, practiceId, practiceDef, catalog, delimiter, msg)
	}

	const note = normalizeNote(unguardText(cell('note')))

	if (!isExisting) {
		return { kind: 'new', line, draft: { practiceId, performedAt, values, note } }
	}
	const omittedFields =
		!presence.hasValuesCol || !presence.hasNoteCol
			? {
					...(!presence.hasValuesCol ? { values: true as const } : {}),
					...(!presence.hasNoteCol ? { note: true as const } : {}),
				}
			: undefined
	return {
		kind: 'csv-entry',
		line,
		entryId: entryIdText as EntryId,
		draft: { practiceId, performedAt, values, note },
		timeHadSeconds,
		tzExplicit,
		...(omittedFields ? { omittedFields } : {}),
	}
}

/**
 * Parses a compact `values` cell into full MeasureKeys:
 * - `cycles=3` -> `<practiceId>/cycles: 3`
 * - `slow/cycles=3; fast/cycles=6` -> `<practiceId>/slow/cycles: 3`, `<practiceId>/fast/cycles: 6`
 * - `naga=8` (single-measure Step shorthand) -> `<practiceId>/naga/repetitions: 8`
 * - `15` (bare number for a single-measure Practice) -> `<practiceId>/<measureId>: 15`
 * - Full keys (`other/cycles=2` or `<practiceId>/slow/cycles=3`) are preserved directly.
 */
function parseValuesCell(
	raw: string,
	practiceId: PracticeId,
	practice: PracticeDef | undefined,
	catalog: Catalog,
	delimiter: string,
	msg: Messages['logImport'],
): Record<MeasureKey, number> {
	const out: Record<MeasureKey, number> = {}

	// Bare number shorthand for a single-measure Practice.
	if (!raw.includes('=') && !raw.includes(';')) {
		const single = practice && practice.steps.length === 0 && practice.measures.length === 1 ? practice.measures[0] : undefined
		const num = parseMeasure(raw, delimiter)
		if (practice && single && num !== null) {
			out[measureKey(practice.id, single.id)] = num
			return out
		}
		throw new RowProblem(msg.invalidValuesEntry(raw))
	}

	const parts = raw.split(';')
	for (const part of parts) {
		const trimmed = part.trim()
		if (trimmed === '') continue
		const eq = trimmed.indexOf('=')
		if (eq <= 0) throw new RowProblem(msg.invalidValuesEntry(trimmed))
		const keyPart = decodeValueKey(trimmed.slice(0, eq).trim())
		const valPart = trimmed.slice(eq + 1).trim()
		if (keyPart === '' || valPart === '') throw new RowProblem(msg.invalidValuesEntry(trimmed))
		const num = parseMeasure(valPart, delimiter)
		if (num === null) throw new RowProblem(msg.measureNotNumber(keyPart, valPart))
		const fullKey = expandShortKey(keyPart, practiceId, practice, catalog)
		out[fullKey] = num
	}
	return out
}

function expandShortKey(keyPart: string, practiceId: PracticeId, practice: PracticeDef | undefined, catalog: Catalog): MeasureKey {
	if (keyPart.startsWith('/')) return keyPart.slice(1) as MeasureKey
	const prefix = `${practiceId}/`
	if (keyPart.startsWith(prefix)) return keyPart as MeasureKey
	const slashes = keyPart.split('/').length - 1
	if (slashes >= 2) return keyPart as MeasureKey
	if (slashes === 1) {
		const [first] = keyPart.split('/')
		if (practice && practice.steps.some((s) => s.id === first)) {
			return `${practiceId}/${keyPart}` as MeasureKey
		}
		// Foreign MeasureKey belonging to another Practice (or Practice has no Steps).
		if (findPractice(catalog, first as PracticeId) || (practice && practice.steps.length === 0)) {
			return keyPart as MeasureKey
		}
		return `${practiceId}/${keyPart}` as MeasureKey
	}
	// 0 slashes: direct measure id or single-measure step shorthand (e.g. `naga=8` -> `sck/naga/repetitions`).
	if (practice) {
		if (practice.measures.some((m) => m.id === keyPart)) {
			return `${practiceId}/${keyPart}` as MeasureKey
		}
		const step = practice.steps.find((s) => s.id === keyPart)
		if (step && step.measures.length === 1) {
			return `${practiceId}/${step.id}/${step.measures[0]!.id}` as MeasureKey
		}
	}
	return `${practiceId}/${keyPart}` as MeasureKey
}

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

function parseMeasure(raw: string, delimiter: string): number | null {
	const upper = raw.toUpperCase()
	if (upper === 'TRUE') return 1
	if (upper === 'FALSE') return 0
	const text = delimiter === ';' && /^[+-]?\d+,\d+$/.test(raw) ? raw.replace(',', '.') : raw
	if (!NUMBER.test(text)) return null
	const n = Number(text)
	return Number.isFinite(n) ? n : null
}

function resolvePractice(
	practiceIdText: string,
	nameText: string,
	catalog: Catalog,
	allowUnknown: boolean,
	msg: Messages['logImport'],
): PracticeId {
	if (practiceIdText !== '') {
		const byId = findPractice(catalog, practiceIdText as PracticeId)
		if (byId) return byId.id
		if (allowUnknown) return practiceIdText as PracticeId
	}
	if (nameText !== '') {
		const bracket = nameText.match(/^.+\s+\[([^[\]]+)\]$/)
		if (bracket) {
			const taggedId = bracket[1]!.trim() as PracticeId
			const byTag = findPractice(catalog, taggedId)
			if (byTag) return byTag.id
			if (allowUnknown) return taggedId
		}
		const byExactId = findPractice(catalog, nameText as PracticeId)
		if (byExactId) return byExactId.id
		const matches = matchPracticesByName(nameText, catalog)
		if (matches.length === 1) return matches[0]!
		if (matches.length > 1) throw new RowProblem(msg.ambiguousPracticeName(nameText, matches))
		if (allowUnknown) return nameText as PracticeId
	}
	if (practiceIdText === '' && nameText === '') throw new RowProblem(msg.newRowMissingPractice)
	throw new RowProblem(msg.unknownCatalogPractice(practiceIdText || nameText))
}

function detectDelimiter(text: string): ',' | ';' {
	let commas = 0
	let semicolons = 0
	let quoted = false
	for (const c of text) {
		if (c === '"') quoted = !quoted
		else if (quoted) continue
		else if (c === ',') commas++
		else if (c === ';') semicolons++
		else if (c === '\r' || c === '\n') break
	}
	return semicolons > commas ? ';' : ','
}

function splitRecords(text: string, delimiter: string): RawRecord[] {
	const records: RawRecord[] = []
	let fields: string[] = []
	let field = ''
	let fieldStart = true
	let quoted = false
	let line = 1
	let recordLine = 1
	const endRecord = (unterminated: boolean) => {
		fields.push(field)
		records.push({ line: recordLine, fields, unterminated })
		fields = []
		field = ''
		fieldStart = true
	}
	for (let i = 0; i < text.length; i++) {
		const c = text.charAt(i)
		if (quoted) {
			if (c === '"') {
				if (text.charAt(i + 1) === '"') {
					field += '"'
					i++
				} else quoted = false
				continue
			}
			if (c === '\n' || (c === '\r' && text.charAt(i + 1) !== '\n')) line++
			field += c
			continue
		}
		if (c === '"' && fieldStart) {
			quoted = true
			fieldStart = false
		} else if (c === delimiter) {
			fields.push(field)
			field = ''
			fieldStart = true
		} else if (c === '\r' || c === '\n') {
			if (c === '\r' && text.charAt(i + 1) === '\n') i++
			endRecord(false)
			line++
			recordLine = line
		} else {
			field += c
			fieldStart = false
		}
	}
	if (quoted) endRecord(true)
	else if (field !== '' || fields.length > 0) endRecord(false)
	return records
}

// ---------------------------------------------------------------------------
// File bytes

/**
 * Decodes an imported file's bytes line by line. Each line is strict UTF-8 when it can be,
 * and Windows-1252 otherwise, which Excel's plain "CSV (Comma delimited)" save produces.
 * A leading byte-order mark is dropped. `windows1252Lines` lists the 1-based lines that needed the fallback.
 */
export function decodeFileBytes(bytes: Uint8Array): {
	readonly text: string
	readonly encoding: 'utf-8' | 'windows-1252'
	readonly windows1252Lines: readonly number[]
} {
	const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes
	const parts: string[] = []
	const windows1252Lines: number[] = []
	for (let start = 0, line = 1; start < body.length; line++) {
		let stop = body.length
		for (let i = start; i < body.length; i++) {
			const b = body[i]
			if (b === 0x0a) {
				stop = i + 1
				break
			}
			if (b === 0x0d) {
				stop = body[i + 1] === 0x0a ? i + 2 : i + 1
				break
			}
		}
		const chunk = body.subarray(start, stop)
		try {
			parts.push(decodeUtf8Fatal(chunk))
		} catch {
			parts.push(decodeWindows1252(chunk))
			windows1252Lines.push(line)
		}
		start = stop
	}
	return { text: parts.join(''), encoding: windows1252Lines.length > 0 ? 'windows-1252' : 'utf-8', windows1252Lines }
}
