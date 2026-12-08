// Pure formatting helpers for the UI. Every string the Practitioner reads about dates,
// values, and import changes comes from here, so screens stay free of formatting rules.
import { findPractice } from '../domain/catalog'
import { localDate, toLocalDateTime } from '../domain/entries'
import { measureKey } from '../domain/ids'
import type { Catalog, LocalDate, LocalDateTime, MeasureDef, MeasureKey, MeasureValues, PracticeDef, PracticeId, StepDef, Unit, UtcDateTime } from '../domain/types'
import type { MandalaProgress } from '../domain/stats'
import type { FieldChange } from '../log/merge'

const DAY_MS = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const

// ---- Calendar dates ----

function utcDate(day: LocalDate): Date {
	const [y, m, d] = day.split('-').map(Number) as [number, number, number]
	return new Date(Date.UTC(y, m - 1, d))
}

function fromUtcDate(date: Date): LocalDate {
	return date.toISOString().slice(0, 10) as LocalDate
}

export function addDays(day: LocalDate, n: number): LocalDate {
	return fromUtcDate(new Date(utcDate(day).getTime() + n * DAY_MS))
}

/** Whole calendar days from `a` to `b`. Positive when `b` is later. */
export function daysBetween(a: LocalDate, b: LocalDate): number {
	return Math.round((utcDate(b).getTime() - utcDate(a).getTime()) / DAY_MS)
}

/** 0 for Monday through 6 for Sunday. */
export function weekdayIndex(day: LocalDate): number {
	return (utcDate(day).getUTCDay() + 6) % 7
}

/** The Monday on or before `day`. */
export function weekStart(day: LocalDate): LocalDate {
	return addDays(day, -weekdayIndex(day))
}

