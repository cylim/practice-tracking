// Stats and rules computed from the Log. Every function is pure and recomputes from Entries,
// so backfilled and merged Entries always count.
// Use isoWeek and localDate from ./entries and entryMinutes from ./catalog.
import { entryMinutesForPractice } from './catalog'
import { instant, isoWeek, localDate } from './entries'
import { measureKey } from './ids'
import { isCurrentOn } from './routines'
import type { Catalog, Entry, EntryDraft, LocalDate, MeasureDef, MeasureKey, PracticeDef, PracticeId, Routine } from './types'
import { getMessages, type Locale } from '../i18n/index'

const DAY_MS = 86_400_000

/** Calendar arithmetic in UTC, so offsets and DST never shift a day. */
function dayNumber(day: LocalDate): number {
	const [y, m, d] = day.split('-').map(Number) as [number, number, number]
	return Date.UTC(y, m - 1, d) / DAY_MS
}

function fromDayNumber(n: number): LocalDate {
	return new Date(n * DAY_MS).toISOString().slice(0, 10) as LocalDate
}

function addDays(day: LocalDate, n: number): LocalDate {
	return fromDayNumber(dayNumber(day) + n)
}

/** Number of Entries of the Practice on each day. */
function countsByDay(entries: readonly Entry[], practiceId: PracticeId): Map<LocalDate, number> {
	const counts = new Map<LocalDate, number>()
	for (const e of entries) {
		if (e.practiceId !== practiceId) continue
		const day = localDate(e.performedAt)
		counts.set(day, (counts.get(day) ?? 0) + 1)
	}
	return counts
}

/** Consecutive days, counted back from today, with at least one Entry of the Practice. Today without an Entry does not break it if yesterday had one. */
export function streak(entries: readonly Entry[], practiceId: PracticeId, today: LocalDate): number {
	const counts = countsByDay(entries, practiceId)
	let day = counts.has(today) ? today : addDays(today, -1)
	let n = 0
	while (counts.has(day)) {
		n++
		day = addDays(day, -1)
	}
	return n
}

export interface RoutineDay {
	readonly routine: Routine
	readonly done: number
	readonly target: number
}

/** How far each Routine current on `day` is, such as Shambhavi 1 of 2. */
export function routinesOnDay(entries: readonly Entry[], routines: readonly Routine[], day: LocalDate): RoutineDay[] {
	const counts = new Map<PracticeId, number>()
	for (const e of entries) {
		if (localDate(e.performedAt) === day) counts.set(e.practiceId, (counts.get(e.practiceId) ?? 0) + 1)
	}
	return routines
		.filter((r) => isCurrentOn(r, day))
		.map((routine) => ({ routine, done: counts.get(routine.practiceId) ?? 0, target: routine.timesPerDay }))
}

export interface HeatmapCell {
	readonly day: LocalDate
	/** Share of the Routines current that day that were met, 0 to 1. Null when no Routine was current. */
	readonly routineShare: number | null
	readonly entryCount: number
}

/** One cell per day from `from` to `to`, inclusive. */
export function heatmap(entries: readonly Entry[], routines: readonly Routine[], from: LocalDate, to: LocalDate): HeatmapCell[] {
	const byDay = new Map<LocalDate, Entry[]>()
	for (const e of entries) {
		const day = localDate(e.performedAt)
		const list = byDay.get(day)
		if (list) list.push(e)
		else byDay.set(day, [e])
	}
	const cells: HeatmapCell[] = []
	for (let n = dayNumber(from); n <= dayNumber(to); n++) {
		const day = fromDayNumber(n)
		const dayEntries = byDay.get(day) ?? []
		const progress = routinesOnDay(dayEntries, routines, day)
		const met = progress.filter((p) => p.done >= p.target).length
		cells.push({
			day,
			routineShare: progress.length === 0 ? null : met / progress.length,
			entryCount: dayEntries.length,
		})
	}
	return cells
}

export interface PeriodTotal {
	/** ISO week such as `2026-W50`, or month such as `2026-12`. */
	readonly period: string
	readonly practiceId: PracticeId
	readonly entries: number
	/**
	 * Sum of each count measure, except a per-Posture hold time such as Yogasanas seconds.
	 * Done measures count how many Entries had them done.
	 */
	readonly sums: Readonly<Record<MeasureKey, number>>
	/** Total minutes for Practices measured in time. Yogasanas is postures x seconds / 60. */
	readonly minutes: number | null
}

