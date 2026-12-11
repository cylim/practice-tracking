import { describe, expect, it } from 'vitest'
import { SEED_CATALOG } from './catalog'
import { endRoutine, turnRoutineBackOn } from './routines'
import { heatmap, mandalaProgress, routinesOnDay, streak, totals, warmupWarning } from './stats'
import type { DeviceId, Entry, EntryDraft, EntryId, LocalDate, LocalDateTime, MeasureKey, MeasureValues, PracticeId, RevisionId, Routine } from './types'

let seq = 0
const entry = (practiceId: string, performedAt: string, values: Record<string, number> = {}): Entry => {
	seq++
	return {
		v: 1,
		revisionId: `r${String(seq).padStart(16, '0')}` as RevisionId,
		entryId: `e${String(seq).padStart(12, '0')}` as EntryId,
		parentRevisionId: null,
		recordedAt: '2026-12-08T00:00:00.000Z' as Entry['recordedAt'],
		device: 'phone',
		deviceId: 'd0000000001' as DeviceId,
		deleted: false,
		practiceId: practiceId as PracticeId,
		performedAt: performedAt as LocalDateTime,
		values: values as MeasureValues,
		note: '',
		pairedWith: null,
	}
}
const day = (s: string) => s as LocalDate
const pid = (s: string) => s as PracticeId
const routine = (practiceId: string, timesPerDay: number, since: string, extra: Partial<Routine> = {}): Routine => ({
	id: `${practiceId}-${timesPerDay}`,
	practiceId: pid(practiceId),
	timesPerDay,
	since: day(since),
	...extra,
})

/** One Entry at 06:00 +08:00 on each listed day of November 2026. */
const novemberEntries = (practiceId: string, days: number[]): Entry[] =>
	days.map((d) => entry(practiceId, `2026-11-${String(d).padStart(2, '0')}T06:00:00+08:00`))
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

describe('streak', () => {
	it('counts consecutive days back from today and stops at a gap', () => {
		const entries = [
			entry('shambhavi', '2026-12-03T06:00:00+08:00'),
			entry('shambhavi', '2026-12-05T06:00:00+08:00'),
			entry('shambhavi', '2026-12-06T06:00:00+08:00'),
			entry('shambhavi', '2026-12-07T06:00:00+08:00'),
			entry('shambhavi', '2026-12-08T06:00:00+08:00'),
			entry('shoonya', '2026-12-04T06:00:00+08:00'),
		]
		expect(streak(entries, pid('shambhavi'), day('2026-12-08'))).toBe(4)
	})

	it('keeps the streak when today has no Entry yet', () => {
		const entries = [entry('shambhavi', '2026-12-06T06:00:00+08:00'), entry('shambhavi', '2026-12-07T06:00:00+08:00')]
		expect(streak(entries, pid('shambhavi'), day('2026-12-08'))).toBe(2)
	})

	it('is 0 when neither today nor yesterday has an Entry', () => {
		const entries = [entry('shambhavi', '2026-12-06T06:00:00+08:00')]
		expect(streak(entries, pid('shambhavi'), day('2026-12-08'))).toBe(0)
	})

	it('counts an Entry toward the date in its own offset', () => {
		// 23:30 at -05:00 is already 12-09 in UTC, but it belongs to 12-08.
		const entries = [entry('shambhavi', '2026-12-07T06:00:00+08:00'), entry('shambhavi', '2026-12-08T23:30:00-05:00')]
		expect(streak(entries, pid('shambhavi'), day('2026-12-08'))).toBe(2)
		expect(streak(entries, pid('shambhavi'), day('2026-12-10'))).toBe(0)
	})
})