/** "Tue 8 Dec" */
export function formatDay(day: LocalDate): string {
	const d = utcDate(day)
	return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** "Tuesday" and "8 December", for the Today heading. */
export function formatLongDay(day: LocalDate): { readonly weekday: string; readonly date: string } {
	const d = utcDate(day)
	return { weekday: WEEKDAYS_LONG[d.getUTCDay()] ?? '', date: `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]}` }
}

/** "8 Dec 2026" */
export function formatDate(day: LocalDate): string {
	const d = utcDate(day)
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** "06:10", the wall-clock time the Entry recorded. */
export function formatTime(t: LocalDateTime): string {
	return t.slice(11, 16)
}

/** "Tue 8 Dec 06:10" */
export function formatDateTime(t: LocalDateTime): string {
	return `${formatDay(localDate(t))} ${formatTime(t)}`
}

/** A UTC time shown in this device's offset, to the second: "Tue 8 Dec 06:10:04". */
export function formatRecordedAt(t: UtcDateTime): string {
	const local = toLocalDateTime(new Date(t))
	return `${formatDay(localDate(local))} ${local.slice(11, 19)}`
}

/** "2026-W50" as "Week 50, 2026"; "2026-12" as "December 2026". */
export function formatPeriod(period: string): string {
	const week = /^(\d{4})-W(\d{2})$/.exec(period)
	if (week) return `Week ${Number(week[2])}, ${week[1]}`
	const month = /^(\d{4})-(\d{2})$/.exec(period)
	if (month) return `${MONTHS_LONG[Number(month[2]) - 1] ?? month[2]} ${month[1]}`
	return period
}

// ---- datetime-local inputs ----

/** The value for an `<input type="datetime-local">`: the Entry's own wall-clock time. */
export function toInputValue(t: LocalDateTime): string {
	return t.slice(0, 16)
}

/** Reads an `<input type="datetime-local">` value as this device's local time. Null when blank or invalid. */
export function fromInputValue(value: string): LocalDateTime | null {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null
	const d = new Date(value)
	return Number.isNaN(d.getTime()) ? null : toLocalDateTime(d)
}

// ---- Export status ----

export interface ExportStatus {
	readonly text: string
	/** True when the Practitioner should export now: 7 or more days, or never with at least one Entry. */
	readonly due: boolean
}

export const EXPORT_DUE_DAYS = 7

export function exportStatus(lastExportedAt: UtcDateTime | null, entryCount: number, now: Date): ExportStatus {
	if (lastExportedAt === null) return { text: 'Never exported', due: entryCount > 0 }
	const days = Math.max(0, daysBetween(localDate(toLocalDateTime(new Date(lastExportedAt))), localDate(toLocalDateTime(now))))
	const text = days === 0 ? 'Last exported today' : `Last exported ${plural(days, 'day')} ago`
	return { text, due: days >= EXPORT_DUE_DAYS }
}

// ---- File names ----

/** A device name made safe for a file name: "Anu's Phone" becomes "anu-s-phone". */
export function fileSlug(name: string): string {
	const slug = name
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, '-')
		.replace(/^-+|-+$/g, '')
	return slug || 'device'
}

export function logFileName(deviceName: string, day: LocalDate): string {
	return `practice-log-${fileSlug(deviceName)}-${day}.csv`
}

export function configFileName(day: LocalDate): string {
	return `practice-config-${day}.json`
}

// ---- Words ----

export function plural(n: number, word: string, pluralWord = `${word}s`): string {
	return `${n} ${n === 1 ? word : pluralWord}`
}

export const UNIT_LABELS: Readonly<Record<Unit, string>> = {
	cycles: 'Cycles',
	repetitions: 'Repetitions',
	times: 'Times',
	minutes: 'Minutes',
	seconds: 'Seconds',
	postures: 'Postures',
}

const UNIT_WORDS: Readonly<Record<Unit, readonly [string, string]>> = {
	cycles: ['cycle', 'cycles'],
	repetitions: ['repetition', 'repetitions'],
	times: ['time', 'times'],
	minutes: ['min', 'min'],
	seconds: ['s', 's'],
	postures: ['posture', 'postures'],
}

export function unitAmount(n: number, unit: Unit): string {
	const [one, many] = UNIT_WORDS[unit]
	return `${n} ${n === 1 ? one : many}`
}

// ---- Measures ----

export interface MeasureRef {
	readonly practice: PracticeDef
	readonly step: StepDef | undefined
	readonly measure: MeasureDef
}

/** Finds the Catalog definitions a MeasureKey names. Undefined for a key the Catalog lacks. */
export function resolveMeasure(catalog: Catalog, key: MeasureKey): MeasureRef | undefined {
	const parts = key.split('/')
	const practice = findPractice(catalog, parts[0] as PracticeId)
	if (!practice) return undefined
	if (parts.length === 2) {
		const measure = practice.measures.find((m) => m.id === parts[1])
		return measure && { practice, step: undefined, measure }
	}
	if (parts.length === 3) {
		const step = practice.steps.find((s) => s.id === parts[1])
		const measure = step?.measures.find((m) => m.id === parts[2])
		return measure && { practice, step, measure }
	}
	return undefined
}

/** What a measure is called in words: "Naga Kriya", "Surya Kriya cycles", "Yogasanas seconds". */
export function measureLabel(catalog: Catalog, key: MeasureKey): string {
	const ref = resolveMeasure(catalog, key)
	if (!ref) return key
	const { practice, step, measure } = ref
	const what = measure.kind === 'done' ? 'done' : UNIT_LABELS[measure.unit].toLowerCase()
	if (step) return step.measures.length > 1 ? `${step.name} ${what}` : step.name
	return `${practice.name} ${what}`
}

/** A one-line summary of an Entry's values, such as "Slow 3 · Fast 6" or "65 postures · 15 s each". */
export function summarizeValues(practice: PracticeDef, values: MeasureValues): string {
	const parts: string[] = []
	for (const m of practice.measures) {
		const v = values[measureKey(practice.id, m.id)]
		if (v === undefined) continue
		if (m.kind === 'done') parts.push(v ? 'done' : 'not done')
		else parts.push(m.multiplies ? `${unitAmount(v, m.unit)} each` : unitAmount(v, m.unit))
	}
	let doneCount = 0
	let doneTotal = 0
	for (const s of practice.steps) {
		for (const m of s.measures) {
			const v = values[measureKey(practice.id, m.id, s.id)]
			if (v === undefined) continue
			if (m.kind === 'done') {
				doneTotal++
				if (v) doneCount++
			} else {
				parts.push(s.measures.length > 1 ? `${s.name} ${unitAmount(v, m.unit)}` : `${s.name} ${v}`)
			}
		}
	}
	if (doneTotal > 0) parts.push(`${doneCount} of ${doneTotal} Steps done`)
	return parts.join(' · ')
}

/**
 * `summarizeValues` for a Practice in the Catalog. A Practice this device's Catalog lacks
 * shows each value under its MeasureKey, so its Entries never look empty.
 */
export function summarizeEntry(catalog: Catalog, practiceId: PracticeId, values: MeasureValues): string {
	const practice = findPractice(catalog, practiceId)
	if (practice) return summarizeValues(practice, values)
	return Object.entries(values)
		.map(([key, value]) => `${key} ${value}`)
		.join(' · ')
}

// ---- Import preview ----

function formatValue(catalog: Catalog, field: FieldChange['field'], value: string | number | boolean): string {
	if (field === 'practiceId') return findPractice(catalog, value as PracticeId)?.name ?? String(value)
	if (field === 'performedAt') return formatDateTime(value as LocalDateTime)
	if (field === 'note') return `"${String(value)}"`
	if (field === 'deleted') return value ? 'deleted' : 'live'
	const ref = resolveMeasure(catalog, field)
	if (ref?.measure.kind === 'done') return value ? 'done' : 'not done'
	return String(value)
}

/** One FieldChange in words, using Catalog names: "Naga Kriya 8 → 6". */
export function describeChange(change: FieldChange, catalog: Catalog): string {
	const { field, before, after } = change
	if (field === 'deleted') return after ? 'Deleted' : 'Restored'
	const label =
		field === 'performedAt' ? 'Time' : field === 'note' ? 'Note' : field === 'practiceId' ? 'Practice' : measureLabel(catalog, field)
	if (field === 'note') {
		if (!before) return after ? `Note added: "${String(after)}"` : 'Note unchanged'
		if (!after) return 'Note removed'
	}
	if (before === null) return after === null ? `${label} cleared` : `${label} ${formatValue(catalog, field, after)}`
	if (after === null) return `${label} removed`
	return `${label} ${formatValue(catalog, field, before)} → ${formatValue(catalog, field, after)}`
}

/**
 * The Mandala line on Stats, such as "Day 12 of 40". The day count never passes the
 * Mandala's length: an attempt that ran out of days with fewer met days says how many are left.
 */
export function mandalaText(progress: MandalaProgress): string {
	if (progress.day === 0) return `Starts ${formatDate(progress.attemptStart)}`
	if (progress.complete) return `Complete, ${progress.days} of ${progress.days}`
	const restarted = progress.restarts > 0 ? `, restarted ${plural(progress.restarts, 'time')}` : ''
	if (progress.day <= progress.days) return `Day ${progress.day} of ${progress.days}${restarted}`
	const left = progress.days - progress.met
	return `All ${progress.days} days have passed, ${progress.met} met. ${plural(left, 'more met day')} complete${left === 1 ? 's' : ''} it${restarted}`
}
