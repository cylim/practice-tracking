// Pure UI calculation helpers shared by Web and WeChat Mini Program screens.
import { localDate } from '../domain/entries'
import { warmupWarning, type HeatmapCell } from '../domain/stats'
import type { Catalog, Entry, EntryDraft, LocalDate, MeasureKey, MeasureValues, PracticeId } from '../domain/types'
import { displayStepName, getMessages, type Locale } from '../i18n/index'
import { addDays, daysBetween, formatDay, fromDateAndTime, isValidLocalDate, resolveMeasure, unitAmount, unitLabel, weekStart } from './format'

export const HEATMAP_WEEKS = 26

/** Decimal places of `n` as written, such as 2 for 15.25 and 7 for 1e-7. */
export function decimalPlaces(n: number): number {
	const [mantissa = '', exponent = '0'] = String(n).split('e')
	return Math.max(0, (mantissa.split('.')[1] ?? '').length - Number(exponent))
}

/** `value` plus a whole `delta`, kept to the decimal places of `value`: 2.3 - 1 is 1.3, not 1.2999999999999998. */
export function stepBy(value: number, delta: number): number {
	return Number((value + delta).toFixed(Math.min(100, decimalPlaces(value))))
}

/** 0 for nothing, then 1 to 4. A full day of Routines is always the darkest step. */
export function heatmapLevel(cell: HeatmapCell, maxEntries: number): number {
	const share = cell.routineShare ?? (cell.entryCount > 0 ? Math.min(1, cell.entryCount / Math.max(1, maxEntries)) : 0)
	if (share <= 0) return 0
	if (share >= 1) return 4
	return Math.min(3, Math.ceil(share * 3))
}

/** Month header positions for a 26-week heatmap starting on `start` (a Monday). */
export function buildHeatmapMonthLabels(start: LocalDate, columns: number, locale: Locale = 'en'): { readonly col: number; readonly text: string }[] {
	const months = getMessages(locale).format.monthsShort
	const out: { readonly col: number; readonly text: string }[] = []
	for (let col = 0; col < columns; col++) {
		const monday = addDays(start, col * 7)
		const month = Number(monday.slice(5, 7))
		const prev = col === 0 ? null : Number(addDays(monday, -7).slice(5, 7))
		if (prev !== month && (col > 0 || Number(monday.slice(8, 10)) <= 7)) {
			out.push({ col, text: months[month - 1] ?? '' })
		}
	}
	return out
}

export function describeHeatmapCell(cell: HeatmapCell, locale: Locale = 'en'): string {
	const s = getMessages(locale).stats
	const day = formatDay(cell.day, locale)
	if (cell.routineShare === null) return s.heatmapCellNoRoutines(day, cell.entryCount)
	if (cell.routineShare >= 1) return s.heatmapCellAllMet(day, cell.entryCount)
	return s.heatmapCellPartial(day, Math.round(cell.routineShare * 100), cell.entryCount)
}

export function measureTotalName(catalog: Catalog, key: MeasureKey, locale: Locale = 'en'): string {
	const ref = resolveMeasure(catalog, key)
	if (!ref) return key
	const m = getMessages(locale)
	const unit = ref.measure.kind === 'done' ? m.common.done : unitLabel(ref.measure.unit, locale)
	if (!ref.step) return unit
	const stepName = displayStepName(ref.practice.id, ref.step, locale)
	return ref.step.measures.length > 1 ? `${stepName}, ${unit.toLowerCase()}` : stepName
}

export function measureTotalAmount(catalog: Catalog, key: MeasureKey, sum: number, locale: Locale = 'en'): string {
	const ref = resolveMeasure(catalog, key)
	if (!ref) return String(sum)
	if (ref.measure.kind === 'done') return getMessages(locale).stats.doneCount(sum)
	return unitAmount(sum, ref.measure.unit, locale)
}

export interface CalendarDayCell {
	readonly day: LocalDate
	readonly dayOfMonth: number
	readonly inMonth: boolean
	readonly isToday: boolean
	readonly isFuture: boolean
	readonly existingCount: number
}

