import { describe, expect, it } from 'vitest'
import { currentEntries, entriesByDay, winningRevisions } from './entries'
import type { Revision } from './types'

const rev = (over: Partial<Revision>): Revision =>
	({
		v: 1,
		revisionId: 'r0000000000000001',
		entryId: 'e000000000001',
		parentRevisionId: null,
		recordedAt: '2026-12-07T22:10:00.000Z',
		device: 'phone',
		deviceId: 'd0000000001',
		deleted: false,
		practiceId: 'shoonya',
		performedAt: '2026-12-08T06:10:00+08:00',
		values: {},
		note: '',
		pairedWith: null,
		...over,
	}) as Revision

describe('winningRevisions', () => {
	it('picks the latest recordedAt, then the larger revisionId', () => {
		const a = rev({ revisionId: 'r000000000000000a' as Revision['revisionId'] })
		const b = rev({ revisionId: 'r000000000000000b' as Revision['revisionId'] })
		const later = rev({ revisionId: 'r0000000000000009' as Revision['revisionId'], recordedAt: '2026-12-07T22:11:00.000Z' as Revision['recordedAt'] })
		expect(winningRevisions([a, b]).get(a.entryId)).toBe(b)
		expect(winningRevisions([b, a]).get(a.entryId)).toBe(b)
		expect(winningRevisions([a, later, b]).get(a.entryId)).toBe(later)
	})

	it('drops an Entry whose winner is a delete', () => {
		const del = rev({ revisionId: 'r0000000000000002' as Revision['revisionId'], recordedAt: '2026-12-07T22:11:00.000Z' as Revision['recordedAt'], deleted: true })
		expect(currentEntries([rev({}), del])).toEqual([])
	})
})

describe('isoWeek', () => {
	it('numbers weeks from Monday, with year boundaries', async () => {
		const { isoWeek } = await import('./entries')
		const w = (d: string) => isoWeek(d as Parameters<typeof isoWeek>[0])
		expect(w('2026-12-08')).toBe('2026-W50')
		expect(w('2026-12-07')).toBe('2026-W50')
		expect(w('2026-12-06')).toBe('2026-W49')
		expect(w('2027-01-01')).toBe('2026-W53')
		expect(w('2024-12-30')).toBe('2025-W01')
	})
})

describe('entryMinutes', () => {
	it('multiplies Yogasanas postures by seconds and adds minutes measures', async () => {
		const { entryMinutes, SEED_CATALOG } = await import('./catalog')
		expect(entryMinutes({ practiceId: 'yogasanas', values: { 'yogasanas/postures': 65, 'yogasanas/seconds': 15 } } as never, SEED_CATALOG)).toBe(16.25)
		expect(entryMinutes({ practiceId: 'shoonya', values: { 'shoonya/minutes': 15 } } as never, SEED_CATALOG)).toBe(15)
		expect(entryMinutes({ practiceId: 'surya-kriya', values: { 'surya-kriya/cycles': 1 } } as never, SEED_CATALOG)).toBeNull()
	})
})

describe('entriesByDay', () => {
	it('gives one group per local date, newest first, when Entries are in two offsets', () => {
		const tokyoEvening = rev({ revisionId: 'r0000000000000001' as Revision['revisionId'], entryId: 'e000000000001' as Revision['entryId'], performedAt: '2026-12-08T20:00:00+09:00' as Revision['performedAt'] })
		const tokyoMorning = rev({ revisionId: 'r0000000000000002' as Revision['revisionId'], entryId: 'e000000000002' as Revision['entryId'], performedAt: '2026-12-09T06:00:00+09:00' as Revision['performedAt'] })
		const hawaii = rev({ revisionId: 'r0000000000000003' as Revision['revisionId'], entryId: 'e000000000003' as Revision['entryId'], performedAt: '2026-12-08T18:00:00-10:00' as Revision['performedAt'] })
		const groups = entriesByDay(currentEntries([tokyoEvening, tokyoMorning, hawaii]))
		expect(groups.map((g) => [g.day, g.entries.map((e) => e.entryId)])).toEqual([
			['2026-12-09', ['e000000000002']],
			['2026-12-08', ['e000000000003', 'e000000000001']],
		])
	})
})