describe('routinesOnDay', () => {
	const shambhavi = routine('shambhavi', 2, '2026-12-01')

	it('reports Shambhavi 1 of 2 after one Entry and 2 of 2 after two', () => {
		const one = [entry('shambhavi', '2026-12-08T06:00:00+08:00')]
		const two = [...one, entry('shambhavi', '2026-12-08T18:00:00+08:00')]
		expect(routinesOnDay(one, [shambhavi], day('2026-12-08'))).toEqual([{ routine: shambhavi, done: 1, target: 2 }])
		expect(routinesOnDay(two, [shambhavi], day('2026-12-08'))).toEqual([{ routine: shambhavi, done: 2, target: 2 }])
	})

	it('meets a Shambhavi Routine of twice a day only with 2 Entries in the heatmap', () => {
		const one = [entry('shambhavi', '2026-12-08T06:00:00+08:00')]
		const two = [...one, entry('shambhavi', '2026-12-08T18:00:00+08:00')]
		expect(heatmap(one, [shambhavi], day('2026-12-08'), day('2026-12-08'))[0]?.routineShare).toBe(0)
		expect(heatmap(two, [shambhavi], day('2026-12-08'), day('2026-12-08'))[0]?.routineShare).toBe(1)
	})

	it('leaves out days before since and after until, and counts until itself', () => {
		const ended = routine('shoonya', 1, '2026-12-01', { until: day('2026-12-05') })
		expect(routinesOnDay([], [shambhavi, ended], day('2026-12-08'))).toEqual([{ routine: shambhavi, done: 0, target: 2 }])
		expect(routinesOnDay([], [ended], day('2026-12-05'))).toEqual([{ routine: ended, done: 0, target: 1 }])
		expect(routinesOnDay([], [shambhavi], day('2026-11-30'))).toEqual([])
	})

	it('counts an Entry from another offset toward its own local date', () => {
		const entries = [entry('shambhavi', '2026-12-09T00:30:00+09:00')] // 2026-12-08T15:30Z
		expect(routinesOnDay(entries, [shambhavi], day('2026-12-09'))[0]?.done).toBe(1)
		expect(routinesOnDay(entries, [shambhavi], day('2026-12-08'))[0]?.done).toBe(0)
	})
})

describe('ended Routines', () => {
	const shoonya = routine('shoonya', 1, '2026-12-01')
	const daily = (from: number, to: number) => range(from, to).map((d) => entry('shoonya', `2026-12-${String(d).padStart(2, '0')}T06:00:00+08:00`))

	it('still color the past day a deactivated Routine was met on', () => {
		const entries = daily(3, 3)
		const ended = endRoutine([shoonya], shoonya.id, day('2026-12-05'))
		expect(ended).toEqual([{ ...shoonya, until: '2026-12-05' }])
		expect(heatmap(entries, ended, day('2026-12-03'), day('2026-12-06')).map((c) => c.routineShare)).toEqual([1, 0, 0, null])
	})

	it('still count the day they were deactivated on, when it was met', () => {
		const ended = endRoutine([shoonya], shoonya.id, day('2026-12-08'))
		expect(heatmap(daily(8, 8), ended, day('2026-12-08'), day('2026-12-08'))[0]?.routineShare).toBe(1)
	})

	it('keep their Mandala progress for past days', () => {
		const withMandala = routine('shoonya', 1, '2026-12-01', { mandala: { startDate: day('2026-12-01'), days: 40 } })
		const ended = endRoutine([withMandala], withMandala.id, day('2026-12-05'))[0]
		if (!ended) throw new Error('the Routine is still listed')
		expect(mandalaProgress(daily(1, 5), ended, day('2026-12-05'))).toEqual(mandalaProgress(daily(1, 5), withMandala, day('2026-12-05')))
	})

	it('turned back on a later day become a second Routine, and the days between are not counted', () => {
		const ended = endRoutine([shoonya], shoonya.id, day('2026-12-05'))
		const back = turnRoutineBackOn(ended, shoonya.id, day('2026-12-08'))
		expect(back).toHaveLength(2)
		expect(back[0]).toEqual({ ...shoonya, until: '2026-12-05' })
		const second = back[1]
		expect(second).toEqual({ id: expect.any(String), practiceId: 'shoonya', timesPerDay: 1, since: '2026-12-08' })
		expect(second?.id).not.toBe(shoonya.id)
		const cells = heatmap(daily(5, 8), back, day('2026-12-05'), day('2026-12-08'))
		expect(cells.map((c) => c.routineShare)).toEqual([1, null, null, 1])
		expect(routinesOnDay(daily(8, 8), back, day('2026-12-08'))).toEqual([{ routine: second, done: 1, target: 1 }])
	})

	it('turned back on a later day keep timesPerDay and the Mandala', () => {
		const withMandala = routine('shambhavi', 2, '2026-12-01', { mandala: { startDate: day('2026-12-01'), days: 40 } })
		const back = turnRoutineBackOn(endRoutine([withMandala], withMandala.id, day('2026-12-05')), withMandala.id, day('2026-12-08'))
		expect(back[1]).toMatchObject({ practiceId: 'shambhavi', timesPerDay: 2, since: '2026-12-08', mandala: { startDate: '2026-12-01', days: 40 } })
	})

	it('turned back on the day they ended lose until and stay one Routine', () => {
		const ended = endRoutine([shoonya], shoonya.id, day('2026-12-08'))
		const back = turnRoutineBackOn(ended, shoonya.id, day('2026-12-08'))
		expect(back).toEqual([shoonya])
		expect(back[0]).not.toHaveProperty('until')
		expect(heatmap(daily(8, 9), back, day('2026-12-08'), day('2026-12-09')).map((c) => c.routineShare)).toEqual([1, 1])
	})

	it('that have not started yet are removed when deactivated, since until may not come before since', () => {
		const later = routine('shoonya', 1, '2026-12-10', { id: 'shoonya-later' })
		expect(endRoutine([shoonya, later], later.id, day('2026-12-08'))).toEqual([shoonya])
	})
})