/** Builds a Monday-first calendar grid covering the full weeks of `(year, monthIndex0)`. */
export function buildMonthCalendar(
	year: number,
	monthIndex0: number,
	todayDay: LocalDate,
	practiceEntriesOrCount: readonly Entry[] | ((day: LocalDate) => number),
): CalendarDayCell[] {
	let getCount: (day: LocalDate) => number
	if (typeof practiceEntriesOrCount === 'function') {
		getCount = practiceEntriesOrCount
	} else {
		const counts = new Map<LocalDate, number>()
		for (const e of practiceEntriesOrCount) {
			const d = localDate(e.performedAt)
			counts.set(d, (counts.get(d) ?? 0) + 1)
		}
		getCount = (day) => counts.get(day) ?? 0
	}
	const pad2 = (n: number) => String(n).padStart(2, '0')
	const firstOfMonth = `${year}-${pad2(monthIndex0 + 1)}-01` as LocalDate
	const nextMonth = new Date(Date.UTC(year, monthIndex0 + 1, 1))
	const nextMonthFirst = `${nextMonth.getUTCFullYear()}-${pad2(nextMonth.getUTCMonth() + 1)}-01` as LocalDate
	const lastOfMonth = addDays(nextMonthFirst, -1)
	const gridStart = weekStart(firstOfMonth)
	const gridEnd = addDays(weekStart(lastOfMonth), 6)
	const totalDays = daysBetween(gridStart, gridEnd) + 1
	const out: CalendarDayCell[] = []
	for (let i = 0; i < totalDays; i++) {
		const day = addDays(gridStart, i)
		const cellYear = Number(day.slice(0, 4))
		const cellMonth = Number(day.slice(5, 7))
		out.push({
			day,
			dayOfMonth: Number(day.slice(8, 10)),
			inMonth: cellYear === year && cellMonth === monthIndex0 + 1,
			isToday: day === todayDay,
			isFuture: day > todayDay,
			existingCount: getCount(day),
		})
	}
	return out
}

/** Inclusive list of days from `from` through `to`, capped at `maxDays`. Empty when `from > to` or invalid. */
export function daysInRange(from: LocalDate, to: LocalDate, maxDays = 366): LocalDate[] {
	if (!isValidLocalDate(from) || !isValidLocalDate(to) || from > to) return []
	const count = Math.min(maxDays, daysBetween(from, to) + 1)
	const out: LocalDate[] = []
	for (let i = 0; i < count; i++) out.push(addDays(from, i))
	return out
}

/** Days in `[from, to]` where `practiceId` has fewer than `targetPerDay` Entries. */
export function missedDaysInRange(
	from: LocalDate,
	to: LocalDate,
	practiceId: PracticeId,
	entriesOrCount: readonly Entry[] | ((day: LocalDate) => number),
	targetPerDay = 1,
): LocalDate[] {
	const target = Math.max(1, targetPerDay)
	if (typeof entriesOrCount === 'function') {
		return daysInRange(from, to).filter((d) => entriesOrCount(d) < target)
	}
	const counts = new Map<LocalDate, number>()
	for (const e of entriesOrCount) {
		if (e.practiceId !== practiceId) continue
		const d = localDate(e.performedAt)
		counts.set(d, (counts.get(d) ?? 0) + 1)
	}
	return daysInRange(from, to).filter((d) => (counts.get(d) ?? 0) < target)
}

export interface InvalidBackfillSlot {
	readonly day: LocalDate
	readonly time: string
}

export interface BackfillPlan {
	readonly drafts: EntryDraft[]
	readonly invalid: InvalidBackfillSlot[]
}

/** Builds sorted EntryDrafts across every chosen day and session time, reporting any pairs that do not exist in local time (e.g. DST gaps). */
export function planBackfillDrafts(params: {
	readonly practiceId: PracticeId
	readonly days: readonly LocalDate[]
	readonly times: readonly string[]
	readonly values: MeasureValues
	readonly note: string
}): BackfillPlan {
	const uniqueDays = [...new Set(params.days)].filter(isValidLocalDate).sort()
	const validTimes = [...params.times].filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)).sort()
	const cleanNote = params.note.trim()
	const drafts: EntryDraft[] = []
	const invalid: InvalidBackfillSlot[] = []
	for (const day of uniqueDays) {
		for (const time of validTimes) {
			const performedAt = fromDateAndTime(day, time)
			if (performedAt) {
				drafts.push({
					practiceId: params.practiceId,
					performedAt,
					values: { ...params.values },
					note: cleanNote,
				})
			} else {
				invalid.push({ day, time })
			}
		}
	}
	return { drafts, invalid }
}

/** First Warm-up warning across a list of candidate drafts, or null when every draft satisfies the warm-up rule. */
export function firstWarmupWarning(drafts: readonly EntryDraft[], existing: readonly Entry[], locale: Locale = 'en'): string | null {
	for (const draft of drafts) {
		const warning = warmupWarning(draft, existing, locale)
		if (warning) return warning
	}
	return null
}
