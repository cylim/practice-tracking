import { describe, expect, it } from 'vitest'
import { SEED_CATALOG, findPractice } from '../domain/catalog'
import type { EntryId, LocalDate, LocalDateTime, MeasureKey, MeasureValues, PracticeDef, PracticeId, UtcDateTime } from '../domain/types'
import type { FieldChange } from '../log/merge'
import {
	addDays,
	bumpInputTime,
	daysBetween,
	dayTotalMinutes,
	describeChange,
	exportStatus,
	fileSlug,
	formatDay,
	formatMinutes,
	formatMonthYear,
	formatPeriod,
	fromInputValue,
	isValidLocalDate,
	logFileName,
	mandalaText,
	monthShift,
	configFileName,
	measureLabel,
	practiceDefaultSummary,
	relativeDayLabel,
	suggestedTimeForDay,
	summarizeValues,
	syncFileName,
	weekStart,
} from './format'
import type { Entry } from '../domain/types'

const day = (s: string) => s as LocalDate
const key = (s: string) => s as MeasureKey
const practice = (id: string): PracticeDef => {
	const p = findPractice(SEED_CATALOG, id as PracticeId)
	if (!p) throw new Error(`no practice ${id}`)
	return p
}
const values = (v: Record<string, number>) => v as MeasureValues

describe('calendar dates', () => {
	it('adds days across month and year ends', () => {
		expect(addDays(day('2026-12-31'), 1)).toBe('2027-01-01')
		expect(addDays(day('2026-03-01'), -1)).toBe('2026-02-28')
	})
	it('counts calendar days between two dates', () => {
		expect(daysBetween(day('2026-12-01'), day('2026-12-08'))).toBe(7)
		expect(daysBetween(day('2026-12-08'), day('2026-12-01'))).toBe(-7)
	})
	it('finds the Monday that starts the week', () => {
		// 8 Dec 2026 is a Tuesday.
		expect(weekStart(day('2026-12-08'))).toBe('2026-12-07')
		expect(weekStart(day('2026-12-13'))).toBe('2026-12-07')
		expect(weekStart(day('2026-12-07'))).toBe('2026-12-07')
	})
	it('formats a day and a period in words', () => {
		expect(formatDay(day('2026-12-08'))).toBe('Tue 8 Dec')
		expect(formatPeriod('2026-W50')).toBe('Week 50, 2026')
		expect(formatPeriod('2026-12')).toBe('December 2026')
	})
})

describe('fromInputValue', () => {
	it('reads a datetime-local value as local time with an offset', () => {
		const t = fromInputValue('2026-12-08T06:10')
		expect(t).toMatch(/^2026-12-08T06:10:00[+-]\d{2}:\d{2}$/)
	})
	it('rejects a blank or malformed value', () => {
		expect(fromInputValue('')).toBeNull()
		expect(fromInputValue('8 Dec')).toBeNull()
	})
})

describe('exportStatus', () => {
	const now = new Date(2026, 11, 8, 7, 0)
	const daysAgo = (n: number) => new Date(2026, 11, 8 - n, 7, 0).toISOString() as UtcDateTime

	it('says never exported and prompts once there is an Entry', () => {
		expect(exportStatus(null, 0, now)).toEqual({ text: 'Never exported', due: false })
		expect(exportStatus(null, 1, now)).toEqual({ text: 'Never exported', due: true })
	})
	it('counts days since the last export and prompts from 7 days', () => {
		expect(exportStatus(daysAgo(0), 5, now)).toEqual({ text: 'Last exported today', due: false })
		expect(exportStatus(daysAgo(1), 5, now)).toEqual({ text: 'Last exported 1 day ago', due: false })
		expect(exportStatus(daysAgo(6), 5, now)).toEqual({ text: 'Last exported 6 days ago', due: false })
		expect(exportStatus(daysAgo(7), 5, now)).toEqual({ text: 'Last exported 7 days ago', due: true })
	})
})

describe('file names', () => {
	it('names the Sync JSONL, Spreadsheet CSV, and Config JSON after the device and the day', () => {
		expect(syncFileName("Anu's Phone", day('2026-12-08'))).toBe('practice-sync-anu-s-phone-2026-12-08.jsonl')
		expect(syncFileName("Anu's Phone", day('2026-12-08'), true)).toBe('practice-sync-anu-s-phone-2026-12-08-delta.jsonl')
		expect(logFileName("Anu's Phone", day('2026-12-08'))).toBe('practice-entries-anu-s-phone-2026-12-08.csv')
		expect(configFileName(day('2026-12-08'))).toBe('practice-config-2026-12-08.json')
	})
	it('keeps non-Latin letters and falls back when nothing is left', () => {
		expect(fileSlug('தொலைபேசி')).not.toBe('device')
		expect(fileSlug('***')).toBe('device')
	})
})

