// Incremental in-memory index over the Log.
// Built once at boot, then updated in O(1) per added Revision without rescanning the Log.
import { entryMinutesForPractice } from './catalog'
import { beats, instant, isoWeek, localDate } from './entries'
import { measureKey } from './ids'
import { isCurrentOn } from './routines'
import type { HeatmapCell, MandalaProgress, PeriodTotal, RoutineDay } from './stats'
import type {
	Catalog,
	Entry,
	EntryDraft,
	EntryId,
	LocalDate,
	MeasureDef,
	MeasureKey,
	PracticeDef,
	PracticeId,
	Revision,
	RevisionId,
	Routine,
	UtcDateTime,
} from './types'
import { formatDay, summarizeEntry } from '../app/format'
import { displayPracticeNameById, getMessages, type Locale } from '../i18n/index'
import { conflictsForEntry, type Conflict, type DuplicatePair } from '../log/merge'

const DAY_MS = 86_400_000
const DUPLICATE_WINDOW_MS = 30 * 60 * 1000
const MISSES_TO_RESTART = 5

const SURYA_SHAKTI = 'surya-shakti' as PracticeId
const SURYA_KRIYA = 'surya-kriya' as PracticeId
const SLOW_CYCLES = 'surya-shakti/slow/cycles' as MeasureKey
const FAST_CYCLES = 'surya-shakti/fast/cycles' as MeasureKey
const SURYA_KRIYA_CYCLES = 'surya-kriya/cycles' as MeasureKey
const WARMUP_SLOW_CYCLES = 3

const EMPTY_ENTRIES: readonly Entry[] = []

export interface HistoryPageOptions {
	/** Omit (or pass undefined) for all Practices; avoids colliding with a Practice whose ID is `all`. */
	readonly practiceId?: PracticeId
	readonly query?: string
	readonly day?: LocalDate | null
	readonly limit?: number
	readonly locale?: Locale
}

export interface HistoryDayGroup {
	readonly day: LocalDate
	readonly entries: readonly Entry[]
}

export interface HistoryPage {
	readonly days: readonly HistoryDayGroup[]
	readonly totalMatches: number
	readonly shownCount: number
	readonly hasMore: boolean
}

interface PracticeMeta {
	readonly order: number
	readonly def: PracticeDef
	readonly summedKinds: Map<MeasureKey, MeasureDef['kind']>
}

interface MutablePeriodTotal {
	readonly period: string
	readonly practiceId: PracticeId
	entries: number
	sums: Record<MeasureKey, number>
	minutes: number | null
}

function compareStrings(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0
}

function pairKey(a: EntryId, b: EntryId): string {
	return a < b ? `${a} ${b}` : `${b} ${a}`
}

function dayNumber(day: LocalDate): number {
	const y = Number(day.slice(0, 4))
	const m = Number(day.slice(5, 7))
	const d = Number(day.slice(8, 10))
	return Date.UTC(y, m - 1, d) / DAY_MS
}

function fromDayNumber(n: number): LocalDate {
	return new Date(n * DAY_MS).toISOString().slice(0, 10) as LocalDate
}

function addDaysLocal(day: LocalDate, n: number): LocalDate {
	return fromDayNumber(dayNumber(day) + n)
}

function mondayOfIsoWeek(weekStr: string): LocalDate | null {
	const m = /^(\d{4})-W(\d{2})$/.exec(weekStr)
	if (!m) return null
	const year = Number(m[1])
	const week = Number(m[2])
	const jan4 = new Date(Date.UTC(year, 0, 4))
	const jan4Weekday = jan4.getUTCDay() || 7
	const week1MondayDay = Math.round(jan4.getTime() / DAY_MS) - (jan4Weekday - 1)
	return fromDayNumber(week1MondayDay + (week - 1) * 7)
}

function daysOfMonth(monthStr: string): LocalDate[] {
	const year = Number(monthStr.slice(0, 4))
	const month = Number(monthStr.slice(5, 7))
	const count = new Date(Date.UTC(year, month, 0)).getUTCDate()
	const out: LocalDate[] = []
	for (let d = 1; d <= count; d++) {
		out.push(`${monthStr}-${String(d).padStart(2, '0')}` as LocalDate)
	}
	return out
}

function buildCatalogLookup(catalog: Catalog): Map<PracticeId, PracticeMeta> {
	const map = new Map<PracticeId, PracticeMeta>()
	const summed = (m: MeasureDef) => !(m.kind === 'count' && m.multiplies)
	catalog.practices.forEach((p, order) => {
		const summedKinds = new Map<MeasureKey, MeasureDef['kind']>()
		for (const m of p.measures) if (summed(m)) summedKinds.set(measureKey(p.id, m.id), m.kind)
		for (const s of p.steps) {
			for (const m of s.measures) if (summed(m)) summedKinds.set(measureKey(p.id, m.id, s.id), m.kind)
		}
		map.set(p.id, { order, def: p, summedKinds })
	})
	return map
}

