// Routine lifetimes. A Routine counts from `since` through `until`, inclusive, so ending one
// never changes what past days show.
import { newRoutineId } from './ids'
import type { LocalDate, Routine } from './types'

/** True when the Routine counts on `day`: since <= day and, if it has ended, day <= until. */
export const isCurrentOn = (routine: Routine, day: LocalDate): boolean => routine.since <= day && (routine.until === undefined || day <= routine.until)

/**
 * Ends the Routine `id` on `today`, the last day it counts. A Routine that starts after today
 * has counted nothing and cannot end before it starts, so it is removed.
 */
export function endRoutine(routines: readonly Routine[], id: string, today: LocalDate): Routine[] {
	return routines.flatMap((r) => {
		if (r.id !== id) return [r]
		if (r.until !== undefined && r.until <= today) return [r]
		return r.since > today ? [] : [{ ...r, until: today }]
	})
}

/**
 * False while another Routine of the same Practice runs today or later, so turning an ended
 * Routine back on never makes two Routines count the same days.
 */
export function canTurnBackOn(routines: readonly Routine[], id: string, today: LocalDate): boolean {
	const ended = routines.find((r) => r.id === id)
	if (!ended || ended.until === undefined) return false
	return !routines.some((r) => r.id !== id && r.practiceId === ended.practiceId && (r.until === undefined || r.until >= today))
}

/**
 * Turns the ended Routine `id` back on from `today`. When it still counts today, it loses `until`,
 * so today is not counted twice. Otherwise it stays as it is and a new Routine with the same
 * Practice, timesPerDay, and Mandala starts today.
 */
export function turnRoutineBackOn(routines: readonly Routine[], id: string, today: LocalDate): Routine[] {
	const ended = routines.find((r) => r.id === id)
	if (!ended || ended.until === undefined || !canTurnBackOn(routines, id, today)) return [...routines]
	if (ended.until >= today) {
		return routines.map((r) => {
			if (r.id !== id) return r
			const { until: _, ...running } = r
			return running
		})
	}
	const { practiceId, timesPerDay, mandala } = ended
	return [...routines, { id: newRoutineId(), practiceId, timesPerDay, since: today, ...(mandala ? { mandala } : {}) }]
}
