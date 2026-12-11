// Log CSV codec. Format spec: docs/adr/0001-append-only-csv-of-revisions.md.
import { entryMinutes, findPractice } from '../domain/catalog'
import { instant, isoWeek, localDate, normalizeNote, toLocalDateTime, winningRevisions } from '../domain/entries'
import { base32, isDeviceId, isEntryId, isRevisionId } from '../domain/ids'
import type { Catalog, DeviceId, EntryDraft, EntryId, LocalDateTime, MeasureKey, PracticeId, Revision, RevisionId, UtcDateTime } from '../domain/types'
import { displayPracticeName, getMessages, matchSeedPracticeByName, type Locale, type Messages } from '../i18n/index'
import { sha256 } from '../platform/crypto'
import { decodeUtf8Fatal, decodeWindows1252, encodeUtf8 } from '../platform/encoding'

/**
 * One parsed CSV row.
 * - `intact`: the row's `sum` matches its parsed values. It is a Revision exactly as written.
 * - `edited`: the row has a `revisionId` but its `sum` does not match. The Practitioner
 *   changed it in a spreadsheet. `found` holds the values as they now read.
 * - `new`: the row has a blank `entryId`. The Practitioner added it in a spreadsheet.
 */
export type ParsedRow =
	| { readonly kind: 'intact'; readonly line: number; readonly revision: Revision }
	| { readonly kind: 'edited'; readonly line: number; readonly found: Revision }
	| { readonly kind: 'new'; readonly line: number; readonly draft: EntryDraft; readonly deleted: boolean }

export interface RowError {
	/** 1-based line number of the record's first line in the file. */
	readonly line: number
	readonly message: string
}

export interface ParsedLog {
	readonly rows: readonly ParsedRow[]
	readonly errors: readonly RowError[]
}

const READING_COLUMNS = ['live', 'day', 'week', 'month', 'practice', 'totalMinutes'] as const
const TRAILING_COLUMNS = ['note', 'deleted', 'device', 'deviceId', 'entryId', 'revisionId', 'parentRevisionId', 'recordedAt', 'pairedWith', 'v', 'sum'] as const
const MEASURE_PREFIX = 'm:'
const BOM = '﻿'
const UNIT_SEPARATOR = '\u001f'
/**
 * A text cell a person names (note, device, practice, practiceId) starting with one of these gets one
 * leading apostrophe, so a spreadsheet never runs it as a formula. Import removes it.
 */
