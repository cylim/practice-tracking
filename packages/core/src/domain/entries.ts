import type { Entry, EntryId, LocalDate, LocalDateTime, MeasureKey, MeasureValues, Revision } from './types'

/**
 * The one stored form of a note: Unicode NFC with LF line ends. Every write and every parse
 * uses it, so each device holds the same bytes for a Revision whatever keyboard typed it.
 */
export function normalizeNote(note: string): string {
	return note.normalize('NFC').replace(/\r\n?/g, '\n')
}

/** The fields a Practitioner can change in an Entry. */
export type Content = Pick<Revision, 'practiceId' | 'performedAt' | 'values' | 'note' | 'deleted'>

function sameValues(a: MeasureValues, b: MeasureValues): boolean {
	const aKeys = Object.keys(a) as MeasureKey[]
	if (aKeys.length !== Object.keys(b).length) return false
	return aKeys.every((k) => k in b && a[k] === b[k])
}

/** True when two Revisions show the Practitioner the same Entry. All deletes are equal. */
export function sameContent(a: Content, b: Content): boolean {
	if (a.deleted && b.deleted) return true
	return (
		a.deleted === b.deleted &&
		a.practiceId === b.practiceId &&
		a.performedAt === b.performedAt &&
		normalizeNote(a.note) === normalizeNote(b.note) &&
		sameValues(a.values, b.values)
	)
}

/**
 * ADR 0001 merge step 2: for each Entry, the Revision with the latest
 * `recordedAt` wins, and a tie goes to the larger `revisionId`.
 * Returns the winning Revision of every Entry, deleted ones included.
 */
export function winningRevisions(revisions: Iterable<Revision>): Map<EntryId, Revision> {
	const winners = new Map<EntryId, Revision>()
	for (const r of revisions) {
		const current = winners.get(r.entryId)
		if (!current || beats(r, current)) winners.set(r.entryId, r)
	}
	return winners
}

/** True when `a` sorts after `b` in Revision order. */
export function beats(a: Revision, b: Revision): boolean {
	if (a.recordedAt !== b.recordedAt) return a.recordedAt > b.recordedAt
	return a.revisionId > b.revisionId
}

/** Extracts and sorts live Entries from an already-computed map of winning Revisions. */
export function entriesFromWinners(winners: ReadonlyMap<EntryId, Revision>): Entry[] {
	const out: Entry[] = []
	for (const r of winners.values()) if (!r.deleted) out.push(r as Entry)
	return out.sort((a, b) => instant(a.performedAt) - instant(b.performedAt))
}

/** The live Entries: winning Revisions that are not deletes, sorted by `performedAt`. */
export function currentEntries(revisions: Iterable<Revision>): Entry[] {
	return entriesFromWinners(winningRevisions(revisions))
}

/**
 * Entries grouped by the local date each counts toward, newest date first, and newest
 * first within a date. Entries in different offsets can sort by instant across a date,
 * so the grouping never depends on neighbours.
 */
export function entriesByDay(entries: readonly Entry[]): { readonly day: LocalDate; readonly entries: Entry[] }[] {
	const byDay = new Map<LocalDate, Entry[]>()
	for (const entry of entries) {
		const day = localDate(entry.performedAt)
		byDay.set(day, [...(byDay.get(day) ?? []), entry])
	}
	return [...byDay]
		.sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
		.map(([day, list]) => ({ day, entries: list.sort((a, b) => instant(b.performedAt) - instant(a.performedAt)) }))
}

/** The calendar date an Entry counts toward: the date in its own recorded offset. */
export function localDate(t: LocalDateTime): LocalDate {
	return t.slice(0, 10) as LocalDate
}

/** Milliseconds since the epoch for a local time with offset. */
export function instant(t: LocalDateTime): number {
	return Date.parse(t)
}

/** Formats `d` as a LocalDateTime in the runtime's current offset, to the second. */
export function toLocalDateTime(d: Date): LocalDateTime {
	const pad = (n: number) => String(Math.abs(n)).padStart(2, '0')
	const offsetMin = -d.getTimezoneOffset()
	const sign = offsetMin >= 0 ? '+' : '-'
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.trunc(offsetMin / 60))}:${pad(offsetMin % 60)}` as LocalDateTime
}

/** Today's date in the runtime's current offset. */
export function today(now: Date = new Date()): LocalDate {
	return localDate(toLocalDateTime(now))
}

/** ISO 8601 week of a date, such as `2026-W50`. Weeks start on Monday. */
export function isoWeek(day: LocalDate): string {
	const [y, m, d] = day.split('-').map(Number) as [number, number, number]
	const date = new Date(Date.UTC(y, m - 1, d))
	const weekday = date.getUTCDay() || 7
	date.setUTCDate(date.getUTCDate() + 4 - weekday)
	const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1)
	const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7)
	return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}
