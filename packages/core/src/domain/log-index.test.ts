import { describe, expect, it } from 'vitest'
import { SEED_CATALOG } from './catalog'
import { currentEntries, entriesByDay, instant, isoWeek, winningRevisions } from './entries'
import { buildLogIndex } from './log-index'
import { heatmap, mandalaProgress, routinesOnDay, streak, totals, warmupWarning } from './stats'
import type { DeviceId, EntryDraft, EntryId, LocalDate, LocalDateTime, MeasureKey, PracticeId, Revision, RevisionId, Routine, UtcDateTime } from './types'
import { findConflicts, findDuplicates } from '../log/merge'
import * as revise from '../log/revise'

const devA = (iso: string): revise.WriteContext => ({
	now: new Date(iso),
	device: 'Phone',
	deviceId: 'd000000000a' as DeviceId,
})
const devB = (iso: string): revise.WriteContext => ({
	now: new Date(iso),
	device: 'Laptop',
	deviceId: 'd000000000b' as DeviceId,
})

const draft = (practiceId: string, performedAt: string, values: Record<string, number>, note = ''): EntryDraft => ({
	practiceId: practiceId as PracticeId,
	performedAt: performedAt as LocalDateTime,
	values: values as Record<MeasureKey, number>,
	note,
})

function assertParity(revisions: readonly Revision[], routines: readonly Routine[], todayDay: LocalDate) {
	const index = buildLogIndex(revisions, SEED_CATALOG)
	const refWinners = winningRevisions(revisions)
	const refEntries = currentEntries(revisions)

	expect(index.revisionCount).toBe(revisions.length)
	expect(index.liveCount).toBe(refEntries.length)
	expect([...index.winners.keys()].sort()).toEqual([...refWinners.keys()].sort())
	expect(index.currentEntries).toEqual(refEntries)
	expect(index.conflicts).toEqual(findConflicts(revisions))
	expect(index.openConflicts).toEqual(findConflicts(revisions).filter((c) => c.losing.length > 0))
	expect(index.duplicates).toEqual(findDuplicates(revisions, refEntries))
	expect(index.totals('week')).toEqual(totals(refEntries, SEED_CATALOG, 'week'))
	expect(index.totals('month')).toEqual(totals(refEntries, SEED_CATALOG, 'month'))
	expect(index.heatmap(routines, '2026-12-01' as LocalDate, '2026-12-15' as LocalDate)).toEqual(
		heatmap(refEntries, routines, '2026-12-01' as LocalDate, '2026-12-15' as LocalDate),
	)
	expect(index.routinesOnDay(routines, todayDay)).toEqual(routinesOnDay(refEntries, routines, todayDay))
	for (const p of SEED_CATALOG.practices) {
		expect(index.streak(p.id, todayDay)).toBe(streak(refEntries, p.id, todayDay))
	}
	for (const r of routines) {
		expect(index.mandalaProgress(r, todayDay)).toEqual(mandalaProgress(refEntries, r, todayDay))
	}
}