function binaryInsertDesc(arr: LocalDate[], day: LocalDate): void {
	let lo = 0
	let hi = arr.length
	while (lo < hi) {
		const mid = (lo + hi) >>> 1
		if (arr[mid]! > day) lo = mid + 1
		else hi = mid
	}
	if (arr[lo] !== day) arr.splice(lo, 0, day)
}

function binaryRemoveDesc(arr: LocalDate[], day: LocalDate): void {
	let lo = 0
	let hi = arr.length - 1
	while (lo <= hi) {
		const mid = (lo + hi) >>> 1
		const cur = arr[mid]!
		if (cur === day) {
			arr.splice(mid, 1)
			return
		}
		if (cur > day) lo = mid + 1
		else hi = mid - 1
	}
}

export class LogIndex {
	private _version = 0
	private _catalog: Catalog
	private catalogLookup: Map<PracticeId, PracticeMeta>
	private readonly _revisions: Revision[] = []
	private readonly revisionsById = new Map<RevisionId, Revision>()
	private readonly historyByEntry = new Map<EntryId, Revision[]>()
	private readonly earliestByEntry = new Map<EntryId, Revision>()
	private readonly _winners = new Map<EntryId, Revision>()
	private readonly instantByEntry = new Map<EntryId, number>()
	private _liveCount = 0

	// Per-day buckets (each day's entries sorted newest-first by instant).
	private readonly byDay = new Map<LocalDate, Entry[]>()
	// Active days in descending order (newest first).
	private readonly sortedDays: LocalDate[] = []
	// Per-practice day counts keyed by integer UTC dayNumber for zero-allocation O(streak)/O(mandala) queries.
	private readonly practiceDayCounts = new Map<PracticeId, Map<number, number>>()
	private readonly practiceLiveCounts = new Map<PracticeId, number>()

	// Duplicate detection structures.
	private readonly answeredPairs = new Set<string>()
	private readonly utcBuckets = new Map<number, Map<EntryId, Entry>>()
	private readonly duplicatesByPairKey = new Map<string, DuplicatePair>()
	private readonly duplicateKeysByEntry = new Map<EntryId, Set<string>>()
	private _duplicatesCache: readonly DuplicatePair[] | null = null

	// Conflict detection structures (recomputed only for touched entryIds).
	private readonly conflictsByEntry = new Map<EntryId, Conflict[]>()
	private _conflictsCache: readonly Conflict[] | null = null
	private _openConflictsCache: readonly Conflict[] | null = null

	// Lazily materialized sorted array of all live entries (avoided by indexed hot paths).
	private _currentEntriesCache: readonly Entry[] | null = null

	// Lazy-built, incrementally updated period rollups.
	private weekTotals: Map<string, MutablePeriodTotal> | null = null
	private monthTotals: Map<string, MutablePeriodTotal> | null = null
	private weekTotalsSorted: readonly PeriodTotal[] | null = null
	private monthTotalsSorted: readonly PeriodTotal[] | null = null

	constructor(revisions: readonly Revision[], catalog: Catalog) {
		this._catalog = catalog
		this.catalogLookup = buildCatalogLookup(catalog)
		this.bulkLoad(revisions)
	}

	get version(): number {
		return this._version
	}

	get catalog(): Catalog {
		return this._catalog
	}

	get revisions(): readonly Revision[] {
		return this._revisions
	}

	get revisionCount(): number {
		return this._revisions.length
	}

	get liveCount(): number {
		return this._liveCount
	}

	get dayCount(): number {
		return this.sortedDays.length
	}

	get days(): readonly LocalDate[] {
		return this.sortedDays
	}

	get winners(): ReadonlyMap<EntryId, Revision> {
		return this._winners
	}

	get currentEntries(): readonly Entry[] {
		if (!this._currentEntriesCache) {
			const keyed: { readonly entry: Entry; readonly ms: number }[] = []
			for (const r of this._winners.values()) {
				if (!r.deleted) {
					keyed.push({ entry: r as Entry, ms: this.instantByEntry.get(r.entryId) ?? instant(r.performedAt) })
				}
			}
			keyed.sort((a, b) => a.ms - b.ms)
			this._currentEntriesCache = keyed.map((x) => x.entry)
		}
		return this._currentEntriesCache
	}

	get conflicts(): readonly Conflict[] {
		if (!this._conflictsCache) {
			const out: Conflict[] = []
			for (const list of this.conflictsByEntry.values()) {
				for (const c of list) out.push(c)
			}
			out.sort((a, b) => compareStrings(a.entryId, b.entryId) || compareStrings(a.parentRevisionId ?? '', b.parentRevisionId ?? ''))
			this._conflictsCache = out
		}
		return this._conflictsCache
	}

	get openConflicts(): readonly Conflict[] {
		if (!this._openConflictsCache) {
			this._openConflictsCache = this.conflicts.filter((c) => c.losing.length > 0)
		}
		return this._openConflictsCache
	}

