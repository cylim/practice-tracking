// Pure UI calculation helpers shared by Web and WeChat Mini Program screens.
import type { HeatmapCell } from '../domain/stats'
import type { Catalog, LocalDate, MeasureKey } from '../domain/types'
import { displayStepName, getMessages, type Locale } from '../i18n/index'
import { addDays, formatDay, resolveMeasure, unitAmount, unitLabel } from './format'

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