describe('LogIndex', () => {
	const routines: Routine[] = [
		{
			id: 'rt1',
			practiceId: 'shambhavi' as PracticeId,
			timesPerDay: 2,
			since: '2026-12-01' as LocalDate,
			mandala: { startDate: '2026-12-01' as LocalDate, days: 40 },
		},
		{
			id: 'rt2',
			practiceId: 'surya-kriya' as PracticeId,
			timesPerDay: 1,
			since: '2026-12-01' as LocalDate,
		},
	]

	it('fast instant parser matches Date.parse across positive, negative, and zero offsets', () => {
		const samples = [
			'2026-12-08T06:10:00+08:00',
			'2026-01-01T00:00:00+00:00',
			'2026-06-15T23:59:59-05:30',
			'2024-02-29T12:34:56+14:00',
			'2025-12-31T23:30:00-12:00',
		] as LocalDateTime[]
		for (const s of samples) {
			expect(instant(s)).toBe(Date.parse(s))
		}
	})

	it('incremental applyRevisions matches fresh rebuild across creates, edits, deletes, conflicts, restores, and duplicates', () => {
		const index = buildLogIndex([], SEED_CATALOG)
		const all: Revision[] = []
		const apply = (added: readonly Revision[]) => {
			all.push(...added)
			index.applyRevisions(added)
			// Prime totals so subsequent edits test incremental bucket recomputation.
			index.totals('week')
			index.totals('month')
		}

		// 1. Create entries across multiple days and practices (including year boundary week).
		const r1 = revise.createEntry(draft('shambhavi', '2026-12-07T06:00:00+08:00', { 'shambhavi/times': 1 }, 'calm'), devA('2026-12-06T22:01:00.000Z'))
		const r2 = revise.createEntry(draft('shambhavi', '2026-12-07T18:00:00+08:00', { 'shambhavi/times': 1 }), devA('2026-12-07T10:01:00.000Z'))
		const r3 = revise.createEntry(draft('surya-kriya', '2026-12-08T06:15:00+08:00', { 'surya-kriya/cycles': 1 }), devA('2026-12-07T22:16:00.000Z'))
		const r4 = revise.createEntry(
			draft('yogasanas', '2026-12-08T07:00:00+08:00', { 'yogasanas/postures': 65, 'yogasanas/seconds': 15 }),
			devA('2026-12-07T23:01:00.000Z'),
		)
		const r5 = revise.createEntry(draft('shoonya', '2025-12-29T07:00:00+08:00', { 'shoonya/minutes': 15 }), devA('2025-12-28T23:01:00.000Z'))
		apply([r1, r2, r3, r4, r5])
		assertParity(all, routines, '2026-12-08' as LocalDate)
		expect(index.totals('week')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'week'))
		expect(index.totals('month')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'month'))

		// 2. Duplicate logged from another device within 30 minutes (even in a different UTC offset!).
		const dup = revise.createEntry(draft('surya-kriya', '2026-12-07T22:30:00+00:00', { 'surya-kriya/cycles': 1 }), devB('2026-12-07T22:31:00.000Z'))
		apply([dup])
		expect(index.duplicates).toHaveLength(1)
		expect(index.duplicates).toEqual(findDuplicates(all))

		// 3. Answer duplicate as different-sessions.
		const ans = revise.answerDuplicate([r3], [dup], 'different-sessions', devA('2026-12-07T22:40:00.000Z'))
		apply([ans])
		expect(index.duplicates).toHaveLength(0)
		expect(index.duplicates).toEqual(findDuplicates(all))

		// 4. Create a conflict by editing r4 on two devices from the same parent.
		const editA = revise.editEntry(
			[r4],
			draft('yogasanas', '2026-12-08T07:00:00+08:00', { 'yogasanas/postures': 65, 'yogasanas/seconds': 20 }, 'held longer'),
			devA('2026-12-07T23:10:00.000Z'),
		)
		const editB = revise.editEntry(
			[r4],
			draft('yogasanas', '2026-12-09T07:00:00+08:00', { 'yogasanas/postures': 30, 'yogasanas/seconds': 15 }, 'short'),
			devB('2026-12-07T23:15:00.000Z'),
		)
		apply([editA, editB])
		expect(index.openConflicts).toHaveLength(1)
		expect(index.conflicts).toEqual(findConflicts(all))
		expect(index.totals('week')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'week'))
		expect(index.totals('month')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'month'))

		// 5. Settle the conflict by restoring editA.
		const restored = revise.restoreRevision(index.history(r4.entryId), editA.revisionId, devA('2026-12-07T23:20:00.000Z'))
		apply(restored)
		expect(index.openConflicts).toHaveLength(0)
		expect(index.conflicts).toEqual(findConflicts(all))
		expect(index.totals('week')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'week'))
		expect(index.totals('month')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'month'))

		// 6. Delete r5 (which empties its day 2025-12-29 and its ISO week 2026-W01).
		const del5 = revise.deleteEntry(index.history(r5.entryId), devA('2026-12-08T00:00:00.000Z'))
		apply([del5])
		expect(index.dayEntries('2025-12-29' as LocalDate)).toHaveLength(0)
		expect(index.days).not.toContain('2025-12-29')
		expect(index.totals('week')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'week'))
		expect(index.totals('month')).toEqual(totals(currentEntries(all), SEED_CATALOG, 'month'))
		expect(index.currentEntries).toEqual(currentEntries(all))
		assertParity(all, routines, '2026-12-08' as LocalDate)
	})

	it('paginates History in descending day order and filters by practice and text query', () => {
		const revs: Revision[] = []
		for (let i = 0; i < 65; i++) {
			const day = `2026-11-${String(1 + (i % 25)).padStart(2, '0')}`
			const hour = String(6 + Math.floor(i / 25)).padStart(2, '0')
			revs.push(
				revise.createEntry(
					draft(
						i % 3 === 0 ? 'surya-kriya' : 'shambhavi',
						`${day}T${hour}:10:00+08:00`,
						i % 3 === 0 ? { 'surya-kriya/cycles': 1 } : { 'shambhavi/times': 1 },
						i === 10 ? 'morning rainbow' : '',
					),
					devA(`2026-12-01T00:00:${String(i % 60).padStart(2, '0')}.000Z`),
				),
			)
		}
		const index = buildLogIndex(revs, SEED_CATALOG)
		const refDays = entriesByDay(currentEntries(revs))

		const page1 = index.historyPage({ limit: 20, locale: 'en' })
		expect(page1.totalMatches).toBe(65)
		expect(page1.shownCount).toBe(20)
		expect(page1.hasMore).toBe(true)
		const flatPage1 = page1.days.flatMap((d) => d.entries)
		expect(flatPage1).toEqual(refDays.flatMap((d) => d.entries).slice(0, 20))

		const allPage = index.historyPage({ limit: 100, locale: 'en' })
		expect(allPage.hasMore).toBe(false)
		expect(allPage.days).toEqual(refDays)

		const filtered = index.historyPage({ practiceId: 'surya-kriya' as PracticeId, limit: 10, locale: 'en' })
		expect(filtered.totalMatches).toBe(22)
		expect(filtered.shownCount).toBe(10)
		expect(filtered.hasMore).toBe(true)

		const searched = index.historyPage({ query: 'rainbow', limit: 10, locale: 'en' })
		expect(searched.totalMatches).toBe(1)
		expect(searched.shownCount).toBe(1)
		expect(searched.hasMore).toBe(false)
	})

	it('computes warmupWarning using only same-day entries and supports date ranges and delta revisionsSince', () => {
		const sk = revise.createEntry(draft('surya-kriya', '2026-12-08T06:00:00+08:00', { 'surya-kriya/cycles': 1 }), devA('2026-12-07T22:01:00.000Z'))
		const sh = revise.createEntry(draft('shoonya', '2026-12-09T07:00:00+08:00', { 'shoonya/minutes': 15 }), devA('2026-12-08T23:01:00.000Z'))
		const index = buildLogIndex([sk, sh], SEED_CATALOG)

		const ssAfterSk = draft('surya-shakti', '2026-12-08T06:30:00+08:00', { 'surya-shakti/slow/cycles': 0, 'surya-shakti/fast/cycles': 6 })
		const ssNextDay = draft('surya-shakti', '2026-12-09T06:30:00+08:00', { 'surya-shakti/slow/cycles': 0, 'surya-shakti/fast/cycles': 6 })
		expect(index.warmupWarning(ssAfterSk)).toBeNull()
		expect(index.warmupWarning(ssNextDay)).toBe(warmupWarning(ssNextDay, index.currentEntries))

		expect(index.entriesInDateRange('2026-12-08' as LocalDate, '2026-12-08' as LocalDate).map((e) => e.entryId)).toEqual([sk.entryId])
		expect(index.revisionsSince('2026-12-08T00:00:00.000Z' as UtcDateTime).map((r) => r.revisionId)).toEqual([sh.revisionId])
		expect(isoWeek('2025-12-29' as LocalDate)).toBe('2026-W01')
	})

	it('deduplicates repeated revisionIds and ignores unknown RevisionIds gracefully', () => {
		const r1 = revise.createEntry(draft('shambhavi', '2026-12-08T06:00:00+08:00', { 'shambhavi/times': 1 }), devA('2026-12-07T22:01:00.000Z'))
		const index = buildLogIndex([r1, r1], SEED_CATALOG)
		expect(index.revisionCount).toBe(1)
		expect(index.applyRevisions([r1])).toBe(0)
		expect(index.history('e000000000000' as EntryId)).toEqual([])
		expect(index.winners.get('e000000000000' as EntryId)).toBeUndefined()
		expect(r1.revisionId).toBe(r1.revisionId as RevisionId)
	})

	it('sorts entriesInDateRange by UTC instant across extreme timezone offsets and keeps PracticeId "all" distinct from unfiltered', () => {
		const dec9EarlyUtc = revise.createEntry(draft('shoonya', '2026-12-09T00:30:00+14:00', { 'shoonya/minutes': 15 }), devA('2026-12-08T10:31:00.000Z'))
		const dec8LateUtc = revise.createEntry(draft('all', '2026-12-08T23:30:00-10:00', { 'all/minutes': 10 }), devA('2026-12-09T09:31:00.000Z'))
		const index = buildLogIndex([dec8LateUtc, dec9EarlyUtc], SEED_CATALOG)

		const ordered = index.entriesInDateRange()
		expect(ordered.map((e) => e.entryId)).toEqual([dec9EarlyUtc.entryId, dec8LateUtc.entryId])

		const onlyAllPractice = index.historyPage({ practiceId: 'all' as PracticeId })
		expect(onlyAllPractice.totalMatches).toBe(1)
		expect(onlyAllPractice.days[0]?.entries[0]?.entryId).toBe(dec8LateUtc.entryId)

		const unfiltered = index.historyPage({})
		expect(unfiltered.totalMatches).toBe(2)
	})
})