describe('measureLabel', () => {
	it('names a Step measure by its Step and a Practice measure by its Practice and unit', () => {
		expect(measureLabel(SEED_CATALOG, key('sck/naga/repetitions'))).toBe('Naga Kriya')
		expect(measureLabel(SEED_CATALOG, key('surya-kriya/cycles'))).toBe('Surya Kriya cycles')
		expect(measureLabel(SEED_CATALOG, key('yogasanas/seconds'))).toBe('Yogasanas seconds')
	})
	it('falls back to the raw key for a measure the Catalog lacks', () => {
		expect(measureLabel(SEED_CATALOG, key('gone/minutes'))).toBe('gone/minutes')
	})
})

describe('summarizeValues', () => {
	it('lists Step counts by Step name', () => {
		expect(summarizeValues(practice('surya-shakti'), values({ 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 6 }))).toBe('Slow 3 · Fast 6')
	})
	it('counts done Steps together', () => {
		const v = values({
			'sck/nadha/done': 1,
			'sck/mudra/done': 1,
			'sck/sukha-pranayama/done': 0,
			'sck/naga/repetitions': 6,
			'sck/pancha-sahitha/done': 1,
		})
		expect(summarizeValues(practice('sck'), v)).toBe('Naga Kriya 6 · 3 of 4 Steps done')
	})
	it('shows Practice measures with units', () => {
		expect(summarizeValues(practice('yogasanas'), values({ 'yogasanas/postures': 65, 'yogasanas/seconds': 15 }))).toBe('65 postures · 15 s each')
		expect(summarizeValues(practice('shambhavi'), values({ 'shambhavi/times': 1 }))).toBe('1 time')
		expect(summarizeValues(practice('shoonya'), values({ 'shoonya/minutes': 15 }))).toBe('15 min')
	})
})

describe('describeChange', () => {
	const change = (over: Partial<FieldChange>): FieldChange => ({
		entryId: 'e000000000001' as EntryId,
		practiceId: 'sck' as PracticeId,
		field: key('sck/naga/repetitions'),
		before: 8,
		after: 6,
		...over,
	})
	it('describes a measure change with Catalog names', () => {
		expect(describeChange(change({}), SEED_CATALOG)).toBe('Naga Kriya 8 → 6')
	})
	it('describes done measures, deletes, time, Practice, and notes in words', () => {
		expect(describeChange(change({ field: key('sck/nadha/done'), before: 1, after: 0 }), SEED_CATALOG)).toBe('Nadha Kriya done → not done')
		expect(describeChange(change({ field: 'deleted', before: false, after: true }), SEED_CATALOG)).toBe('Deleted')
		expect(
			describeChange(
				change({ field: 'performedAt', before: '2026-12-08T06:10:00+08:00' as LocalDateTime, after: '2026-12-08T07:10:00+08:00' as LocalDateTime }),
				SEED_CATALOG,
			),
		).toBe('Time Tue 8 Dec 06:10 → Tue 8 Dec 07:10')
		expect(describeChange(change({ field: 'practiceId', before: 'shambhavi', after: 'isha-kriya' }), SEED_CATALOG)).toBe(
			'Practice Shambhavi Mahamudra Kriya → Isha Kriya',
		)
		expect(describeChange(change({ field: 'note', before: 'நன்று', after: '?????' }), SEED_CATALOG)).toBe('Note "நன்று" → "?????"')
		expect(describeChange(change({ field: 'note', before: '', after: 'calm' }), SEED_CATALOG)).toBe('Note added: "calm"')
	})
	it('describes a value that was not recorded before', () => {
		expect(describeChange(change({ before: null, after: 6 }), SEED_CATALOG)).toBe('Naga Kriya 6')
	})
})

describe('mandalaText', () => {
	const progress = { days: 40, attemptStart: day('2026-11-01'), restarts: 0, complete: false }
	it('counts the day of the run while it lasts', () => {
		expect(mandalaText({ ...progress, day: 12, met: 11 })).toBe('Day 12 of 40')
	})
	it('never counts past the length of the Mandala, and says how many met days are left', () => {
		const text = mandalaText({ ...progress, day: 45, met: 36 })
		expect(text).not.toMatch(/Day 45/)
		expect(text).toBe('All 40 days have passed, 36 met. 4 more met days complete it')
	})
	it('says complete once the met days reach the length', () => {
		expect(mandalaText({ ...progress, day: 50, met: 40, complete: true })).toBe('Complete, 40 of 40')
	})
})

