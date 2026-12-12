// Pure locale-aware formatting helpers shared by Web and WeChat Mini Program.
import { defaultValues, entryMinutes, findPractice } from '../domain/catalog'
import { localDate, today, toLocalDateTime } from '../domain/entries'
import { measureKey } from '../domain/ids'
import type { MandalaProgress } from '../domain/stats'
import type { Catalog, Entry, LocalDate, LocalDateTime, MeasureDef, MeasureKey, MeasureValues, PracticeDef, PracticeId, StepDef, Unit, UtcDateTime } from '../domain/types'
import { displayPracticeName, displayPracticeNameById, displayStepName, getMessages, type Locale } from '../i18n/index'
import type { FieldChange } from '../log/merge'

const DAY_MS = 86_400_000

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

/** True when `value` is a valid `YYYY-MM-DD` calendar date. */
export function isValidLocalDate(value: string): value is LocalDate {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
	if (!m) return false
	const y = Number(m[1])
	const mo = Number(m[2])
	const d = Number(m[3])
	const dt = new Date(Date.UTC(y, mo - 1, d))
	return !Number.isNaN(dt.getTime()) && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

/** Shifts `(year, monthIndex0)` by `delta` months across year boundaries. */
export function monthShift(year: number, monthIndex0: number, delta: number): { readonly year: number; readonly monthIndex0: number } {
	const dt = new Date(Date.UTC(year, monthIndex0 + delta, 1))
	return { year: dt.getUTCFullYear(), monthIndex0: dt.getUTCMonth() }
}

/** Formats a month and year, such as "December 2026" or "2026年12月". */
export function formatMonthYear(year: number, monthIndex0: number, locale: Locale = 'en'): string {
	return getMessages(locale).format.formatMonthPeriod(String(year), monthIndex0)
}

/** Relative label compared to `nowDay`, or null when `day === nowDay`. */
export function relativeDayLabel(day: LocalDate, nowDay: LocalDate, locale: Locale = 'en'): string | null {
	const diff = daysBetween(day, nowDay)
	const m = getMessages(locale)
	if (diff === 0) return null
	if (diff === 1) return m.history.yesterday
	if (diff > 1) return m.format.daysAgo(diff)
	return m.format.inDays(-diff)
}

function formatMinutesHHMM(totalMinutes: number): string {
	const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes))
	return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

/** First wall-clock minute on `day` at or after `startMinutes` that exists in local time (skipping DST spring-forward gaps), or earlier on `day` if none follow. */
function firstValidTimeOnDay(day: LocalDate, startMinutes: number): LocalDateTime | null {
	const clamped = Math.max(0, Math.min(23 * 60 + 59, startMinutes))
	for (let m = clamped; m <= 23 * 60 + 59; m++) {
		const dt = fromDateAndTime(day, formatMinutesHHMM(m))
		if (dt) return dt
	}
	for (let m = clamped - 1; m >= 0; m--) {
		const dt = fromDateAndTime(day, formatMinutesHHMM(m))
		if (dt) return dt
	}
	return null
}

/**
 * Sensible time pre-fill when logging on `day`: now when `day` is today,
 * `07:00` when the day has no Entries yet, or 5 minutes after the day's latest Entry.
 * Always stays on `day`, skipping non-existent DST spring-forward local times.
 */
export function suggestedTimeForDay(day: LocalDate, existingEntries: readonly Entry[], now: Date = new Date()): LocalDateTime {
	if (day === today(now)) return toLocalDateTime(now)
	let maxMinutes = -1
	for (const e of existingEntries) {
		if (localDate(e.performedAt) !== day) continue
		const parts = e.performedAt.slice(11, 16).split(':')
		const hh = Number(parts[0])
		const mm = Number(parts[1])
		if (Number.isFinite(hh) && Number.isFinite(mm)) maxMinutes = Math.max(maxMinutes, hh * 60 + mm)
	}
	const targetMinutes = maxMinutes < 0 ? 7 * 60 : Math.min(23 * 60 + 59, maxMinutes + 5)
	return firstValidTimeOnDay(day, targetMinutes) ?? toLocalDateTime(now)
}