	get duplicates(): readonly DuplicatePair[] {
		if (!this._duplicatesCache) {
			const out = [...this.duplicatesByPairKey.values()]
			out.sort((x, y) => {
				const xa = this.instantByEntry.get(x.a.entryId) ?? instant(x.a.performedAt)
				const ya = this.instantByEntry.get(y.a.entryId) ?? instant(y.a.performedAt)
				if (xa !== ya) return xa - ya
				const aId = compareStrings(x.a.entryId, y.a.entryId)
				if (aId !== 0) return aId
				const xb = this.instantByEntry.get(x.b.entryId) ?? instant(x.b.performedAt)
				const yb = this.instantByEntry.get(y.b.entryId) ?? instant(y.b.performedAt)
				if (xb !== yb) return xb - yb
				return compareStrings(x.b.entryId, y.b.entryId)
			})
			this._duplicatesCache = out
		}
		return this._duplicatesCache
	}

	/** Replaces the Catalog metadata used for minutes/totals rollups without rescanning Revisions. */
	setCatalog(catalog: Catalog): void {
		if (this._catalog === catalog) return
		this._catalog = catalog
		this.catalogLookup = buildCatalogLookup(catalog)
		this.weekTotals = null
		this.monthTotals = null
		this.weekTotalsSorted = null
		this.monthTotalsSorted = null
		this._version++
	}

	/** Returns a shallow copy of all Revisions for one Entry in O(1). */
	history(entryId: EntryId): Revision[] {
		const list = this.historyByEntry.get(entryId)
		return list ? [...list] : []
	}

	/** Device name of the Entry's earliest Revision, in O(1). */
	firstDevice(entryId: EntryId): string | undefined {
		const hist = this.historyByEntry.get(entryId)
		if (hist) {
			const root = hist.find((r) => r.parentRevisionId === null)
			if (root) return root.device
		}
		return this.earliestByEntry.get(entryId)?.device
	}

	/** Live Entries on `day`, sorted newest-first, in O(1). */
	dayEntries(day: LocalDate): readonly Entry[] {
		return this.byDay.get(day) ?? EMPTY_ENTRIES
	}

	/** Total timed minutes on `day`, or null when no Entry on that day records time. */
	dayTotalMinutes(day: LocalDate): number | null {
		const entries = this.byDay.get(day)
		if (!entries || entries.length === 0) return null
		let total: number | null = null
		for (const e of entries) {
			const meta = this.catalogLookup.get(e.practiceId)
			if (!meta) continue
			const min = entryMinutesForPractice(e.values, meta.def)
			if (min !== null) total = (total ?? 0) + min
		}
		return total
	}

	/** Number of live Entries of `practiceId` on `day`, in O(1). */
	dayCountForPractice(practiceId: PracticeId, day: LocalDate): number {
		return this.practiceDayCounts.get(practiceId)?.get(dayNumber(day)) ?? 0
	}

	/** Total number of live Entries of `practiceId`, in O(1). */
	practiceCount(practiceId: PracticeId): number {
		return this.practiceLiveCounts.get(practiceId) ?? 0
	}

	/** Set of PracticeIds that have at least one live Entry, in O(distinct practices). */
	usedPracticeIds(): Set<PracticeId> {
		const out = new Set<PracticeId>()
		for (const [id, count] of this.practiceLiveCounts) {
			if (count > 0) out.add(id)
		}
		return out
	}

	/** Routine progress on `day` in O(routines.length). */
	routinesOnDay(routines: readonly Routine[], day: LocalDate): RoutineDay[] {
		const dayNum = dayNumber(day)
		const out: RoutineDay[] = []
		for (const routine of routines) {
			if (!isCurrentOn(routine, day)) continue
			out.push({
				routine,
				done: this.practiceDayCounts.get(routine.practiceId)?.get(dayNum) ?? 0,
				target: routine.timesPerDay,
			})
		}
		return out
	}

	/** Consecutive days with at least one Entry of `practiceId`, in O(streak length) with zero allocations. */
	streak(practiceId: PracticeId, todayDay: LocalDate): number {
		const counts = this.practiceDayCounts.get(practiceId)
		if (!counts || counts.size === 0) return 0
		const todayNum = dayNumber(todayDay)
		let cur = counts.has(todayNum) ? todayNum : todayNum - 1
		let n = 0
		while (counts.has(cur)) {
			n++
			cur--
		}
		return n
	}

