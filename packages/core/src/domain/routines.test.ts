import { describe, expect, it } from 'vitest'
import { canTurnBackOn, turnRoutineBackOn } from './routines'
import type { LocalDate, PracticeId, Routine } from './types'

const day = (d: string) => d as LocalDate
const shambhavi = (id: string, since: string, until?: string): Routine => ({
	id,
	practiceId: 'shambhavi' as PracticeId,
	timesPerDay: 2,
	since: day(since),
	...(until ? { until: day(until) } : {}),
})

describe('turnRoutineBackOn', () => {
	it('adds one Routine, and a second press adds nothing while that one runs', () => {
		const ended = [shambhavi('a', '2026-11-01', '2026-12-05')]
		const once = turnRoutineBackOn(ended, 'a', day('2026-12-08'))
		expect(once).toHaveLength(2)
		expect(canTurnBackOn(once, 'a', day('2026-12-08'))).toBe(false)
		expect(turnRoutineBackOn(once, 'a', day('2026-12-08'))).toEqual(once)
	})

	it('allows turning back on again after the newer Routine has also ended', () => {
		const both = [shambhavi('a', '2026-11-01', '2026-11-20'), shambhavi('b', '2026-11-25', '2026-12-05')]
		expect(canTurnBackOn(both, 'a', day('2026-12-08'))).toBe(true)
		expect(turnRoutineBackOn(both, 'a', day('2026-12-08'))).toHaveLength(3)
	})
})