/** Shifts a `YYYY-MM-DDTHH:MM` input string's time by `deltaMinutes`, clamped to that date (`00:00`–`23:59`). */
export function bumpInputTime(value: string, deltaMinutes: number): string {
	const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value)
	if (!m) return value
	const h = Number(m[2])
	const mi = Number(m[3])
	if (h < 0 || h > 23 || mi < 0 || mi > 59) return value
	const total = Math.max(0, Math.min(23 * 60 + 59, h * 60 + mi + deltaMinutes))
	return `${m[1]}T${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Total timed minutes across a list of Entries, or null when none record time. */
export function dayTotalMinutes(entries: readonly Entry[], catalog: Catalog): number | null {
	let total: number | null = null
	for (const e of entries) {
		const min = entryMinutes(e, catalog)
		if (min !== null) total = (total ?? 0) + min
	}
	return total
}

/** Short summary of a Practice's Defaults for Settings summaries. */
export function practiceDefaultSummary(practice: PracticeDef, locale: Locale = 'en'): string {
	const visibleSteps = practice.steps.filter((s) => !s.hidden)
	if (visibleSteps.length > 0) return getMessages(locale).settings.stepsCount(visibleSteps.length)
	return summarizeValues(practice, defaultValues(practice), locale)
}

/** "Tue 8 Dec" (en) or "12月8日 周二" (zh-CN). */
export function formatDay(day: LocalDate, locale: Locale = 'en'): string {
	const d = utcDate(day)
	return getMessages(locale).format.formatDay(d.getUTCDay(), d.getUTCDate(), d.getUTCMonth())
}

/** "Tuesday" and "8 December" (en), or "星期二" and "12月8日" (zh-CN). */
export function formatLongDay(day: LocalDate, locale: Locale = 'en'): { readonly weekday: string; readonly date: string } {
	const d = utcDate(day)
	return getMessages(locale).format.formatLongDay(d.getUTCDay(), d.getUTCDate(), d.getUTCMonth())
}

/** "8 Dec 2026" (en) or "2026年12月8日" (zh-CN). */
export function formatDate(day: LocalDate, locale: Locale = 'en'): string {
	const d = utcDate(day)
	return getMessages(locale).format.formatDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/** "Today", "Yesterday", or formatted day for History headings. */
export function dayLabel(day: LocalDate, now: LocalDate, locale: Locale = 'en'): string {
	const m = getMessages(locale)
	if (day === now) return m.history.today
	if (day === addDays(now, -1)) return m.history.yesterday
	return formatDay(day, locale)
}

/** "06:10", the wall-clock time the Entry recorded. */
export function formatTime(t: LocalDateTime): string {
	return t.slice(11, 16)
}

/** "Tue 8 Dec 06:10" (en) or "12月8日 周二 06:10" (zh-CN). */
export function formatDateTime(t: LocalDateTime, locale: Locale = 'en'): string {
	return `${formatDay(localDate(t), locale)} ${formatTime(t)}`
}

/** A UTC time shown in this device's offset, to the second. */
export function formatRecordedAt(t: UtcDateTime, locale: Locale = 'en'): string {
	const local = toLocalDateTime(new Date(t))
	return `${formatDay(localDate(local), locale)} ${local.slice(11, 19)}`
}

/** "2026-W50" as "Week 50, 2026" / "2026年 第 50 周"; "2026-12" as "December 2026" / "2026年12月". */
export function formatPeriod(period: string, locale: Locale = 'en'): string {
	const f = getMessages(locale).format
	const week = /^(\d{4})-W(\d{2})$/.exec(period)
	if (week) return f.formatWeekPeriod(week[1]!, Number(week[2]))
	const month = /^(\d{4})-(\d{2})$/.exec(period)
	if (month) return f.formatMonthPeriod(month[1]!, Number(month[2]) - 1)
	return period
}

/** Formats total minutes for the EntryForm summary, such as "16 min 15 s" or "16 分 15 秒". */
export function formatMinutes(minutes: number, locale: Locale = 'en'): string {
	const totalSeconds = Math.round(minutes * 60)
	const sign = totalSeconds < 0 ? '-' : ''
	const abs = Math.abs(totalSeconds)
	const whole = Math.floor(abs / 60)
	const seconds = abs % 60
	return `${sign}${getMessages(locale).format.formatMinutes(whole, seconds)}`
}

// ---- datetime-local inputs ----

/** The value for an `<input type="datetime-local">`: the Entry's own wall-clock time. */
export function toInputValue(t: LocalDateTime): string {
	return t.slice(0, 16)
}

/** Splits a LocalDateTime into date (`YYYY-MM-DD`) and time (`HH:MM`) for Mini Program pickers. */
export function toDateAndTime(t: LocalDateTime): { readonly date: string; readonly time: string } {
	return { date: t.slice(0, 10), time: t.slice(11, 16) }
}

/** Combines `YYYY-MM-DD` and `HH:MM` into a LocalDateTime in the runtime's local offset. */
export function fromDateAndTime(date: string, time: string): LocalDateTime | null {
	return fromInputValue(`${date}T${time}`)
}

/** Reads an `<input type="datetime-local">` value as this device's local time. Null when blank or invalid. */
export function fromInputValue(value: string): LocalDateTime | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value)
	if (!m) return null
	const y = Number(m[1])
	const mo = Number(m[2])
	const d = Number(m[3])
	const h = Number(m[4])
	const mi = Number(m[5])
	const s = Number(m[6] ?? 0)
	const date = new Date(y, mo - 1, d, h, mi, s)
	if (
		Number.isNaN(date.getTime()) ||
		date.getFullYear() !== y ||
		date.getMonth() !== mo - 1 ||
		date.getDate() !== d ||
		date.getHours() !== h ||
		date.getMinutes() !== mi
	) {
		return null
	}
	return toLocalDateTime(date)
}

// ---- Export status ----

export interface ExportStatus {
	readonly text: string
	/** True when the Practitioner should export now: 7 or more days, or never with at least one Entry. */
	readonly due: boolean
}

export const EXPORT_DUE_DAYS = 7

export function exportStatus(lastExportedAt: UtcDateTime | null, entryCount: number, now: Date, locale: Locale = 'en'): ExportStatus {
	const f = getMessages(locale).format
	if (lastExportedAt === null) return { text: f.neverExported, due: entryCount > 0 }
	const days = Math.max(0, daysBetween(localDate(toLocalDateTime(new Date(lastExportedAt))), localDate(toLocalDateTime(now))))
	const text = days === 0 ? f.lastExportedToday : f.lastExportedDaysAgo(days)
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

export function syncFileName(deviceName: string, day: LocalDate, delta = false): string {
	return `practice-sync-${fileSlug(deviceName)}-${day}${delta ? '-delta' : ''}.jsonl`
}

export function logFileName(deviceName: string, day: LocalDate): string {
	return `practice-entries-${fileSlug(deviceName)}-${day}.csv`
}

export function configFileName(day: LocalDate): string {
	return `practice-config-${day}.json`
}

// ---- Words ----

export function plural(n: number, word: string, pluralWord = `${word}s`): string {
	return `${n} ${n === 1 ? word : pluralWord}`
}

export const UNIT_LABELS: Readonly<Record<Unit, string>> = getMessages('en').format.unitLabels

export const ALL_UNITS: readonly Unit[] = ['cycles', 'repetitions', 'times', 'minutes', 'seconds', 'postures']

export function unitLabel(unit: Unit, locale: Locale = 'en'): string {
	return getMessages(locale).format.unitLabels[unit]
}

export function unitAmount(n: number, unit: Unit, locale: Locale = 'en'): string {
	return getMessages(locale).format.unitAmount(n, unit)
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
export function measureLabel(catalog: Catalog, key: MeasureKey, locale: Locale = 'en'): string {
	const ref = resolveMeasure(catalog, key)
	if (!ref) return key
	const { practice, step, measure } = ref
	const m = getMessages(locale)
	const what = measure.kind === 'done' ? m.common.done.toLowerCase() : unitLabel(measure.unit, locale).toLowerCase()
	if (step) {
		const stepName = displayStepName(practice.id, step, locale)
		return step.measures.length > 1 ? `${stepName} ${what}` : stepName
	}
	return `${displayPracticeName(practice, locale)} ${what}`
}

/** A one-line summary of an Entry's values, such as "Slow 3 · Fast 6" or "65 postures · 15 s each". */
export function summarizeValues(practice: PracticeDef, values: MeasureValues, locale: Locale = 'en'): string {
	const m = getMessages(locale)
	const parts: string[] = []
	for (const def of practice.measures) {
		const v = values[measureKey(practice.id, def.id)]
		if (v === undefined) continue
		if (def.kind === 'done') parts.push(v ? m.common.done.toLowerCase() : m.common.notDone)
		else {
			const amt = unitAmount(v, def.unit, locale)
			parts.push(def.multiplies ? m.format.unitEach(amt) : amt)
		}
	}
	let doneCount = 0
	let doneTotal = 0
	for (const s of practice.steps) {
		const stepName = displayStepName(practice.id, s, locale)
		for (const def of s.measures) {
			const v = values[measureKey(practice.id, def.id, s.id)]
			if (v === undefined) continue
			if (def.kind === 'done') {
				doneTotal++
				if (v) doneCount++
			} else {
				parts.push(s.measures.length > 1 ? `${stepName} ${unitAmount(v, def.unit, locale)}` : `${stepName} ${v}`)
			}
		}
	}
	if (doneTotal > 0) parts.push(m.format.stepsDoneSummary(doneCount, doneTotal))
	return parts.join(' · ')
}

/**
 * `summarizeValues` for a Practice in the Catalog. A Practice this device's Catalog lacks
 * shows each value under its MeasureKey, so its Entries never look empty.
 */
export function summarizeEntry(catalog: Catalog, practiceId: PracticeId, values: MeasureValues, locale: Locale = 'en'): string {
	const practice = findPractice(catalog, practiceId)
	if (practice) return summarizeValues(practice, values, locale)
	return Object.entries(values)
		.map(([key, value]) => `${key} ${value}`)
		.join(' · ')
}

// ---- Import preview ----

function formatValue(catalog: Catalog, field: FieldChange['field'], value: string | number | boolean, locale: Locale): string {
	const m = getMessages(locale)
	if (field === 'practiceId') return displayPracticeNameById(catalog, value as PracticeId, locale)
	if (field === 'performedAt') return formatDateTime(value as LocalDateTime, locale)
	if (field === 'note') return `"${String(value)}"`
	if (field === 'deleted') return value ? m.common.deleted.toLowerCase() : m.common.live
	const ref = resolveMeasure(catalog, field)
	if (ref?.measure.kind === 'done') return value ? m.common.done.toLowerCase() : m.common.notDone
	return String(value)
}

/** One FieldChange in words, using Catalog names: "Naga Kriya 8 → 6". */
export function describeChange(change: FieldChange, catalog: Catalog, locale: Locale = 'en'): string {
	const m = getMessages(locale)
	const { field, before, after } = change
	if (field === 'deleted') return after ? m.common.deleted : m.common.restored
	const label =
		field === 'performedAt'
			? m.format.fieldTime
			: field === 'note'
				? m.format.fieldNote
				: field === 'practiceId'
					? m.format.fieldPractice
					: measureLabel(catalog, field, locale)
	if (field === 'note') {
		if (!before) return after ? m.format.noteAdded(String(after)) : m.format.noteUnchanged
		if (!after) return m.format.noteRemoved
	}
	if (before === null) return after === null ? m.format.fieldCleared(label) : `${label} ${formatValue(catalog, field, after, locale)}`
	if (after === null) return m.format.fieldRemoved(label)
	return `${label} ${formatValue(catalog, field, before, locale)} → ${formatValue(catalog, field, after, locale)}`
}

/**
 * The Mandala line on Stats, such as "Day 12 of 40" or "第 12 / 40 天". The day count never passes the
 * Mandala's length: an attempt that ran out of days with fewer met days says how many are left.
 */
export function mandalaText(progress: MandalaProgress, locale: Locale = 'en'): string {
	const f = getMessages(locale).format
	if (progress.day === 0) return f.mandalaStarts(formatDate(progress.attemptStart, locale))
	if (progress.complete) return f.mandalaComplete(progress.days)
	if (progress.day <= progress.days) return f.mandalaDayOf(progress.day, progress.days, progress.restarts)
	const left = progress.days - progress.met
	return f.mandalaPassed(progress.days, progress.met, left, progress.restarts)
}