	/** Mandala progress for `routine` as of `todayDay`, in O(mandala span) with zero per-day allocations. */
	mandalaProgress(routine: Routine, todayDay: LocalDate): MandalaProgress | null {
		const mandala = routine.mandala
		if (!mandala) return null
		const counts = this.practiceDayCounts.get(routine.practiceId)
		const todayNum = dayNumber(todayDay)
		const last = routine.until !== undefined ? Math.min(todayNum, dayNumber(routine.until)) : todayNum
		let attemptStart = dayNumber(mandala.startDate)
		let met = 0
		let missedInRow = 0
		let restarts = 0
		for (let n = attemptStart; n <= last && met < mandala.days; n++) {
			if ((counts?.get(n) ?? 0) >= routine.timesPerDay) {
				met++
				missedInRow = 0
			} else if (n < todayNum) {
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

	/** Heatmap cells from `from` through `to` inclusive, in O(days in range * routines). */
	heatmap(routines: readonly Routine[], from: LocalDate, to: LocalDate): HeatmapCell[] {
		const cells: HeatmapCell[] = []
		const start = dayNumber(from)
		const end = dayNumber(to)
		for (let n = start; n <= end; n++) {
			const day = fromDayNumber(n)
			const dayEntries = this.byDay.get(day)
			const entryCount = dayEntries ? dayEntries.length : 0
			let currentRoutines = 0
			let met = 0
			for (const r of routines) {
				if (!isCurrentOn(r, day)) continue
				currentRoutines++
				if ((this.practiceDayCounts.get(r.practiceId)?.get(n) ?? 0) >= r.timesPerDay) met++
			}
			cells.push({
				day,
				routineShare: currentRoutines === 0 ? null : met / currentRoutines,
				entryCount,
			})
		}
		return cells
	}

	/** Warm-up warning for a Surya Shakti draft, checking only Entries on the same day. */
	warmupWarning(draft: EntryDraft, locale: Locale = 'en', excludeEntryId?: EntryId): string | null {
		if (draft.practiceId !== SURYA_SHAKTI) return null
		const fast = draft.values[FAST_CYCLES] ?? 0
		const slow = draft.values[SLOW_CYCLES] ?? 0
		if (fast <= 0 || slow >= WARMUP_SLOW_CYCLES) return null
		const day = localDate(draft.performedAt)
		const at = instant(draft.performedAt)
		const entries = this.byDay.get(day)
		if (entries) {
			for (const e of entries) {
				if (excludeEntryId && e.entryId === excludeEntryId) continue
				if (
					e.practiceId === SURYA_KRIYA &&
					(e.values[SURYA_KRIYA_CYCLES] ?? 0) >= 1 &&
					(this.instantByEntry.get(e.entryId) ?? instant(e.performedAt)) <= at
				) {
					return null
				}
			}
		}
		return getMessages(locale).entryForm.warmupWarning(WARMUP_SLOW_CYCLES)
	}

	/** Pre-aggregated weekly or monthly totals, built lazily on first call and updated incrementally. */
	totals(by: 'week' | 'month'): readonly PeriodTotal[] {
		if (by === 'week') {
			if (!this.weekTotals) this.weekTotals = this.buildTotalsMap('week')
			if (!this.weekTotalsSorted) this.weekTotalsSorted = this.sortTotalsMap(this.weekTotals)
			return this.weekTotalsSorted
		}
		if (!this.monthTotals) this.monthTotals = this.buildTotalsMap('month')
		if (!this.monthTotalsSorted) this.monthTotalsSorted = this.sortTotalsMap(this.monthTotals)
		return this.monthTotalsSorted
	}

	/**
	 * Paginated History query. When unfiltered, runs in O(limit).
	 * When filtered by `practiceId`, walks only days containing that Practice and stops at `limit`.
	 * When filtered by text `query`, scans newest-first and stops collecting at `limit` while counting matches.
	 */
	historyPage(options: HistoryPageOptions = {}): HistoryPage {
		const practiceId = options.practiceId
		const needle = (options.query ?? '').trim().toLowerCase()
		const limit = Math.max(1, options.limit ?? 50)
		const locale = options.locale ?? 'en'

		// Single-day filter fast path.
		if (options.day) {
			const allOnDay = this.byDay.get(options.day) ?? EMPTY_ENTRIES
			const matched = this.filterDayEntries(options.day, allOnDay, practiceId, needle, locale)
			const shown = matched.slice(0, limit)
			return {
				days: shown.length > 0 ? [{ day: options.day, entries: shown }] : [],
				totalMatches: matched.length,
				shownCount: shown.length,
				hasMore: shown.length < matched.length,
			}
		}

		// Fast path: no text search query.
		if (!needle) {
			const totalMatches = practiceId === undefined ? this._liveCount : this.practiceCount(practiceId)
			if (totalMatches === 0) return { days: [], totalMatches: 0, shownCount: 0, hasMore: false }
			const practiceDays = practiceId === undefined ? null : this.practiceDayCounts.get(practiceId)
			const days: HistoryDayGroup[] = []
			let shownCount = 0
			for (const day of this.sortedDays) {
				if (shownCount >= limit) break
				if (practiceDays && !practiceDays.has(dayNumber(day))) continue
				const list = this.byDay.get(day)
				if (!list || list.length === 0) continue
				const matched = practiceId === undefined ? list : list.filter((e) => e.practiceId === practiceId)
				if (matched.length === 0) continue
				const remaining = limit - shownCount
				const slice = matched.length <= remaining ? matched : matched.slice(0, remaining)
				days.push({ day, entries: slice })
				shownCount += slice.length
			}
			return { days, totalMatches, shownCount, hasMore: shownCount < totalMatches }
		}

		// Text search path: cache lowercase practice names once per call.
		const nameCache = new Map<PracticeId, string>()
		const practiceNameLower = (id: PracticeId): string => {
			let cached = nameCache.get(id)
			if (cached === undefined) {
				cached = displayPracticeNameById(this._catalog, id, locale).toLowerCase()
				nameCache.set(id, cached)
			}
			return cached
		}

		const practiceDays = practiceId === undefined ? null : this.practiceDayCounts.get(practiceId)
		const days: HistoryDayGroup[] = []
		let totalMatches = 0
		let shownCount = 0
		for (const day of this.sortedDays) {
			if (practiceDays && !practiceDays.has(dayNumber(day))) continue
			const list = this.byDay.get(day)
			if (!list || list.length === 0) continue
			const dayMatchesNeedle = formatDay(day, locale).toLowerCase().includes(needle)
			let group: Entry[] | null = null
			for (const e of list) {
				if (practiceId !== undefined && e.practiceId !== practiceId) continue
				const hit =
					dayMatchesNeedle ||
					practiceNameLower(e.practiceId).includes(needle) ||
					(e.note !== '' && e.note.toLowerCase().includes(needle)) ||
					summarizeEntry(this._catalog, e.practiceId, e.values, locale).toLowerCase().includes(needle)
				if (!hit) continue
				totalMatches++
				if (shownCount < limit) {
					if (!group) group = []
					group.push(e)
					shownCount++
				}
			}
			if (group) days.push({ day, entries: group })
		}
		return { days, totalMatches, shownCount, hasMore: shownCount < totalMatches }
	}

	/** Live Entries in chronological instant order, optionally bounded to `[from, to]` inclusive. */
	entriesInDateRange(from?: LocalDate, to?: LocalDate): Entry[] {
		const out: Entry[] = []
		for (let i = this.sortedDays.length - 1; i >= 0; i--) {
			const day = this.sortedDays[i]!
			if (from && day < from) continue
			if (to && day > to) break
			const list = this.byDay.get(day)
			if (!list) continue
			for (let j = list.length - 1; j >= 0; j--) {
				out.push(list[j]!)
			}
		}
		out.sort((a, b) => {
			const ia = this.instantByEntry.get(a.entryId) ?? instant(a.performedAt)
			const ib = this.instantByEntry.get(b.entryId) ?? instant(b.performedAt)
			return ia !== ib ? ia - ib : compareStrings(a.entryId, b.entryId)
		})
		return out
	}

	/** Revisions written strictly after `since`, for delta sync exports. */
	revisionsSince(since: UtcDateTime): Revision[] {
		const out: Revision[] = []
		for (const r of this._revisions) {
			if (r.recordedAt > since) out.push(r)
		}
		return out
	}

	/** Count of Revisions written strictly after `since`, without allocating an array. */
	countRevisionsSince(since: UtcDateTime): number {
		let count = 0
		for (const r of this._revisions) {
			if (r.recordedAt > since) count++
		}
		return count
	}

	/** Incrementally applies new Revisions in O(|added|). Skips already-present revisionIds. */
	applyRevisions(added: readonly Revision[]): number {
		if (added.length === 0) return 0
		const touched = new Set<EntryId>()
		let inserted = 0
		for (const r of added) {
			if (this.revisionsById.has(r.revisionId)) continue
			this.revisionsById.set(r.revisionId, r)
			this._revisions.push(r)
			inserted++

			const hist = this.historyByEntry.get(r.entryId)
			if (hist) hist.push(r)
			else this.historyByEntry.set(r.entryId, [r])

			const earliest = this.earliestByEntry.get(r.entryId)
			if (!earliest || beats(earliest, r)) this.earliestByEntry.set(r.entryId, r)

			if (r.pairedWith !== null) {
				this.answeredPairs.add(pairKey(r.entryId, r.pairedWith))
				// Partner's duplicate pairs may now be answered.
				touched.add(r.pairedWith)
			}
			touched.add(r.entryId)
		}
		if (inserted === 0) return 0

		const dirtyWeekBuckets = new Set<string>()
		const dirtyMonthBuckets = new Set<string>()

		for (const entryId of touched) {
			const hist = this.historyByEntry.get(entryId)
			if (!hist || hist.length === 0) continue

			const prevWinner = this._winners.get(entryId)
			let nextWinner = hist[0]!
			for (let i = 1; i < hist.length; i++) {
				const candidate = hist[i]!
				if (beats(candidate, nextWinner)) nextWinner = candidate
			}

			const prevLive = prevWinner && !prevWinner.deleted ? (prevWinner as Entry) : null
			const nextLive = !nextWinner.deleted ? (nextWinner as Entry) : null

			this._winners.set(entryId, nextWinner)

			if (prevLive) {
				this.removeLiveFromStructures(prevLive)
				if (this.weekTotals || this.monthTotals) {
					const oldDay = localDate(prevLive.performedAt)
					if (this.weekTotals) dirtyWeekBuckets.add(`${isoWeek(oldDay)} ${prevLive.practiceId}`)
					if (this.monthTotals) dirtyMonthBuckets.add(`${oldDay.slice(0, 7)} ${prevLive.practiceId}`)
				}
			}

			if (nextLive) {
				const ms = instant(nextLive.performedAt)
				this.instantByEntry.set(entryId, ms)
				this.addLiveToStructures(nextLive, ms)
				if (!prevLive) {
					// Fast O(1) append path when creating a brand-new live Entry.
					if (this.weekTotals) this.addEntryToTotals(this.weekTotals, nextLive, 'week')
					if (this.monthTotals) this.addEntryToTotals(this.monthTotals, nextLive, 'month')
				} else {
					const newDay = localDate(nextLive.performedAt)
					if (this.weekTotals) dirtyWeekBuckets.add(`${isoWeek(newDay)} ${nextLive.practiceId}`)
					if (this.monthTotals) dirtyMonthBuckets.add(`${newDay.slice(0, 7)} ${nextLive.practiceId}`)
				}
			} else {
				this.instantByEntry.delete(entryId)
			}

			// Recompute conflicts for this entry only.
			const entryConflicts = conflictsForEntry(entryId, hist)
			if (entryConflicts.length > 0) this.conflictsByEntry.set(entryId, entryConflicts)
			else this.conflictsByEntry.delete(entryId)
		}

		// Recompute duplicate pairs only for touched entries after all winners and UTC buckets are updated.
		for (const entryId of touched) {
			this.refreshDuplicatesForEntry(entryId)
		}

		// Recompute any week/month buckets touched by edits or deletes (zero float drift).
		if (this.weekTotals && dirtyWeekBuckets.size > 0) {
			for (const id of dirtyWeekBuckets) this.recomputeTotalsBucket(this.weekTotals, id, 'week')
		}
		if (this.monthTotals && dirtyMonthBuckets.size > 0) {
			for (const id of dirtyMonthBuckets) this.recomputeTotalsBucket(this.monthTotals, id, 'month')
		}

		if (this.weekTotals) this.weekTotalsSorted = null
		if (this.monthTotals) this.monthTotalsSorted = null
		this._conflictsCache = null
		this._openConflictsCache = null
		this._duplicatesCache = null
		this._currentEntriesCache = null
		this._version++
		return inserted
	}

	// ---- Internal helpers ----

	private bulkLoad(revisions: readonly Revision[]): void {
		for (const r of revisions) {
			if (this.revisionsById.has(r.revisionId)) continue
			this.revisionsById.set(r.revisionId, r)
			this._revisions.push(r)

			const hist = this.historyByEntry.get(r.entryId)
			if (hist) hist.push(r)
			else this.historyByEntry.set(r.entryId, [r])

			const earliest = this.earliestByEntry.get(r.entryId)
			if (!earliest || beats(earliest, r)) this.earliestByEntry.set(r.entryId, r)

			const cur = this._winners.get(r.entryId)
			if (!cur || beats(r, cur)) this._winners.set(r.entryId, r)

			if (r.pairedWith !== null) this.answeredPairs.add(pairKey(r.entryId, r.pairedWith))
		}

		// Populate day buckets, practice counts, and UTC buckets for all live winners.
		for (const r of this._winners.values()) {
			if (r.deleted) continue
			const e = r as Entry
			const ms = instant(e.performedAt)
			this.instantByEntry.set(e.entryId, ms)
			this._liveCount++

			const day = localDate(e.performedAt)
			const dayList = this.byDay.get(day)
			if (dayList) dayList.push(e)
			else {
				this.byDay.set(day, [e])
				this.sortedDays.push(day)
			}

			let pDays = this.practiceDayCounts.get(e.practiceId)
			if (!pDays) {
				pDays = new Map()
				this.practiceDayCounts.set(e.practiceId, pDays)
			}
			const dayNum = dayNumber(day)
			pDays.set(dayNum, (pDays.get(dayNum) ?? 0) + 1)
			this.practiceLiveCounts.set(e.practiceId, (this.practiceLiveCounts.get(e.practiceId) ?? 0) + 1)

			const bucketKey = Math.floor(ms / DUPLICATE_WINDOW_MS)
			let bucket = this.utcBuckets.get(bucketKey)
			if (!bucket) {
				bucket = new Map()
				this.utcBuckets.set(bucketKey, bucket)
			}
			bucket.set(e.entryId, e)
		}

		// Sort active days descending, and each day's entries newest-first (deterministic tie-break).
		this.sortedDays.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
		for (const list of this.byDay.values()) {
			if (list.length > 1) {
				list.sort((a, b) => this.compareDayEntryDesc(a, b))
			}
		}

		// Compute conflicts only for Entries with >= 2 Revisions.
		for (const [entryId, hist] of this.historyByEntry) {
			if (hist.length < 2) continue
			const list = conflictsForEntry(entryId, hist)
			if (list.length > 0) this.conflictsByEntry.set(entryId, list)
		}

		// Compute duplicates across UTC buckets in O(N).
		for (const [bucketKey, bucket] of this.utcBuckets) {
			const items = [...bucket.values()]
			for (let i = 0; i < items.length; i++) {
				const a = items[i]!
				for (let j = i + 1; j < items.length; j++) {
					this.maybeRecordDuplicate(a, items[j]!)
				}
			}
			const nextBucket = this.utcBuckets.get(bucketKey + 1)
			if (nextBucket) {
				for (const a of items) {
					for (const b of nextBucket.values()) {
						this.maybeRecordDuplicate(a, b)
					}
				}
			}
		}
	}

	private compareDayEntryDesc(a: Entry, b: Entry): number {
		const diff = (this.instantByEntry.get(b.entryId) ?? 0) - (this.instantByEntry.get(a.entryId) ?? 0)
		if (diff !== 0) return diff
		if (a.recordedAt !== b.recordedAt) return a.recordedAt < b.recordedAt ? 1 : -1
		return compareStrings(b.entryId, a.entryId)
	}

	private addLiveToStructures(e: Entry, ms: number): void {
		this._liveCount++
		const day = localDate(e.performedAt)
		let dayList = this.byDay.get(day)
		if (!dayList) {
			dayList = [e]
			this.byDay.set(day, dayList)
			binaryInsertDesc(this.sortedDays, day)
		} else {
			// Insert keeping newest-first deterministic order.
			let idx = dayList.length
			while (idx > 0 && this.compareDayEntryDesc(e, dayList[idx - 1]!) < 0) {
				idx--
			}
			dayList.splice(idx, 0, e)
		}

		let pDays = this.practiceDayCounts.get(e.practiceId)
		if (!pDays) {
			pDays = new Map()
			this.practiceDayCounts.set(e.practiceId, pDays)
		}
		const dayNum = dayNumber(day)
		pDays.set(dayNum, (pDays.get(dayNum) ?? 0) + 1)
		this.practiceLiveCounts.set(e.practiceId, (this.practiceLiveCounts.get(e.practiceId) ?? 0) + 1)

		const bucketKey = Math.floor(ms / DUPLICATE_WINDOW_MS)
		let bucket = this.utcBuckets.get(bucketKey)
		if (!bucket) {
			bucket = new Map()
			this.utcBuckets.set(bucketKey, bucket)
		}
		bucket.set(e.entryId, e)
	}

	private removeLiveFromStructures(e: Entry): void {
		this._liveCount--
		const day = localDate(e.performedAt)
		const dayList = this.byDay.get(day)
		if (dayList) {
			const idx = dayList.findIndex((x) => x.entryId === e.entryId)
			if (idx >= 0) dayList.splice(idx, 1)
			if (dayList.length === 0) {
				this.byDay.delete(day)
				binaryRemoveDesc(this.sortedDays, day)
			}
		}

		const pDays = this.practiceDayCounts.get(e.practiceId)
		if (pDays) {
			const dayNum = dayNumber(day)
			const next = (pDays.get(dayNum) ?? 1) - 1
			if (next <= 0) pDays.delete(dayNum)
			else pDays.set(dayNum, next)
		}
		const pTotal = (this.practiceLiveCounts.get(e.practiceId) ?? 1) - 1
		if (pTotal <= 0) this.practiceLiveCounts.delete(e.practiceId)
		else this.practiceLiveCounts.set(e.practiceId, pTotal)

		const oldMs = this.instantByEntry.get(e.entryId) ?? instant(e.performedAt)
		const bucketKey = Math.floor(oldMs / DUPLICATE_WINDOW_MS)
		const bucket = this.utcBuckets.get(bucketKey)
		if (bucket) {
			bucket.delete(e.entryId)
			if (bucket.size === 0) this.utcBuckets.delete(bucketKey)
		}
	}

	private refreshDuplicatesForEntry(entryId: EntryId): void {
		// Remove all existing pairs involving entryId.
		const existingKeys = this.duplicateKeysByEntry.get(entryId)
		if (existingKeys) {
			for (const key of existingKeys) {
				const pair = this.duplicatesByPairKey.get(key)
				if (pair) {
					const otherId = pair.a.entryId === entryId ? pair.b.entryId : pair.a.entryId
					const otherKeys = this.duplicateKeysByEntry.get(otherId)
					if (otherKeys) {
						otherKeys.delete(key)
						if (otherKeys.size === 0) this.duplicateKeysByEntry.delete(otherId)
					}
					this.duplicatesByPairKey.delete(key)
				}
			}
			this.duplicateKeysByEntry.delete(entryId)
		}

		const winner = this._winners.get(entryId)
		if (!winner || winner.deleted) return
		const entry = winner as Entry
		const ms = this.instantByEntry.get(entryId) ?? instant(entry.performedAt)
		const bucketKey = Math.floor(ms / DUPLICATE_WINDOW_MS)
		for (let b = bucketKey - 1; b <= bucketKey + 1; b++) {
			const bucket = this.utcBuckets.get(b)
			if (!bucket) continue
			for (const other of bucket.values()) {
				if (other.entryId === entryId) continue
				this.maybeRecordDuplicate(entry, other)
			}
		}
	}

	private maybeRecordDuplicate(a: Entry, b: Entry): void {
		if (a.practiceId !== b.practiceId) return
		const msA = this.instantByEntry.get(a.entryId) ?? instant(a.performedAt)
		const msB = this.instantByEntry.get(b.entryId) ?? instant(b.performedAt)
		if (Math.abs(msA - msB) > DUPLICATE_WINDOW_MS) return
		if (this.earliestByEntry.get(a.entryId)?.deviceId === this.earliestByEntry.get(b.entryId)?.deviceId) return
		const key = pairKey(a.entryId, b.entryId)
		if (this.answeredPairs.has(key)) return

		const aFirst = msA < msB || (msA === msB && a.entryId < b.entryId)
		const pair: DuplicatePair = aFirst ? { a, b } : { a: b, b: a }
		this.duplicatesByPairKey.set(key, pair)

		let setA = this.duplicateKeysByEntry.get(a.entryId)
		if (!setA) {
			setA = new Set()
			this.duplicateKeysByEntry.set(a.entryId, setA)
		}
		setA.add(key)

		let setB = this.duplicateKeysByEntry.get(b.entryId)
		if (!setB) {
			setB = new Set()
			this.duplicateKeysByEntry.set(b.entryId, setB)
		}
		setB.add(key)
	}

	private filterDayEntries(day: LocalDate, list: readonly Entry[], practiceId: PracticeId | undefined, needle: string, locale: Locale): Entry[] {
		const dayHit = needle !== '' && formatDay(day, locale).toLowerCase().includes(needle)
		const out: Entry[] = []
		for (const e of list) {
			if (practiceId !== undefined && e.practiceId !== practiceId) continue
			if (needle) {
				const hit =
					dayHit ||
					displayPracticeNameById(this._catalog, e.practiceId, locale).toLowerCase().includes(needle) ||
					(e.note !== '' && e.note.toLowerCase().includes(needle)) ||
					summarizeEntry(this._catalog, e.practiceId, e.values, locale).toLowerCase().includes(needle)
				if (!hit) continue
			}
			out.push(e)
		}
		return out
	}

	private addEntryToTotals(map: Map<string, MutablePeriodTotal>, e: Entry, by: 'week' | 'month'): void {
		const day = localDate(e.performedAt)
		const period = by === 'week' ? isoWeek(day) : day.slice(0, 7)
		const id = `${period} ${e.practiceId}`
		let g = map.get(id)
		if (!g) {
			g = { period, practiceId: e.practiceId, entries: 0, sums: {}, minutes: null }
			map.set(id, g)
		}
		g.entries++
		const meta = this.catalogLookup.get(e.practiceId)
		if (meta) {
			for (const [key, value] of Object.entries(e.values) as [MeasureKey, number][]) {
				const kind = meta.summedKinds.get(key)
				if (kind === 'count') g.sums[key] = (g.sums[key] ?? 0) + value
				else if (kind === 'done') g.sums[key] = (g.sums[key] ?? 0) + (value !== 0 ? 1 : 0)
			}
			const minutes = entryMinutesForPractice(e.values, meta.def)
			if (minutes !== null) g.minutes = (g.minutes ?? 0) + minutes
		}
	}

	private buildTotalsMap(by: 'week' | 'month'): Map<string, MutablePeriodTotal> {
		const map = new Map<string, MutablePeriodTotal>()
		for (const list of this.byDay.values()) {
			for (const e of list) this.addEntryToTotals(map, e, by)
		}
		return map
	}

	private recomputeTotalsBucket(map: Map<string, MutablePeriodTotal>, bucketId: string, by: 'week' | 'month'): void {
		const space = bucketId.indexOf(' ')
		const period = bucketId.slice(0, space)
		const practiceId = bucketId.slice(space + 1) as PracticeId
		map.delete(bucketId)

		let periodDays: LocalDate[]
		if (by === 'week') {
			const mon = mondayOfIsoWeek(period)
			if (!mon) return
			periodDays = []
			for (let i = 0; i < 7; i++) periodDays.push(addDaysLocal(mon, i))
		} else {
			periodDays = daysOfMonth(period)
		}

		for (const day of periodDays) {
			const list = this.byDay.get(day)
			if (!list) continue
			for (const e of list) {
				if (e.practiceId === practiceId) this.addEntryToTotals(map, e, by)
			}
		}
	}

	private sortTotalsMap(map: Map<string, MutablePeriodTotal>): PeriodTotal[] {
		const rank = (id: PracticeId) => this.catalogLookup.get(id)?.order ?? Number.MAX_SAFE_INTEGER
		return [...map.values()]
			.map((g) => ({ period: g.period, practiceId: g.practiceId, entries: g.entries, sums: { ...g.sums }, minutes: g.minutes }))
			.sort((a, b) => {
				if (a.period !== b.period) return a.period < b.period ? -1 : 1
				const diff = rank(a.practiceId) - rank(b.practiceId)
				if (diff !== 0) return diff
				return compareStrings(a.practiceId, b.practiceId)
			})
	}
}

export function buildLogIndex(revisions: readonly Revision[], catalog: Catalog): LogIndex {
	return new LogIndex(revisions, catalog)
}
