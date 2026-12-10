import { describe, expect, it } from 'vitest'
import type { Entry, EntryId, LocalDate, LocalDateTime, MeasureKey, MeasureValues, PracticeId, UtcDateTime } from '../domain/types'
import { firstWarmupWarning, planBackfillDrafts, buildMonthCalendar, daysInRange, missedDaysInRange } from './ui-helpers'

const day = (s: string) => s as LocalDate

function entryOn(practiceId: string, performedAt: string, id: string): Entry {
	return {
		v: 1,
		revisionId: `r${id}` as never,
		entryId: `e${id}` as EntryId,
		parentRevisionId: null,
		recordedAt: '2026-12-08T10:00:00.000Z' as UtcDateTime,
		device: 'phone',
		deviceId: 'd0000000001' as never,
		deleted: false,
		practiceId: practiceId as PracticeId,
		performedAt: performedAt as LocalDateTime,
		values: {} as MeasureValues,
		note: '',
		pairedWith: null,
	}
}

describe('buildMonthCalendar', () => {
	it('builds a Monday-first grid covering every week of the month and marks today, future, and existing counts', () => {
		// December 2026 starts on Tuesday 2026-12-01 and ends on Thursday 2026-12-31.
		// Grid runs Monday 2026-11-30 through Sunday 2027-01-03 (35 days).
		const entries = [entryOn('shambhavi', '2026-12-05T06:30:00+08:00', '1'), entryOn('shambhavi', '2026-12-05T18:30:00+08:00', '2')]
		const cells = buildMonthCalendar(2026, 11, day('2026-12-08'), entries)
		expect(cells).toHaveLength(35)
		expect(cells[0]?.day).toBe('2026-11-30')
		expect(cells[0]?.inMonth).toBe(false)
		expect(cells.at(-1)?.day).toBe('2027-01-03')
		expect(cells.at(-1)?.isFuture).toBe(true)

		const dec5 = cells.find((c) => c.day === '2026-12-05')
		expect(dec5).toEqual({
			day: '2026-12-05',
			dayOfMonth: 5,
			inMonth: true,
			isToday: false,
			isFuture: false,
			existingCount: 2,
		})
		const dec8 = cells.find((c) => c.day === '2026-12-08')
		expect(dec8?.isToday).toBe(true)
		expect(dec8?.isFuture).toBe(false)
		const dec9 = cells.find((c) => c.day === '2026-12-09')
		expect(dec9?.isFuture).toBe(true)
	})
})

describe('daysInRange and missedDaysInRange', () => {
	it('returns inclusive days or empty when reversed or invalid', () => {
		expect(daysInRange(day('2026-12-01'), day('2026-12-03'))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
		expect(daysInRange(day('2026-12-05'), day('2026-12-01'))).toEqual([])
	})

	it('filters out days that already met targetPerDay for the chosen Practice', () => {
		const entries = [
			entryOn('shambhavi', '2026-12-01T06:00:00+08:00', '1'),
			entryOn('shambhavi', '2026-12-01T18:00:00+08:00', '2'),
			entryOn('shambhavi', '2026-12-02T06:00:00+08:00', '3'),
			entryOn('shoonya', '2026-12-03T06:00:00+08:00', '4'),
		]
		expect(missedDaysInRange(day('2026-12-01'), day('2026-12-03'), 'shambhavi' as PracticeId, entries, 1)).toEqual(['2026-12-03'])
		expect(missedDaysInRange(day('2026-12-01'), day('2026-12-03'), 'shambhavi' as PracticeId, entries, 2)).toEqual(['2026-12-02', '2026-12-03'])
	})
})

describe('planBackfillDrafts', () => {
	it('deduplicates and sorts days and session times into ordered EntryDrafts with zero invalid slots', () => {
		const { drafts, invalid } = planBackfillDrafts({
			practiceId: 'shambhavi' as PracticeId,
			days: [day('2026-12-03'), day('2026-12-01'), day('2026-12-03')],
			times: ['18:00', '06:30'],
			values: { ['shambhavi/times' as MeasureKey]: 1 },
			note: '  morning and evening  ',
		})
		expect(invalid).toEqual([])
		expect(drafts).toHaveLength(4)
		expect(drafts.map((d) => d.performedAt.slice(0, 16))).toEqual([
			'2026-12-01T06:30',
			'2026-12-01T18:00',
			'2026-12-03T06:30',
			'2026-12-03T18:00',
		])
		expect(drafts[0]?.note).toBe('morning and evening')
	})
})

describe('firstWarmupWarning', () => {
	it('flags a later day in a batch even when the first day already has an earlier Surya Kriya', () => {
		const existing = [entryOn('surya-kriya', '2026-12-01T06:00:00+08:00', '1')]
		const { drafts } = planBackfillDrafts({
			practiceId: 'surya-shakti' as PracticeId,
			days: [day('2026-12-01'), day('2026-12-02')],
			times: ['06:30'],
			values: {
				['surya-shakti/slow/cycles' as MeasureKey]: 0,
				['surya-shakti/fast/cycles' as MeasureKey]: 12,
			},
			note: '',
		})
		expect(firstWarmupWarning(drafts, existing, 'en')).toContain('3 slow Cycles')
	})
})