describe('heatmap', () => {
	it('gives 0.75 for 3 of 4 Routines met and null before any Routine began', () => {
		const routines = [
			routine('shambhavi', 2, '2026-12-01'),
			routine('shoonya', 1, '2026-12-01'),
			routine('isha-kriya', 1, '2026-12-01'),
			routine('surya-kriya', 1, '2026-12-01'),
		]
		const entries = [
			entry('shambhavi', '2026-12-01T06:00:00+08:00'),
			entry('shambhavi', '2026-12-01T18:00:00+08:00'),
			entry('shoonya', '2026-12-01T07:00:00+08:00'),
			entry('isha-kriya', '2026-12-01T21:00:00+08:00'),
		]
		expect(heatmap(entries, routines, day('2026-11-30'), day('2026-12-01'))).toEqual([
			{ day: '2026-11-30', routineShare: null, entryCount: 0 },
			{ day: '2026-12-01', routineShare: 0.75, entryCount: 4 },
		])
	})

	it('has one cell per day across a month boundary', () => {
		const cells = heatmap([], [], day('2026-02-27'), day('2026-03-02'))
		expect(cells.map((c) => c.day)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02'])
	})
})

describe('totals', () => {
	it('sums fast Surya Shakti Cycles per ISO week across the week boundary', () => {
		const entries = [
			entry('surya-shakti', '2026-12-06T06:00:00+08:00', { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 12 }), // Sunday, W49
			entry('surya-shakti', '2026-12-07T06:00:00+08:00', { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 10 }), // Monday, W50
			entry('surya-shakti', '2026-12-08T06:00:00+08:00', { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 8 }),
		]
		expect(totals(entries, SEED_CATALOG, 'week')).toEqual([
			{ period: '2026-W49', practiceId: 'surya-shakti', entries: 1, sums: { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 12 }, minutes: null },
			{ period: '2026-W50', practiceId: 'surya-shakti', entries: 2, sums: { 'surya-shakti/slow/cycles': 6, 'surya-shakti/fast/cycles': 18 }, minutes: null },
		])
		expect(totals(entries, SEED_CATALOG, 'month').map((t) => [t.period, t.sums['surya-shakti/fast/cycles' as never]])).toEqual([['2026-12', 30]])
	})

	it('gives 16.25 minutes for 65 Yogasanas postures of 15 seconds', () => {
		const entries = [entry('yogasanas', '2026-12-08T06:00:00+08:00', { 'yogasanas/postures': 65, 'yogasanas/seconds': 15 })]
		expect(totals(entries, SEED_CATALOG, 'month')[0]?.minutes).toBe(16.25)
	})

	it('counts done Steps once per Entry where they were done', () => {
		const sck = (nadha: 0 | 1) => entry('sck', '2026-12-08T05:00:00+08:00', { 'sck/nadha/done': nadha, 'sck/mahath-prana/repetitions': 15 })
		const [t] = totals([sck(1), sck(1), sck(0)], SEED_CATALOG, 'week')
		expect(t?.sums).toEqual({ 'sck/nadha/done': 2, 'sck/mahath-prana/repetitions': 45 })
		expect(t?.entries).toBe(3)
	})

	it('sorts by period, then by Catalog order', () => {
		const entries = [
			entry('shoonya', '2026-12-08T06:00:00+08:00', { 'shoonya/minutes': 15 }),
			entry('upa-yoga', '2026-12-08T06:00:00+08:00', { 'upa-yoga/minutes': 5 }),
			entry('shambhavi', '2026-11-30T06:00:00+08:00', { 'shambhavi/times': 1 }),
		]
		expect(totals(entries, SEED_CATALOG, 'month').map((t) => [t.period, t.practiceId, t.minutes])).toEqual([
			['2026-11', 'shambhavi', null],
			['2026-12', 'upa-yoga', 5],
			['2026-12', 'shoonya', 15],
		])
	})
})

describe('mandalaProgress', () => {
	const mandalaRoutine = routine('shambhavi', 1, '2026-11-01', { mandala: { startDate: day('2026-11-01'), days: 40 } })
	const today = day('2026-11-20')

	it('is null for a Routine without a Mandala', () => {
		expect(mandalaProgress([], routine('shambhavi', 1, '2026-11-01'), today)).toBeNull()
	})

	it('does not restart after 4 missed days in a row', () => {
		const entries = novemberEntries('shambhavi', [...range(1, 4), ...range(9, 20)])
		expect(mandalaProgress(entries, mandalaRoutine, today)).toEqual({
			day: 20,
			days: 40,
			met: 16,
			attemptStart: '2026-11-01',
			restarts: 0,
			complete: false,
		})
	})

	it('restarts the day after the 5th missed day in a row', () => {
		const entries = novemberEntries('shambhavi', [...range(1, 4), ...range(10, 20)])
		expect(mandalaProgress(entries, mandalaRoutine, today)).toEqual({
			day: 11,
			days: 40,
			met: 11,
			attemptStart: '2026-11-10',
			restarts: 1,
			complete: false,
		})
	})

	it('does not restart when a backfilled Entry falls inside the gap', () => {
		const entries = [...novemberEntries('shambhavi', [...range(1, 4), ...range(10, 20)]), entry('shambhavi', '2026-11-07T21:00:00+08:00')]
		expect(mandalaProgress(entries, mandalaRoutine, today)).toMatchObject({ restarts: 0, attemptStart: '2026-11-01', met: 16, day: 20 })
	})

	it('does not count today as a miss while it is unmet', () => {
		const entries = novemberEntries('shambhavi', range(1, 15))
		expect(mandalaProgress(entries, mandalaRoutine, today)).toMatchObject({ restarts: 0, met: 15, day: 20 })
		expect(mandalaProgress(entries, mandalaRoutine, day('2026-11-21'))).toMatchObject({ restarts: 1, attemptStart: '2026-11-21', met: 0, day: 1 })
	})

	it('needs timesPerDay Entries for a day to be met', () => {
		const twice = routine('shambhavi', 2, '2026-11-01', { mandala: { startDate: day('2026-11-01'), days: 40 } })
		const entries = [...novemberEntries('shambhavi', range(1, 3)), entry('shambhavi', '2026-11-02T18:00:00+08:00')]
		expect(mandalaProgress(entries, twice, day('2026-11-03'))).toMatchObject({ met: 1, day: 3 })
	})

	it('is complete after 40 met days', () => {
		const entries = [...novemberEntries('shambhavi', range(1, 30)), ...range(1, 10).map((d) => entry('shambhavi', `2026-12-${String(d).padStart(2, '0')}T06:00:00+08:00`))]
		expect(mandalaProgress(entries, mandalaRoutine, day('2026-12-10'))).toMatchObject({ met: 40, day: 40, complete: true, restarts: 0 })
		expect(mandalaProgress(entries, mandalaRoutine, day('2026-12-20'))).toMatchObject({ met: 40, complete: true, restarts: 0 })
	})

	it('is at day 0 before the Mandala starts', () => {
		expect(mandalaProgress([], mandalaRoutine, day('2026-10-31'))).toEqual({
			day: 0,
			days: 40,
			met: 0,
			attemptStart: '2026-11-01',
			restarts: 0,
			complete: false,
		})
	})
})

describe('warmupWarning', () => {
	const draft = (slow: number | undefined, fast: number, performedAt = '2026-12-08T06:30:00+08:00'): EntryDraft => ({
		practiceId: pid('surya-shakti'),
		performedAt: performedAt as LocalDateTime,
		values: {
			...(slow === undefined ? {} : { 'surya-shakti/slow/cycles': slow }),
			'surya-shakti/fast/cycles': fast,
		} as MeasureValues,
		note: '',
	})
	const suryaKriya = (performedAt: string) => entry('surya-kriya', performedAt, { 'surya-kriya/cycles': 1 })

	it('warns for slow 0 and fast 12 with nothing else that day, and says what to do', () => {
		expect(warmupWarning(draft(0, 12), [])).toBe('Do 3 slow Cycles or 1 Surya Kriya before fast Surya Shakti.')
		expect(warmupWarning(draft(undefined, 12), [])).not.toBeNull()
		expect(warmupWarning(draft(2, 12), [])).not.toBeNull()
	})

	it('does not warn with 3 slow Cycles or without fast Cycles', () => {
		expect(warmupWarning(draft(3, 12), [])).toBeNull()
		expect(warmupWarning(draft(0, 0), [])).toBeNull()
	})

	it('does not warn after a Surya Kriya earlier that day', () => {
		expect(warmupWarning(draft(0, 12), [suryaKriya('2026-12-08T06:00:00+08:00')])).toBeNull()
	})

	it('warns when the earlier Surya Kriya has 0 Cycles, because the Warm-up is 1 Cycle', () => {
		expect(warmupWarning(draft(0, 12), [entry('surya-kriya', '2026-12-08T06:00:00+08:00', { 'surya-kriya/cycles': 0 })])).not.toBeNull()
	})

	it('warns when the Surya Kriya is the next day or later the same day', () => {
		expect(warmupWarning(draft(0, 12), [suryaKriya('2026-12-09T06:00:00+08:00')])).not.toBeNull()
		expect(warmupWarning(draft(0, 12), [suryaKriya('2026-12-08T07:00:00+08:00')])).not.toBeNull()
	})

	it('only applies to Surya Shakti', () => {
		const other: EntryDraft = { ...draft(0, 12), practiceId: pid('surya-kriya') }
		expect(warmupWarning(other, [])).toBeNull()
	})
})

describe('totals of a value under another Practice\'s MeasureKey', () => {
	it('leaves it out of the Entry\'s totals and keeps it in the Revision', () => {
		const shoonya = entry('shoonya', '2026-12-08T06:00:00+08:00', { 'shoonya/minutes': 15, 'sck/naga/repetitions': 8 })
		const [t] = totals([shoonya], SEED_CATALOG, 'week')
		expect(t?.sums).toEqual({ 'shoonya/minutes': 15 })
		expect(t?.minutes).toBe(15)
		expect(shoonya.values).toEqual({ 'shoonya/minutes': 15, 'sck/naga/repetitions': 8 })
	})
})

describe('totals of a per-Posture hold time', () => {
	it('adds Postures and minutes across Entries but not the seconds each Posture is held', () => {
		const yogasanas = () => entry('yogasanas', '2026-12-08T06:00:00+08:00', { 'yogasanas/postures': 65, 'yogasanas/seconds': 15 })
		const [t] = totals([yogasanas(), yogasanas()], SEED_CATALOG, 'week')
		expect(t?.sums).toEqual({ 'yogasanas/postures': 130 })
		expect(t?.minutes).toBe(32.5)
	})
})

describe('mandalaProgress after routine.until', () => {
	it('stops counting at routine.until instead of restarting on later missed days', () => {
		const routine = {
			id: 'r-ended',
			practiceId: pid('shambhavi'),
			timesPerDay: 1,
			since: '2026-11-01' as LocalDate,
			until: '2026-11-05' as LocalDate,
			mandala: { startDate: '2026-11-01' as LocalDate, days: 40 },
		}
		const entries = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'].map((d) =>
			entry('shambhavi', `${d}T06:00:00+08:00`, { 'shambhavi/done': 1 }),
		)
		const progress = mandalaProgress(entries, routine, '2026-12-08' as LocalDate)
		expect(progress).toEqual({
			day: 5,
			days: 40,
			met: 5,
			attemptStart: '2026-11-01',
			restarts: 0,
			complete: false,
		})
	})

	it('counts any non-zero done measure consistently in totals', () => {
		const e = entry('sck', '2026-12-08T06:00:00+08:00', { 'sck/nadha/done': 2 })
		const [t] = totals([e], SEED_CATALOG, 'week')
		expect(t?.sums['sck/nadha/done' as MeasureKey]).toBe(1)
	})
})