describe('date validation, month shifting, and backfilling helpers', () => {
	it('validates YYYY-MM-DD calendar dates strictly', () => {
		expect(isValidLocalDate('2026-12-08')).toBe(true)
		expect(isValidLocalDate('2024-02-29')).toBe(true)
		expect(isValidLocalDate('2026-02-29')).toBe(false)
		expect(isValidLocalDate('2026-02-30')).toBe(false)
		expect(isValidLocalDate('2026-13-01')).toBe(false)
		expect(isValidLocalDate('2026-12-8')).toBe(false)
	})

	it('shifts months cleanly across year boundaries and formats month/year', () => {
		expect(monthShift(2026, 0, -1)).toEqual({ year: 2025, monthIndex0: 11 })
		expect(monthShift(2026, 11, 1)).toEqual({ year: 2027, monthIndex0: 0 })
		expect(formatMonthYear(2026, 11, 'en')).toBe('December 2026')
		expect(formatMonthYear(2026, 11, 'zh-CN')).toBe('2026年12月')
	})

	it('suggests 07:00 on an empty past day, +5 min after latest Entry, and bumps input times within the day', () => {
		const now = new Date(2026, 11, 8, 10, 0)
		expect(suggestedTimeForDay(day('2026-12-07'), [], now)).toMatch(/^2026-12-07T07:00:00[+-]\d{2}:\d{2}$/)

		const existing: Entry[] = [
			{
				v: 1,
				revisionId: 'r0000000000000001' as never,
				entryId: 'e000000000001' as EntryId,
				parentRevisionId: null,
				recordedAt: '2026-12-07T06:30:00.000Z' as UtcDateTime,
				device: 'phone',
				deviceId: 'd0000000001' as never,
				deleted: false,
				practiceId: 'shoonya' as PracticeId,
				performedAt: '2026-12-07T06:30:00+08:00' as LocalDateTime,
				values: {},
				note: '',
				pairedWith: null,
			},
			{
				v: 1,
				revisionId: 'r0000000000000002' as never,
				entryId: 'e000000000002' as EntryId,
				parentRevisionId: null,
				recordedAt: '2026-12-07T18:10:00.000Z' as UtcDateTime,
				device: 'phone',
				deviceId: 'd0000000001' as never,
				deleted: false,
				practiceId: 'shoonya' as PracticeId,
				performedAt: '2026-12-07T18:10:00+08:00' as LocalDateTime,
				values: {},
				note: '',
				pairedWith: null,
			},
		]
		expect(suggestedTimeForDay(day('2026-12-07'), existing, now)).toMatch(/^2026-12-07T18:15:00[+-]\d{2}:\d{2}$/)
		expect(bumpInputTime('2026-12-07T06:55', 5)).toBe('2026-12-07T07:00')
		expect(bumpInputTime('2026-12-07T23:58', 10)).toBe('2026-12-07T23:59')
	})

	it('computes relative day labels, total day minutes, and practice default summaries', () => {
		expect(relativeDayLabel(day('2026-12-08'), day('2026-12-08'), 'en')).toBeNull()
		expect(relativeDayLabel(day('2026-12-07'), day('2026-12-08'), 'en')).toBe('Yesterday')
		expect(relativeDayLabel(day('2026-12-05'), day('2026-12-08'), 'en')).toBe('3 days ago')
		expect(relativeDayLabel(day('2026-12-05'), day('2026-12-08'), 'zh-CN')).toBe('3 天前')

		const entries: Entry[] = [
			{
				v: 1,
				revisionId: 'r0000000000000001' as never,
				entryId: 'e000000000001' as EntryId,
				parentRevisionId: null,
				recordedAt: '2026-12-07T06:30:00.000Z' as UtcDateTime,
				device: 'phone',
				deviceId: 'd0000000001' as never,
				deleted: false,
				practiceId: 'shoonya' as PracticeId,
				performedAt: '2026-12-07T06:30:00+08:00' as LocalDateTime,
				values: { [key('shoonya/minutes')]: 15 },
				note: '',
				pairedWith: null,
			},
			{
				v: 1,
				revisionId: 'r0000000000000002' as never,
				entryId: 'e000000000002' as EntryId,
				parentRevisionId: null,
				recordedAt: '2026-12-07T07:00:00.000Z' as UtcDateTime,
				device: 'phone',
				deviceId: 'd0000000001' as never,
				deleted: false,
				practiceId: 'upa-yoga' as PracticeId,
				performedAt: '2026-12-07T07:00:00+08:00' as LocalDateTime,
				values: { [key('upa-yoga/minutes')]: 10 },
				note: '',
				pairedWith: null,
			},
		]
		expect(dayTotalMinutes(entries, SEED_CATALOG)).toBe(25)
		expect(practiceDefaultSummary(practice('shoonya'), 'en')).toBe('15 min')
		expect(practiceDefaultSummary(practice('sck'), 'en')).toBe('8 Steps')
		expect(practiceDefaultSummary(practice('sck'), 'zh-CN')).toBe('8 个步骤')
	})

	it('carries 60 rounded seconds into the next whole minute and formats signed negative durations cleanly', () => {
		expect(formatMinutes(15.995, 'en')).toBe('16 min')
		expect(formatMinutes(15.995, 'zh-CN')).toBe('16 分钟')
		expect(formatMinutes(0.995, 'en')).toBe('1 min')
		expect(formatMinutes(-0.25, 'en')).toBe('-0 min 15 s')
		expect(formatMinutes(-1.25, 'en')).toBe('-1 min 15 s')
		expect(formatMinutes(-0.001, 'en')).toBe('0 min')
	})
})