export function totals(entries: readonly Entry[], catalog: Catalog, by: 'week' | 'month'): PeriodTotal[] {
	// The summed measures of each Practice. An Entry counts only its own Practice's measures,
	// so a value under another Practice's MeasureKey stays in the Revision but adds to no total.
	const kinds = new Map<PracticeId, Map<MeasureKey, MeasureDef['kind']>>()
	const practiceMap = new Map<PracticeId, PracticeDef>()
	const order = new Map<PracticeId, number>()
	// A hold time per Posture is the same in every Entry, so it never adds up. `minutes` counts it.
	const summed = (m: MeasureDef) => !(m.kind === 'count' && m.multiplies)
	catalog.practices.forEach((p, i) => {
		order.set(p.id, i)
		practiceMap.set(p.id, p)
		const own = new Map<MeasureKey, MeasureDef['kind']>()
		for (const m of p.measures) if (summed(m)) own.set(measureKey(p.id, m.id), m.kind)
		for (const s of p.steps) for (const m of s.measures) if (summed(m)) own.set(measureKey(p.id, m.id, s.id), m.kind)
		kinds.set(p.id, own)
	})

	interface Group {
		period: string
		practiceId: PracticeId
		entries: number
		sums: Record<MeasureKey, number>
		minutes: number | null
	}
	const groups = new Map<string, Group>()
	for (const e of entries) {
		const day = localDate(e.performedAt)
		const period = by === 'week' ? isoWeek(day) : day.slice(0, 7)
		const id = `${period} ${e.practiceId}`
		let g = groups.get(id)
		if (!g) {
			g = { period, practiceId: e.practiceId, entries: 0, sums: {}, minutes: null }
			groups.set(id, g)
		}
		g.entries++
		const own = kinds.get(e.practiceId)
		for (const [key, value] of Object.entries(e.values) as [MeasureKey, number][]) {
			const kind = own?.get(key)
			if (kind === 'count') g.sums[key] = (g.sums[key] ?? 0) + value
			else if (kind === 'done') g.sums[key] = (g.sums[key] ?? 0) + (value !== 0 ? 1 : 0)
		}
		const p = practiceMap.get(e.practiceId)
		const minutes = p ? entryMinutesForPractice(e.values, p) : null
		if (minutes !== null) g.minutes = (g.minutes ?? 0) + minutes
	}

	const rank = (id: PracticeId) => order.get(id) ?? Number.MAX_SAFE_INTEGER
	return [...groups.values()].sort((a, b) => {
		if (a.period !== b.period) return a.period < b.period ? -1 : 1
		const diff = rank(a.practiceId) - rank(b.practiceId)
		if (diff !== 0) return diff
		return a.practiceId < b.practiceId ? -1 : a.practiceId > b.practiceId ? 1 : 0
	})
}

export interface MandalaProgress {
	/** Day of the current attempt, 1-based, counted from `attemptStart`. 0 before it starts. */
	readonly day: number
	readonly days: number
	/** Days met in the current attempt. */
	readonly met: number
	readonly attemptStart: LocalDate
	/** How many times the Mandala restarted after 5 missed days in a row. */
	readonly restarts: number
	readonly complete: boolean
}

const MISSES_TO_RESTART = 5

/**
 * A day is met when it has at least `routine.timesPerDay` Entries of the Practice.
 * 5 missed days in a row restart the Mandala on the next day.
 * Null when the Routine has no Mandala.
 */
export function mandalaProgress(entries: readonly Entry[], routine: Routine, today: LocalDate): MandalaProgress | null {
	const mandala = routine.mandala
	if (!mandala) return null
	const counts = countsByDay(entries, routine.practiceId)
	const todayDay = dayNumber(today)
	const last = routine.until !== undefined ? Math.min(todayDay, dayNumber(routine.until)) : todayDay
	let attemptStart = dayNumber(mandala.startDate)
	let met = 0
	let missedInRow = 0
	let restarts = 0
	for (let n = attemptStart; n <= last && met < mandala.days; n++) {
		if ((counts.get(fromDayNumber(n)) ?? 0) >= routine.timesPerDay) {
			met++
			missedInRow = 0
		} else if (n < todayDay) {
			missedInRow++
			if (missedInRow === MISSES_TO_RESTART) {
				restarts++
				attemptStart = n + 1
				met = 0
				missedInRow = 0
			}
		}
	}
	return {
		day: Math.max(0, last - attemptStart + 1),
		days: mandala.days,
		met,
		attemptStart: fromDayNumber(attemptStart),
		restarts,
		complete: met >= mandala.days,
	}
}

const SURYA_SHAKTI = 'surya-shakti' as PracticeId
const SURYA_KRIYA = 'surya-kriya' as PracticeId
const SLOW_CYCLES = 'surya-shakti/slow/cycles' as MeasureKey
const FAST_CYCLES = 'surya-shakti/fast/cycles' as MeasureKey
const SURYA_KRIYA_CYCLES = 'surya-kriya/cycles' as MeasureKey
const WARMUP_SLOW_CYCLES = 3

/**
 * The Warm-up warning, or null. Warns when a Surya Shakti draft has fast Cycles,
 * fewer than 3 slow Cycles, and no Surya Kriya Entry of at least 1 Cycle earlier the same day.
 * A measure that was not recorded counts as 0.
 */
export function warmupWarning(draft: EntryDraft, entries: readonly Entry[], locale: Locale = 'en'): string | null {
	if (draft.practiceId !== SURYA_SHAKTI) return null
	const fast = draft.values[FAST_CYCLES] ?? 0
	const slow = draft.values[SLOW_CYCLES] ?? 0
	if (fast <= 0 || slow >= WARMUP_SLOW_CYCLES) return null
	const day = localDate(draft.performedAt)
	const at = instant(draft.performedAt)
	const warmedUp = entries.some(
		(e) =>
			e.practiceId === SURYA_KRIYA &&
			(e.values[SURYA_KRIYA_CYCLES] ?? 0) >= 1 &&
			localDate(e.performedAt) === day &&
			instant(e.performedAt) <= at,
	)
	if (warmedUp) return null
	return getMessages(locale).entryForm.warmupWarning(WARMUP_SLOW_CYCLES)
}