const FORMULA_START = /^[=+\-@']/

// ---------------------------------------------------------------------------
// Export

/**
 * Writes the whole Log as CSV text: UTF-8 byte-order mark, CRLF record ends,
 * RFC 4180 quoting, one row per Revision sorted by performedAt then recordedAt.
 * Reading columns (`live`, `day`, `week`, `month`, `practice`, `totalMinutes`) are derived here.
 * Measure columns follow `catalog.measureKeys`, then any unknown keys found in Revisions, sorted.
 */
export async function encodeLogCsv(revisions: readonly Revision[], catalog: Catalog, locale: Locale = 'en'): Promise<string> {
	const known = new Set<string>(catalog.measureKeys)
	const unknown = new Set<MeasureKey>()
	for (const r of revisions) for (const key of Object.keys(r.values)) if (!known.has(key)) unknown.add(key as MeasureKey)
	const measureKeys = [...catalog.measureKeys, ...[...unknown].sort()]

	const winners = winningRevisions(revisions)
	const sorted = [...revisions].sort(
		(a, b) =>
			instant(a.performedAt) - instant(b.performedAt) ||
			compareText(a.recordedAt, b.recordedAt) ||
			compareText(a.revisionId, b.revisionId),
	)

	const lines = [[...READING_COLUMNS, 'performedAt', 'practiceId', ...measureKeys.map((k) => MEASURE_PREFIX + k), ...TRAILING_COLUMNS].map(quoteField).join(',')]
	for (const r of sorted) {
		const day = localDate(r.performedAt)
		const live = !r.deleted && winners.get(r.entryId)?.revisionId === r.revisionId
		const minutes = entryMinutes(r, catalog)
		const practiceDef = findPractice(catalog, r.practiceId)
		const cells = [
			live ? '1' : '0',
			day,
			isoWeek(day),
			day.slice(0, 7),
			guardText(practiceDef ? displayPracticeName(practiceDef, locale) : ''),
			minutes === null ? '' : String(Math.round(minutes * 100) / 100),
			r.performedAt,
			guardText(r.practiceId),
			...measureKeys.map((k) => {
				const value = r.values[k]
				return value === undefined ? '' : String(value)
			}),
			guardText(normalizeNote(r.note)),
			r.deleted ? '1' : '0',
			guardText(r.device),
			r.deviceId,
			r.entryId,
			r.revisionId,
			r.parentRevisionId ?? '',
			r.recordedAt,
			r.pairedWith ?? '',
			String(r.v),
			await revisionChecksum(r),
		]
		lines.push(cells.map(quoteField).join(','))
	}
	return BOM + lines.map((l) => l + '\r\n').join('')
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
// Checksum

/**
 * The `sum` column: `s` plus 12 Crockford base32 characters of SHA-256 over the
 * Revision's canonical parsed values, so reformatting that keeps a value's meaning
 * keeps the checksum.
 */
export async function revisionChecksum(revision: Revision): Promise<string> {
	const digest = sha256(encodeUtf8(canonicalForm(revision)))
	return 's' + base32(digest).slice(0, 12)
}

function canonicalForm(r: Revision): string {
	const measures = Object.entries(r.values)
		.map(([key, value]): [string, number] => [key, value])
		.sort(([a], [b]) => compareText(a, b))
		.map(([key, value]) => `${key}=${String(Number(value))}`)
	return [
		String(r.v),
		r.revisionId,
		r.entryId,
		r.parentRevisionId ?? '',
		parseRecordedAt(r.recordedAt) ?? r.recordedAt,
		r.device,
		r.deviceId,
		r.deleted ? '1' : '0',
		r.practiceId,
		parsePerformedAt(r.performedAt) ?? r.performedAt,
		normalizeNote(r.note),
		r.pairedWith ?? '',
		...measures,
	].join(UNIT_SEPARATOR)
}

// ---------------------------------------------------------------------------
// Timestamps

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

/** Reads `YYYY-MM-DDTHH:MM[:SS[.sss]]` with `T` or a space, and `Z`, `±HH:MM`, `±HHMM`, `±HH`, or no offset. */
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
	if (zone === undefined) return null
	if (zone.toUpperCase() === 'Z') return 0
	const digits = zone.slice(1).replace(':', '')
	const hours = Number(digits.slice(0, 2))
	const minutes = Number(digits.slice(2) || 0)
	if (hours > 14 || minutes > 59) return undefined
	return (zone.startsWith('-') ? -1 : 1) * (hours * 60 + minutes)
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Canonical LocalDateTime `YYYY-MM-DDTHH:MM:SS±HH:MM`. No offset means the runtime's offset at that time. */
function parsePerformedAt(text: string): LocalDateTime | null {
	const p = parseTimestamp(text)
	if (!p) return null
	if (p.offsetMinutes === null) {
		const d = new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
		if (
			d.getFullYear() !== p.year ||
			d.getMonth() !== p.month - 1 ||
			d.getDate() !== p.day ||
			d.getHours() !== p.hour ||
			d.getMinutes() !== p.minute ||
			d.getSeconds() !== p.second
		) {
			return null
		}
		return toLocalDateTime(d)
	}
	const abs = Math.abs(p.offsetMinutes)
	const sign = p.offsetMinutes < 0 ? '-' : '+'
	return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}${sign}${pad2(Math.trunc(abs / 60))}:${pad2(abs % 60)}` as LocalDateTime
}

/** Canonical UtcDateTime `YYYY-MM-DDTHH:MM:SS.sssZ`. No offset means the runtime's offset at that time. */
function parseRecordedAt(text: string): UtcDateTime | null {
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

/** A problem that turns one row into a RowError. */
class RowProblem extends Error {}

interface RawRecord {
	readonly line: number
	readonly fields: readonly string[]
	readonly unterminated: boolean
}

/**
 * Parses Log CSV text. Accepts a byte-order mark or none, CRLF or LF, columns in any order,
 * and unknown extra columns (ignored). A bad row becomes a RowError and does not stop the rest.
 * `catalog` resolves a Practice name to its id in `new` rows.
 */
export async function parseLogCsv(text: string, catalog: Catalog, locale: Locale = 'en'): Promise<ParsedLog> {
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
	if (!columns.has('performedAt')) return { rows: [], errors: [{ line: header.line, message: msg.headerMissingPerformedAt }] }
	const measureColumns = [...columns].filter(([name]) => name.startsWith(MEASURE_PREFIX) && name.length > MEASURE_PREFIX.length)

	const rows: ParsedRow[] = []
	const errors: RowError[] = []
	for (const record of data) {
		const cell = (name: string): string => {
			const i = columns.get(name)
			return i === undefined ? '' : (record.fields[i] ?? '')
		}
		try {
			if (record.unterminated) throw new RowProblem(msg.unterminatedQuote)
			rows.push(await parseRow(record.line, cell, measureColumns, delimiter, catalog, msg))
		} catch (e) {
			if (!(e instanceof RowProblem)) throw e
			errors.push({ line: record.line, message: e.message })
		}
	}
	return { rows, errors }
}

async function parseRow(
	line: number,
	cell: (name: string) => string,
	measureColumns: readonly (readonly [string, number])[],
	delimiter: string,
	catalog: Catalog,
	msg: Messages['logImport'],
): Promise<ParsedRow> {
	const performedAtText = cell('performedAt').trim()
	if (performedAtText === '') throw new RowProblem(msg.performedAtBlank)
	const performedAt = parsePerformedAt(performedAtText)
	if (!performedAt) throw new RowProblem(msg.performedAtInvalid(performedAtText))

	const values: Record<MeasureKey, number> = {}
	for (const [name] of measureColumns) {
		const raw = cell(name).trim()
		if (raw === '') continue
		const value = parseMeasure(raw, delimiter)
		if (value === null) throw new RowProblem(msg.measureNotNumber(name, raw))
		values[name.slice(MEASURE_PREFIX.length) as MeasureKey] = value
	}
	const note = normalizeNote(unguardText(cell('note')))
	const deleted = parseFlag(cell('deleted'), 'deleted', msg)
	const practiceIdText = unguardText(cell('practiceId').trim())

	const entryIdText = cell('entryId').trim()
	const revisionIdText = cell('revisionId').trim()
	if (entryIdText === '') {
		if (revisionIdText !== '') throw new RowProblem(msg.revisionWithoutEntryId(revisionIdText))
		const practiceId = resolvePractice(practiceIdText, unguardText(cell('practice').trim()), catalog, msg)
		return { kind: 'new', line, draft: { practiceId, performedAt, values, note }, deleted }
	}

	if (revisionIdText === '') throw new RowProblem(msg.entryMissingRevisionId(entryIdText))
	if (practiceIdText === '') throw new RowProblem(msg.practiceIdBlank)
	const recordedAtText = cell('recordedAt').trim()
	const recordedAt = parseRecordedAt(recordedAtText)
	if (!recordedAt) throw new RowProblem(msg.recordedAtInvalid(recordedAtText))
	const vText = cell('v').trim()
	if (vText !== '' && Number(vText) !== 1) throw new RowProblem(msg.unsupportedVersion(vText))

	const revision: Revision = {
		v: 1,
		revisionId: parseRevisionId(revisionIdText, 'revisionId', msg),
		entryId: parseEntryId(entryIdText, 'entryId', msg),
		parentRevisionId: optional(cell('parentRevisionId'), (s) => parseRevisionId(s, 'parentRevisionId', msg)),
		recordedAt,
		device: unguardText(cell('device')),
		deviceId: parseDeviceId(cell('deviceId').trim(), msg),
		deleted,
		practiceId: practiceIdText as PracticeId,
		performedAt,
		values,
		note,
		pairedWith: optional(cell('pairedWith'), (s) => parseEntryId(s, 'pairedWith', msg)),
	}
	const sum = cell('sum').trim().toLowerCase()
	return sum !== '' && sum === (await revisionChecksum(revision))
		? { kind: 'intact', line, revision }
		: { kind: 'edited', line, found: revision }
}

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

/** A measure cell: a decimal number, TRUE or FALSE for a done Step, or `15,5` in a semicolon file. */
function parseMeasure(raw: string, delimiter: string): number | null {
	const upper = raw.toUpperCase()
	if (upper === 'TRUE') return 1
	if (upper === 'FALSE') return 0
	const text = delimiter === ';' && /^[+-]?\d+,\d+$/.test(raw) ? raw.replace(',', '.') : raw
	if (!NUMBER.test(text)) return null
	const n = Number(text)
	return Number.isFinite(n) ? n : null
}

function parseFlag(raw: string, column: string, msg: Messages['logImport']): boolean {
	const text = raw.trim().toUpperCase()
	if (text === '' || text === '0' || text === 'FALSE') return false
	if (text === '1' || text === 'TRUE') return true
	throw new RowProblem(msg.invalidFlag(column, raw.trim()))
}

function parseEntryId(text: string, column: string, msg: Messages['logImport']): EntryId {
	if (!isEntryId(text)) throw new RowProblem(msg.invalidEntryId(column, text))
	return text
}

function parseDeviceId(text: string, msg: Messages['logImport']): DeviceId {
	if (text === '') throw new RowProblem(msg.deviceIdBlank)
	if (!isDeviceId(text)) throw new RowProblem(msg.invalidDeviceId(text))
	return text
}

function parseRevisionId(text: string, column: string, msg: Messages['logImport']): RevisionId {
	if (!isRevisionId(text)) throw new RowProblem(msg.invalidRevisionId(column, text))
	return text
}

function optional<T>(raw: string, parse: (text: string) => T): T | null {
	const text = raw.trim()
	return text === '' ? null : parse(text)
}

/** A `new` row names its Practice by id or by Catalog name (English or Chinese), case-insensitively. */
function resolvePractice(practiceIdText: string, nameText: string, catalog: Catalog, msg: Messages['logImport']): PracticeId {
	const byId = practiceIdText === '' ? undefined : findPractice(catalog, practiceIdText as PracticeId)
	if (byId) return byId.id
	const byName = matchSeedPracticeByName(nameText, catalog)
	if (byName) return byName
	if (practiceIdText === '' && nameText.trim() === '') throw new RowProblem(msg.newRowMissingPractice)
	throw new RowProblem(msg.unknownCatalogPractice(practiceIdText || nameText.trim()))
}

/**
 * Comma, or semicolon when the header record has more semicolons than commas outside quotes, as Excel writes in some
 * locales. A quoted column name can hold either character and a line break, so only unquoted characters count.
 */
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

/** RFC 4180 records with the 1-based line each starts on. Accepts CRLF, LF, or CR record ends. */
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
 * Decoding per line keeps the UTF-8 rows of a file that an editor appended a Windows-1252 row to.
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
