import { describe, expect, it, vi } from 'vitest'
import { SEED_CATALOG } from '../domain/catalog'
import { currentEntries, winningRevisions } from '../domain/entries'
import type { DeviceId, EntryDraft, EntryId, LocalDateTime, MeasureKey, PracticeId, Revision, RevisionId } from '../domain/types'
import { decodeWindows1252, encodeUtf8 } from '../platform/encoding'
import { encodeLogCsv, parseLogCsv, type ParsedLog, type ParsedRow } from './csv'
import { findConflicts, findDuplicates, planImport } from './merge'
import { answerDuplicate, createEntry, deleteEntry, editEntry, restoreRevision } from './revise'

const NAGA = 'sck/naga/repetitions' as MeasureKey
const MAHATH = 'sck/mahath-prana/repetitions' as MeasureKey
const SHOONYA_MIN = 'shoonya/minutes' as MeasureKey

const sck = (naga: number, note = ''): EntryDraft => ({
	practiceId: 'sck' as PracticeId,
	performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
	values: { [MAHATH]: 15, [NAGA]: naga },
	note,
})

const shoonya = (time: string): EntryDraft => ({
	practiceId: 'shoonya' as PracticeId,
	performedAt: `2026-12-08T${time}:00+08:00` as LocalDateTime,
	values: { [SHOONYA_MIN]: 15 },
	note: '',
})

const PHONE = 'd0000000001' as DeviceId
const LAPTOP = 'd0000000002' as DeviceId
const at = (iso: string, device: string, deviceId: DeviceId) => ({ now: new Date(iso), device, deviceId })
const phone = (iso: string) => at(iso, 'phone', PHONE)
const laptop = (iso: string) => at(iso, 'laptop', LAPTOP)

/** A file exported from a device holding `revisions`, read back with every row intact. */
const exported = (revisions: readonly Revision[], extra: readonly ParsedRow[] = []): ParsedLog => ({
	rows: [...revisions.map((revision, i): ParsedRow => ({ kind: 'intact', line: i + 2, revision })), ...extra],
	errors: [],
})

/** Plans an import and applies it, as the app does after the Practitioner confirms. */
const importInto = (local: readonly Revision[], file: ParsedLog, ctx = laptop('2026-12-08T01:00:00.000Z')) => {
	const plan = planImport(local, file, SEED_CATALOG, ctx)
	return { plan, after: [...local, ...plan.incoming, ...plan.spreadsheetEdits] }
}

const winners = (revisions: readonly Revision[]) =>
	[...winningRevisions(revisions).values()].map((r) => r.revisionId).sort()

/**
 * ADR 0001 scenario: the phone logs SCK with Naga Kriya 8 and the laptop imports it.
 * Offline, the phone edits Naga 8 to 6 and the laptop deletes the same Entry.
 */
function nagaConflict() {
	const first = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
	const phoneEdit = editEntry([first], sck(6), phone('2026-12-07T23:00:00.000Z'))
	const laptopDelete = deleteEntry([first], laptop('2026-12-07T23:30:00.000Z'))
	return { first, phoneEdit, laptopDelete, phoneLog: [first, phoneEdit], laptopLog: [first, laptopDelete] }
}

describe('merging two devices', () => {
	it('gives identical winners in either order and reports one Conflict', () => {
		const { first, phoneEdit, laptopDelete, phoneLog, laptopLog } = nagaConflict()
		const onLaptop = importInto(laptopLog, exported(phoneLog)).after
		const onPhone = importInto(phoneLog, exported(laptopLog), phone('2026-12-08T01:00:00.000Z')).after

		expect(winners(onLaptop)).toEqual(winners(onPhone))
		expect(winningRevisions(onPhone).get(first.entryId)).toEqual(laptopDelete)

		for (const log of [onLaptop, onPhone]) {
			const conflicts = findConflicts(log)
			expect(conflicts).toHaveLength(1)
			expect(conflicts[0]).toMatchObject({ entryId: first.entryId, parentRevisionId: first.revisionId })
			expect(conflicts[0]?.revisions.map((r) => r.revisionId)).toEqual([laptopDelete.revisionId, phoneEdit.revisionId])
		}
	})

	it('restoring the losing edit makes it the winner, and the restore merges back', () => {
		const { first, phoneEdit, phoneLog, laptopLog } = nagaConflict()
		const onPhone = importInto(phoneLog, exported(laptopLog), phone('2026-12-08T01:00:00.000Z')).after
		const restored = restoreRevision(onPhone.filter((r) => r.entryId === first.entryId), phoneEdit.revisionId, phone('2026-12-08T01:05:00.000Z'))
		const phoneAfter = [...onPhone, ...restored]
		expect(currentEntries(phoneAfter).map((e) => e.values[NAGA])).toEqual([6])

		const { plan, after } = importInto(laptopLog, exported(phoneAfter))
		expect(plan.changes).toContainEqual({ entryId: first.entryId, practiceId: 'sck', field: 'deleted', before: true, after: false })
		expect(currentEntries(after).map((e) => e.values[NAGA])).toEqual([6])
	})
})

describe('planImport', () => {
	it('plans nothing when the same file is imported a second time', () => {
		const phoneFirst = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const phoneShoonya = createEntry(shoonya('06:30'), phone('2026-12-07T22:45:00.000Z'))
		const laptopLocal = [createEntry(shoonya('19:00'), laptop('2026-12-08T11:20:00.000Z')), phoneFirst]
		const file = exported([phoneShoonya], [
			{ kind: 'edited', line: 3, found: { ...phoneFirst, values: { ...phoneFirst.values, [NAGA]: 6 } } },
			{ kind: 'new', line: 4, draft: shoonya('20:00'), deleted: false },
		])

		const first = importInto(laptopLocal, file)
		expect(first.plan.incoming).toEqual([phoneShoonya])
		expect(first.plan.spreadsheetEdits).toHaveLength(2)

		const second = planImport(first.after, file, SEED_CATALOG, laptop('2026-12-08T02:00:00.000Z'))
		expect(second.incoming).toEqual([])
		expect(second.spreadsheetEdits).toEqual([])
		expect(second.changes).toEqual([])
		expect(second.alreadyPresent).toBe(2)
		expect(second.unchangedEditedRows).toBe(1)
	})

	it('turns a spreadsheet change of Naga 8 to 6 into one spreadsheetEdit and one FieldChange', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const file: ParsedLog = {
			rows: [{ kind: 'edited', line: 2, found: { ...original, values: { ...original.values, [NAGA]: 6 } } }],
			errors: [],
		}
		const plan = planImport([original], file, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))

		expect(plan.spreadsheetEdits).toHaveLength(1)
		expect(plan.spreadsheetEdits[0]).toMatchObject({
			entryId: original.entryId,
			parentRevisionId: original.revisionId,
			recordedAt: '2026-12-08T01:00:00.000Z',
			device: 'laptop',
			deviceId: LAPTOP,
			deleted: false,
			values: { [MAHATH]: 15, [NAGA]: 6 },
		})
		expect(plan.changes).toEqual([{ entryId: original.entryId, practiceId: 'sck', field: NAGA, before: 8, after: 6 }])
		expect(plan.warnings).toEqual([])
	})

	it('counts an edited row that matches the current winner as unchanged', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const plan = planImport([original], { rows: [{ kind: 'edited', line: 2, found: original }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.unchangedEditedRows).toBe(1)
		expect(plan.spreadsheetEdits).toEqual([])
	})

	it('applies the cells changed in an older row to the current version, and warns', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const newer = editEntry([original], sck(8, 'felt light'), phone('2026-12-07T23:00:00.000Z'))
		const file: ParsedLog = {
			rows: [{ kind: 'edited', line: 7, found: { ...original, values: { ...original.values, [NAGA]: 6 } } }],
			errors: [],
		}
		const plan = planImport([original, newer], file, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.spreadsheetEdits).toHaveLength(1)
		expect(plan.spreadsheetEdits[0]).toMatchObject({ parentRevisionId: newer.revisionId, note: 'felt light', values: { [MAHATH]: 15, [NAGA]: 6 } })
		expect(plan.warnings).toHaveLength(1)
		expect(plan.warnings[0]?.line).toBe(7)
		expect(plan.warnings[0]?.message).toMatch(/older version/)
	})

	it('writes a delete for an edited row marked deleted', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const plan = planImport([original], { rows: [{ kind: 'edited', line: 2, found: { ...original, deleted: true } }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.spreadsheetEdits[0]).toMatchObject({ deleted: true, values: {}, note: '', parentRevisionId: original.revisionId })
		expect(plan.changes).toEqual([{ entryId: original.entryId, practiceId: 'sck', field: 'deleted', before: false, after: true }])
	})

	it('creates an Entry for a new row and lists each field with before = null', () => {
		const plan = planImport([], { rows: [{ kind: 'new', line: 2, draft: shoonya('06:30'), deleted: false }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.spreadsheetEdits).toHaveLength(1)
		const created = plan.spreadsheetEdits[0]
		expect(created).toMatchObject({ parentRevisionId: null, device: 'laptop', deviceId: LAPTOP, practiceId: 'shoonya', values: { [SHOONYA_MIN]: 15 } })
		const entryId = created?.entryId
		expect(plan.changes).toEqual([
			{ entryId, practiceId: 'shoonya', field: 'practiceId', before: null, after: 'shoonya' },
			{ entryId, practiceId: 'shoonya', field: 'performedAt', before: null, after: '2026-12-08T06:30:00+08:00' },
			{ entryId, practiceId: 'shoonya', field: 'note', before: null, after: '' },
			{ entryId, practiceId: 'shoonya', field: SHOONYA_MIN, before: null, after: 15 },
		])
	})

	it('only warns about a new row marked deleted', () => {
		const plan = planImport([], { rows: [{ kind: 'new', line: 5, draft: shoonya('06:30'), deleted: true }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.spreadsheetEdits).toEqual([])
		expect(plan.changes).toEqual([])
		expect(plan.warnings.map((w) => w.line)).toEqual([5])
	})

	it('lists Entries changed by incoming Revisions', () => {
		const { first, phoneLog } = nagaConflict()
		const plan = planImport([first], exported(phoneLog), SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.alreadyPresent).toBe(1)
		expect(plan.changes).toEqual([{ entryId: first.entryId, practiceId: 'sck', field: NAGA, before: 8, after: 6 }])
	})

	it('keeps the local copy of a revisionId whose content differs, and warns', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const altered = { ...original, note: 'changed' }
		const plan = planImport([original], exported([altered]), SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([])
		expect(plan.alreadyPresent).toBe(1)
		expect(plan.changes).toEqual([])
		expect(plan.warnings).toHaveLength(1)
	})

	it('warns when a note gains "?" where it had Tamil text', () => {
		const original = createEntry(sck(8, 'நன்று'), phone('2026-12-07T22:15:00.000Z'))
		const plan = planImport([original], { rows: [{ kind: 'edited', line: 2, found: { ...original, note: '?????' } }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.warnings).toHaveLength(1)
		expect(plan.warnings[0]?.message).toMatch(/\?/)
		expect(plan.changes).toEqual([{ entryId: original.entryId, practiceId: 'sck', field: 'note', before: 'நன்று', after: '?????' }])
	})

	it('warns when performedAt keeps its clock time but changes offset', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const found = { ...original, performedAt: '2026-12-08T06:10:00+00:00' as LocalDateTime }
		const plan = planImport([original], { rows: [{ kind: 'edited', line: 2, found }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.warnings).toHaveLength(1)
		expect(plan.warnings[0]?.message).toMatch(/offset/)
	})

	it('warns about a value outside the allowed set and an unknown practice', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const plan = planImport(
			[original],
			{
				rows: [
					{ kind: 'edited', line: 2, found: { ...original, values: { ...original.values, [NAGA]: 5 } } },
					{ kind: 'new', line: 3, draft: { ...shoonya('06:30'), practiceId: 'kundalini' as PracticeId }, deleted: false },
				],
				errors: [],
			},
			SEED_CATALOG,
			laptop('2026-12-08T01:00:00.000Z'),
		)
		expect(plan.spreadsheetEdits).toHaveLength(2)
		expect(plan.warnings.map((w) => w.line)).toEqual([2, 3])
		expect(plan.warnings[0]?.message).toMatch(/4, 6, 8/)
		expect(plan.warnings[1]?.message).toMatch(/kundalini/)
	})
})

describe('findConflicts', () => {
	it('reports nothing for a straight line of edits', () => {
		const first = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const edit = editEntry([first], sck(6), phone('2026-12-07T23:00:00.000Z'))
		const again = editEntry([first, edit], sck(4), laptop('2026-12-07T23:30:00.000Z'))
		expect(findConflicts([first, edit, again])).toEqual([])
	})
})

describe('findDuplicates', () => {
	const phoneShoonya = createEntry(shoonya('06:30'), phone('2026-12-07T22:31:00.000Z'))

	it('pairs Shoonya at 06:30 on the phone and 06:32 on the laptop', () => {
		const laptopShoonya = createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z'))
		expect(findDuplicates([laptopShoonya, phoneShoonya])).toEqual([{ a: phoneShoonya, b: laptopShoonya }])
	})

	it('does not pair 06:30 with 07:10', () => {
		const laptopShoonya = createEntry(shoonya('07:10'), laptop('2026-12-07T23:11:00.000Z'))
		expect(findDuplicates([phoneShoonya, laptopShoonya])).toEqual([])
	})

	it('does not pair two Entries from one device', () => {
		const second = createEntry(shoonya('06:32'), phone('2026-12-07T22:33:00.000Z'))
		expect(findDuplicates([phoneShoonya, second])).toEqual([])
	})

	it('does not pair Entries 10 minutes apart from one device renamed between them', () => {
		const pixelShoonya = createEntry(shoonya('06:40'), at('2026-12-07T22:41:00.000Z', 'pixel', PHONE))
		expect(findDuplicates([phoneShoonya, pixelShoonya])).toEqual([])
	})

	it('pairs Entries 10 minutes apart from two devices that share a name', () => {
		const otherPhone = createEntry(shoonya('06:40'), at('2026-12-07T22:41:00.000Z', 'phone', 'd0000000003' as DeviceId))
		expect(findDuplicates([phoneShoonya, otherPhone])).toEqual([{ a: phoneShoonya, b: otherPhone }])
	})

	it('uses the device of the first Revision, even after another device edits', () => {
		const laptopShoonya = createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z'))
		const phoneEditsLaptopEntry = editEntry([laptopShoonya], { ...shoonya('06:33'), note: 'fixed time' }, phone('2026-12-07T23:00:00.000Z'))
		expect(findDuplicates([phoneShoonya, laptopShoonya, phoneEditsLaptopEntry])).toHaveLength(1)
	})

	it('deletes the same Entry when each device answers same-session separately', () => {
		const laptopShoonya = createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z'))
		const both = [phoneShoonya, laptopShoonya]
		const phoneAnswer = answerDuplicate([phoneShoonya], [laptopShoonya], 'same-session', phone('2026-12-07T23:00:00.000Z'))
		const laptopAnswer = answerDuplicate([laptopShoonya], [phoneShoonya], 'same-session', laptop('2026-12-07T23:05:00.000Z'))
		expect(phoneAnswer.entryId).toBe(laptopAnswer.entryId)

		const merged = importInto([...both, laptopAnswer], exported([...both, phoneAnswer])).after
		const smaller = phoneShoonya.entryId < laptopShoonya.entryId ? phoneShoonya.entryId : laptopShoonya.entryId
		expect(currentEntries(merged).map((e) => e.entryId)).toEqual([smaller])
		expect(findDuplicates(merged)).toEqual([])
	})

	it('keeps one Entry when a device moved one side before answering same-session and the other device had not seen the move', () => {
		for (const [aId, bId] of [
			['e000000000001', 'e000000000002'],
			['e000000000002', 'e000000000001'],
		] as [EntryId, EntryId][]) {
			const a = { ...createEntry(shoonya('06:30'), phone('2026-12-07T22:31:00.000Z')), entryId: aId }
			const b = { ...createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z')), entryId: bId }
			const aMoved = editEntry([a], shoonya('06:35'), phone('2026-12-07T23:00:00.000Z'))
			const phoneAnswer = answerDuplicate([a, aMoved], [b], 'same-session', phone('2026-12-07T23:01:00.000Z'))
			const laptopAnswer = answerDuplicate([b], [a], 'same-session', laptop('2026-12-07T23:02:00.000Z'))

			const merged = importInto([a, b, laptopAnswer], exported([a, b, aMoved, phoneAnswer])).after
			expect(currentEntries(merged).map((e) => e.entryId)).toEqual([aId < bId ? aId : bId])
		}
	})

	it('stops reporting a pair answered different-sessions', () => {
		const laptopShoonya = createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z'))
		const answer = answerDuplicate([phoneShoonya], [laptopShoonya], 'different-sessions', phone('2026-12-07T23:00:00.000Z'))
		const log = [phoneShoonya, laptopShoonya, answer]
		expect(currentEntries(log)).toHaveLength(2)
		expect(findDuplicates(log)).toEqual([])
	})
})

// ---- Regression tests from the sync review ----

/** Exports `revisions` to Log CSV text, runs `transform` on it as a spreadsheet would, and parses it back. */
async function roundTrip(revisions: readonly Revision[], transform: (csv: string) => string = (s) => s): Promise<ParsedLog> {
	return parseLogCsv(transform(await encodeLogCsv(revisions, SEED_CATALOG)), SEED_CATALOG)
}

const dropMilliseconds = (csv: string) => csv.replace(/(\d\d:\d\d:\d\d)\.\d{3}Z/g, '$1Z')

describe('open Conflicts', () => {
	it('stay open when one side edited the Entry again before syncing, and offer the other side to restore', async () => {
		const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const p1 = editEntry([first], sck(6), phone('2026-12-07T23:00:00.000Z'))
		const p2 = editEntry([first, p1], sck(6, 'felt good'), phone('2026-12-07T23:05:00.000Z'))
		const l1 = editEntry([first], sck(4), laptop('2026-12-07T23:02:00.000Z'))
		const onLaptop = importInto([first, l1], await roundTrip([first, p1, p2])).after

		const [conflict] = findConflicts(onLaptop)
		expect(conflict?.losing.map((r) => r.revisionId)).toEqual([l1.revisionId])

		const restored = restoreRevision(onLaptop.filter((r) => r.entryId === first.entryId), l1.revisionId, laptop('2026-12-08T02:00:00.000Z'))
		const after = [...onLaptop, ...restored]
		expect(winningRevisions(after).get(first.entryId)?.values[NAGA]).toBe(4)
		expect(findConflicts(after).every((c) => c.losing.length === 0)).toBe(true)
	})

	it('close after a restore of the losing side, on both devices', () => {
		const { first, phoneEdit, laptopDelete, phoneLog, laptopLog } = nagaConflict()
		const onPhone = importInto(phoneLog, exported(laptopLog), phone('2026-12-08T01:00:00.000Z')).after
		expect(findConflicts(onPhone)[0]?.losing).toEqual([phoneEdit])

		const restored = restoreRevision(onPhone.filter((r) => r.entryId === first.entryId), phoneEdit.revisionId, phone('2026-12-08T01:05:00.000Z'))
		const phoneAfter = [...onPhone, ...restored]
		expect(findConflicts(phoneAfter)[0]?.losing).toEqual([])
		const laptopAfter = importInto([...laptopLog], exported(phoneAfter)).after
		expect(findConflicts(laptopAfter)[0]?.losing).toEqual([])
		expect(winningRevisions(laptopAfter).get(first.entryId)?.values[NAGA]).toBe(6)
		expect(laptopDelete.deleted).toBe(true)
	})

	it('close after keeping the current side', () => {
		const { first, laptopDelete, phoneLog, laptopLog } = nagaConflict()
		const onPhone = importInto(phoneLog, exported(laptopLog), phone('2026-12-08T01:00:00.000Z')).after
		const kept = restoreRevision(onPhone.filter((r) => r.entryId === first.entryId), laptopDelete.revisionId, phone('2026-12-08T01:05:00.000Z'))
		const after = [...onPhone, ...kept]
		expect(findConflicts(after)[0]?.losing).toEqual([])
		expect(winningRevisions(after).get(first.entryId)?.deleted).toBe(true)
	})
})

describe('findConflicts with identical content', () => {
	it('reports nothing when two devices answer Same session for the same pair', () => {
		const phoneShoonya = createEntry(shoonya('06:30'), phone('2026-12-07T22:31:00.000Z'))
		const laptopShoonya = createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z'))
		const phoneAnswer = answerDuplicate([phoneShoonya], [laptopShoonya], 'same-session', phone('2026-12-07T23:00:00.000Z'))
		const laptopAnswer = answerDuplicate([laptopShoonya], [phoneShoonya], 'same-session', laptop('2026-12-07T23:05:00.000Z'))
		expect(findConflicts([phoneShoonya, laptopShoonya, phoneAnswer, laptopAnswer])).toEqual([])
	})

	it('reports nothing when two devices answer Different sessions for the same pair', () => {
		const a = createEntry(shoonya('06:30'), phone('2026-12-07T22:31:00.000Z'))
		const b = createEntry(shoonya('06:40'), laptop('2026-12-07T22:41:00.000Z'))
		const onPhone = answerDuplicate([a], [b], 'different-sessions', phone('2026-12-08T01:00:00.000Z'))
		const onLaptop = answerDuplicate([a], [b], 'different-sessions', laptop('2026-12-08T02:00:00.000Z'))
		expect(findConflicts([a, b, onPhone, onLaptop])).toEqual([])
		expect(findDuplicates([a, b, onPhone, onLaptop])).toEqual([])
	})
})

describe('planImport of spreadsheet edits', () => {
	it('applies a Find and Replace that hit a superseded row to the current version only, in either row order', async () => {
		const original = createEntry({ ...sck(8, 'after shambavi'), performedAt: '2026-12-08T07:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:10:00.123Z'))
		const edit = editEntry([original], { ...sck(6, 'after shambavi'), performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:20:00.456Z'))
		const log = [original, edit]
		const file = await roundTrip(log, (s) => s.replaceAll('shambavi', 'Shambhavi'))
		const reversed: ParsedLog = { rows: [...file.rows].reverse(), errors: [] }

		for (const parsed of [file, reversed]) {
			const { plan, after } = importInto(log, parsed, phone('2026-12-09T00:00:00.000Z'))
			expect(plan.spreadsheetEdits).toHaveLength(1)
			expect(winningRevisions(after).get(original.entryId)).toMatchObject({ performedAt: '2026-12-08T06:00:00+08:00', values: { [NAGA]: 6 }, note: 'after Shambhavi' })
			expect(plan.changes).toEqual([{ entryId: original.entryId, practiceId: 'sck', field: 'note', before: 'after shambavi', after: 'after Shambhavi' }])
			expect(findConflicts(after)).toEqual([])
		}
	})

	it('writes nothing when a spreadsheet only drops the milliseconds from every recordedAt', async () => {
		const original = createEntry({ ...sck(8), performedAt: '2026-12-08T07:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:10:00.123Z'))
		const edit = editEntry([original], { ...sck(6), performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:20:00.456Z'))
		const log = [original, edit]
		const { plan, after } = importInto(log, await roundTrip(log, dropMilliseconds), phone('2026-12-09T00:00:00.000Z'))
		expect(plan.spreadsheetEdits).toEqual([])
		expect(plan.unchangedEditedRows).toBe(2)
		expect(plan.warnings).toEqual([])
		expect(winningRevisions(after).get(original.entryId)).toBe(edit)
	})

	it('creates one Entry when two devices import the same new spreadsheet row', () => {
		const file: ParsedLog = { rows: [{ kind: 'new', line: 2, draft: shoonya('20:00'), deleted: false }], errors: [] }
		const onPhone = importInto([], file, phone('2026-12-08T13:00:00.000Z'))
		const onLaptop = importInto([], file, laptop('2026-12-08T13:05:00.000Z'))
		const merged = importInto(onLaptop.after, exported(onPhone.after)).after
		expect(currentEntries(merged)).toHaveLength(1)
		expect(findDuplicates(merged)).toEqual([])
		expect(findConflicts(merged)).toEqual([])
	})

	it('creates one Entry when devices in different zones import the same new row written without an offset', async () => {
		const csv = await encodeLogCsv([], SEED_CATALOG)
		const [header = ''] = csv.split('\r\n')
		const cells: Record<string, string> = { performedAt: '2026-12-08 20:00', practiceId: 'shoonya', [`m:${SHOONYA_MIN}`]: '15' }
		const row = header.replace(/^﻿/, '').split(',').map((column) => cells[column] ?? '')
		const text = `${header}\r\n${row.join(',')}\r\n`

		const importIn = async (zone: string, ctx: ReturnType<typeof phone>) => {
			vi.stubEnv('TZ', zone)
			try {
				return importInto([], await parseLogCsv(text, SEED_CATALOG), ctx)
			} finally {
				vi.unstubAllEnvs()
			}
		}
		const onPhone = await importIn('Asia/Singapore', phone('2026-12-08T13:00:00.000Z'))
		const onLaptop = await importIn('Asia/Kolkata', laptop('2026-12-08T13:05:00.000Z'))
		expect(onPhone.plan.spreadsheetEdits).toHaveLength(1)
		expect(onLaptop.plan.spreadsheetEdits).toHaveLength(1)

		const merged = importInto(onLaptop.after, exported(onPhone.after)).after
		expect(currentEntries(merged)).toHaveLength(1)
	})

	it('skips edited rows whose original this device lacks, in any row order, on every import, with no Conflict', async () => {
		const original = createEntry({ ...sck(8, 'after shambavi'), performedAt: '2026-12-08T07:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:10:00.123Z'))
		const edit = editEntry([original], { ...sck(6, 'after shambavi'), performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:20:00.456Z'))
		const file = await roundTrip([original, edit], (s) => s.replaceAll('shambavi', 'Shambhavi'))
		expect(file.rows.map((r) => r.kind)).toEqual(['edited', 'edited'])
		const reversed: ParsedLog = { rows: [...file.rows].reverse(), errors: [] }
		const skipped = `Row was edited from a version of Entry ${original.entryId} that this device does not have, so the changed cells are unknown. Skipped it. Import the file on the device that exported it, or import that device's Log here first.`

		for (const parsed of [file, reversed, file]) {
			const { plan, after } = importInto([], parsed, laptop('2026-12-09T00:00:00.000Z'))
			expect(plan.spreadsheetEdits).toEqual([])
			expect(after).toEqual([])
			expect(plan.warnings.filter((w) => w.message === skipped)).toHaveLength(2)
		}

		// The device that exported the file applies the edit, and the other device gets it by sync, with no Conflict.
		const onPhone = importInto([original, edit], file, phone('2026-12-09T00:00:00.000Z')).after
		expect(winningRevisions(onPhone).get(original.entryId)).toMatchObject({ performedAt: '2026-12-08T06:00:00+08:00', values: { [NAGA]: 6 }, note: 'after Shambhavi' })
		const onLaptop = importInto(importInto([], reversed, laptop('2026-12-09T00:05:00.000Z')).after, exported(onPhone)).after
		expect(currentEntries(onLaptop)).toEqual(currentEntries(onPhone))
		expect(findConflicts(onLaptop)).toEqual([])
		expect(planImport(onLaptop, file, SEED_CATALOG, laptop('2026-12-09T01:00:00.000Z')).spreadsheetEdits).toEqual([])
	})

	it('skips an edited row whose original this device lacks even when this device holds a newer version', async () => {
		const original = createEntry(sck(8, 'after shambavi'), phone('2026-12-07T23:10:00.000Z'))
		const file = await roundTrip([original], (s) => s.replaceAll('shambavi', 'Shambhavi'))
		const newer = { ...editEntry([original], sck(5, 'evening'), laptop('2026-12-08T00:00:00.000Z')), parentRevisionId: null }
		const { after, plan } = importInto([newer], file)
		expect(plan.spreadsheetEdits).toEqual([])
		expect(winningRevisions(after).get(original.entryId)).toMatchObject({ values: { [NAGA]: 5 }, note: 'evening' })
	})

	it('applies a spreadsheet edit on top of an offline edit in either sync order', async () => {
		const r = createEntry(sck(8, 'after shambavi'), phone('2026-12-07T23:10:00.000Z'))
		const file = await roundTrip([r], (s) => s.replaceAll('shambavi', 'Shambhavi'))
		const phoneAfter = importInto([r], file, phone('2026-12-08T00:00:00.000Z')).after
		const laptopEdit = editEntry([r], sck(7, 'after shambavi'), laptop('2026-12-08T00:30:00.000Z'))
		const fileFirst = importInto(importInto([r, laptopEdit], file, laptop('2026-12-08T01:00:00.000Z')).after, exported(phoneAfter), laptop('2026-12-08T01:10:00.000Z')).after
		const syncFirst = importInto(importInto([r, laptopEdit], exported(phoneAfter), laptop('2026-12-08T01:00:00.000Z')).after, file, laptop('2026-12-08T01:10:00.000Z')).after
		for (const result of [fileFirst, syncFirst]) {
			expect(winningRevisions(result).get(r.entryId)).toMatchObject({ values: { [NAGA]: 7 }, note: 'after Shambhavi' })
		}
	})

	it('applies edited rows in the order of their originals when a spreadsheet dropped milliseconds from recordedAt', async () => {
		// Both Revisions fall in one second, so only their originals tell which came first. Repeat for random revisionIds.
		for (let i = 0; i < 40; i++) {
			const o = createEntry(sck(8, 'after shambavi'), phone('2026-12-07T23:10:00.500Z'))
			const w = editEntry([o], sck(8, 'after shambavi, tired'), laptop('2026-12-07T23:05:00.000Z'))
			const file = await roundTrip([o, w], (s) => dropMilliseconds(s).replaceAll('shambavi', 'Shambhavi'))
			const { after } = importInto([o, w], file, phone('2026-12-09T00:00:00.000Z'))
			expect(winningRevisions(after).get(o.entryId)?.note).toBe('after Shambhavi, tired')
		}
	})

	it('does not reapply an imported row once the Entry was edited after that import', async () => {
		const o = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		for (const change of [(s: string) => s.replace(/,8,/, ',6,'), (s: string) => s.replace(/,0,phone,/, ',1,phone,')]) {
			const file = await roundTrip([o], change)
			const imported = importInto([o], file, phone('2026-12-08T00:00:00.000Z')).after
			const later = [...imported, editEntry(imported, sck(7), phone('2026-12-08T01:00:00.000Z'))]
			const again = planImport(later, file, SEED_CATALOG, phone('2026-12-08T02:00:00.000Z'))
			expect(again.spreadsheetEdits).toEqual([])
			expect(again.unchangedEditedRows).toBe(1)

			// A device that syncs that later edit before importing the file gets the same result.
			const laptopFirst = importInto([o], exported(later), laptop('2026-12-08T03:00:00.000Z')).after
			expect(planImport(laptopFirst, file, SEED_CATALOG, laptop('2026-12-08T04:00:00.000Z')).spreadsheetEdits).toEqual([])
		}
	})

	it('shows no Conflict when two devices made the same change and one edited again later', async () => {
		const o = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const file = await roundTrip([o], (s) => s.replace(/,8,/, ',6,'))
		const onPhone = importInto([o], file, phone('2026-12-08T00:00:00.000Z')).after
		const onLaptop = importInto([o], file, laptop('2026-12-08T00:05:00.000Z')).after
		const phoneLater = [...onPhone, editEntry(onPhone, sck(7), phone('2026-12-08T01:00:00.000Z'))]
		expect(findConflicts(importInto(onLaptop, exported(phoneLater), laptop('2026-12-08T02:00:00.000Z')).after)).toEqual([])

		const p6 = editEntry([o], sck(6), phone('2026-12-08T00:00:00.000Z'))
		const l6 = editEntry([o], sck(6), laptop('2026-12-08T00:05:00.000Z'))
		const p7 = editEntry([o, p6], sck(7), phone('2026-12-08T01:00:00.000Z'))
		expect(findConflicts(importInto([o, l6], exported([o, p6, p7]), laptop('2026-12-08T02:00:00.000Z')).after)).toEqual([])
	})

	it('counts the edited rows it skipped for lack of an original', async () => {
		const o = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const plan = planImport([], await roundTrip([o], (s) => s.replace(/,8,/, ',6,')), SEED_CATALOG, laptop('2026-12-08T00:00:00.000Z'))
		expect(plan.skippedEditedRows).toBe(1)
	})

	it('reports a concurrent edit back to an older value, and a concurrent delete after an Undo, as open Conflicts', () => {
		const x0 = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const x1 = editEntry([x0], sck(6), phone('2026-12-07T22:10:00.000Z'))
		const note = editEntry([x0, x1], sck(6, 'felt light'), laptop('2026-12-07T23:10:00.000Z'))
		const revert = editEntry([x0, x1], sck(8), phone('2026-12-07T23:00:00.000Z'))
		const reverted = importInto([x0, x1, note], exported([x0, x1, revert])).after
		expect(findConflicts(reverted).map((c) => c.losing)).toEqual([[revert]])

		const y0 = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const del = deleteEntry([y0], phone('2026-12-07T22:05:00.000Z'))
		const undo = restoreRevision([y0, del], y0.revisionId, phone('2026-12-07T22:10:00.000Z'))
		const line = [y0, del, ...undo]
		const edit = editEntry(line, sck(6), laptop('2026-12-07T23:10:00.000Z'))
		const later = deleteEntry(line, phone('2026-12-07T23:00:00.000Z'))
		const deletedThere = importInto([...line, edit], exported([...line, later])).after
		expect(findConflicts(deletedThere).map((c) => c.losing)).toEqual([[later]])
	})

	it('does not bring back a new row whose Entry was deleted after the first import', () => {
		const file: ParsedLog = { rows: [{ kind: 'new', line: 2, draft: shoonya('20:00'), deleted: false }], errors: [] }
		const first = importInto([], file, phone('2026-12-08T13:00:00.000Z')).after
		const [created] = first
		if (!created) throw new Error('nothing created')
		const deleted = [...first, deleteEntry(first, phone('2026-12-08T13:10:00.000Z'))]
		const again = planImport(deleted, file, SEED_CATALOG, phone('2026-12-08T13:20:00.000Z'))
		expect(again.spreadsheetEdits).toEqual([])
		expect(again.alreadyPresent).toBe(1)
	})

	it('treats one spreadsheet edit imported on two devices as one change', async () => {
		const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const file = await roundTrip([first], (s) => s.replace(/,8,/, ',6,'))
		const onPhone = importInto([first], file, phone('2026-12-09T00:00:00.000Z'))
		const onLaptop = importInto([first], file, laptop('2026-12-09T00:05:00.000Z'))
		const merged = importInto(onLaptop.after, exported(onPhone.after)).after
		expect(findConflicts(merged)).toEqual([])
		expect(currentEntries(merged).map((e) => e.values[NAGA])).toEqual([6])
	})

	it('shows an incoming edit to an Entry deleted here as a restore with the field changes', () => {
		const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const phoneDelete = deleteEntry([first], phone('2026-12-07T23:00:00.000Z'))
		const laptopEdit = editEntry([first], sck(6), laptop('2026-12-07T23:01:00.000Z'))
		const plan = planImport([first, phoneDelete], exported([first, laptopEdit]), SEED_CATALOG, phone('2026-12-08T01:00:00.000Z'))
		expect(plan.changes).toEqual([
			{ entryId: first.entryId, practiceId: 'sck', field: 'deleted', before: true, after: false },
			{ entryId: first.entryId, practiceId: 'sck', field: NAGA, before: 8, after: 6 },
		])
	})

	it('warns about an incoming Entry whose Practice is not in the Catalog', () => {
		const kapalbhati = createEntry({ ...shoonya('06:00'), practiceId: 'kapalbhati' as PracticeId, values: {} }, laptop('2026-12-07T22:00:00.000Z'))
		const plan = planImport([], exported([kapalbhati]), SEED_CATALOG, phone('2026-12-08T01:00:00.000Z'))
		expect(plan.warnings.map((w) => w.message)).toEqual([expect.stringMatching(/kapalbhati/)])
	})
})

describe('notes in other normalization forms', () => {
	it('round-trips a decomposed Tamil note to every device unchanged and quiet', async () => {
		const decomposed = 'நல்லது கொ'.normalize('NFD')
		const first = createEntry(sck(8, decomposed), phone('2026-12-07T22:00:00.789Z'))
		const onLaptop = importInto([], await roundTrip([first])).after
		expect(onLaptop).toEqual([first])

		const back = planImport([first], await roundTrip(onLaptop), SEED_CATALOG, phone('2026-12-09T00:00:00.000Z'))
		expect(back.warnings).toEqual([])
		const dropped = planImport([first], await roundTrip([first], dropMilliseconds), SEED_CATALOG, phone('2026-12-09T00:00:00.000Z'))
		expect(dropped.spreadsheetEdits).toEqual([])
		expect(dropped.changes).toEqual([])
	})

	it('treats a copy stored before notes were normalized as the same Revision', () => {
		const first = createEntry(sck(8, 'கொ'), phone('2026-12-07T22:00:00.789Z'))
		const legacy = { ...first, note: 'கொ'.normalize('NFD') }
		const plan = planImport([legacy], exported([first]), SEED_CATALOG, phone('2026-12-09T00:00:00.000Z'))
		expect(plan.warnings).toEqual([])
	})
})

describe('planImport of a file read as Windows-1252', () => {
	it('warns when a Tamil note comes back as its UTF-8 bytes read as Windows-1252', () => {
		const original = createEntry(sck(8, 'நல்லது'), phone('2026-12-07T22:15:00.000Z'))
		const garbled = decodeWindows1252(encodeUtf8('நல்லது'))
		const plan = planImport([original], { rows: [{ kind: 'edited', line: 2, found: { ...original, note: garbled } }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.warnings.map((w) => w.message)).toEqual([expect.stringMatching(/Windows-1252/)])
	})
})

describe('Revisions whose parentRevisionId leads back to themselves', () => {
	const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
	const rid = (s: string) => s as RevisionId
	const utc = (s: string) => s as Revision['recordedAt']
	const lineOf = (file: ParsedLog, r: Revision) => file.rows.find((x) => x.kind === 'intact' && x.revision.revisionId === r.revisionId)?.line

	it('are row errors at import and are not saved, while a missing parent stays legal', async () => {
		const selfParent = { ...first, parentRevisionId: first.revisionId }
		const a = { ...first, revisionId: rid('r000000000000000a'), parentRevisionId: rid('r000000000000000b'), recordedAt: utc('2026-12-07T22:01:00.000Z') }
		const b = { ...first, revisionId: rid('r000000000000000b'), parentRevisionId: rid('r000000000000000a'), recordedAt: utc('2026-12-07T22:02:00.000Z') }
		const orphan = { ...createEntry(shoonya('06:30'), laptop('2026-12-07T22:31:00.000Z')), parentRevisionId: rid('r00000000000000zz') }
		const file = await roundTrip([selfParent, a, b, orphan])
		expect(file.rows.every((r) => r.kind === 'intact')).toBe(true)

		const plan = planImport([], file, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([orphan])
		expect(plan.errors.map((e) => e.line).sort()).toEqual([lineOf(file, selfParent), lineOf(file, a), lineOf(file, b)].sort())
		expect(plan.errors.every((e) => /parentRevisionId/.test(e.message))).toBe(true)
	})

	it('reject an incoming Revision that closes a loop through a stored one', async () => {
		const x = { ...first, revisionId: rid('r000000000000000x'), parentRevisionId: rid('r000000000000000y') }
		const y = { ...first, revisionId: rid('r000000000000000y'), parentRevisionId: rid('r000000000000000x'), recordedAt: utc('2026-12-07T22:05:00.000Z') }
		const file = await roundTrip([y])
		const plan = planImport([x], file, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([])
		expect(plan.errors.map((e) => e.line)).toEqual([lineOf(file, y)])
	})

	it('do not stop findConflicts when already stored, and the branch below the loop stays restorable', () => {
		const selfParent = { ...first, parentRevisionId: first.revisionId }
		expect(findConflicts([selfParent])).toEqual([])

		const a = { ...first, revisionId: rid('r000000000000000a'), parentRevisionId: rid('r000000000000000b'), recordedAt: utc('2026-12-07T22:01:00.000Z') }
		const b = { ...first, revisionId: rid('r000000000000000b'), parentRevisionId: rid('r000000000000000a'), recordedAt: utc('2026-12-07T22:02:00.000Z') }
		const c = { ...first, revisionId: rid('r000000000000000c'), parentRevisionId: rid('r000000000000000a'), recordedAt: utc('2026-12-07T22:03:00.000Z'), values: { ...first.values, [NAGA]: 4 } }
		const w = { ...first, revisionId: rid('r000000000000000w'), recordedAt: utc('2026-12-07T23:00:00.000Z') }
		expect(findConflicts([w, a, b, c]).flatMap((conflict) => conflict.losing)).toEqual([c])
	})

	it('do not stop planImport when a stored delete is its own parent', () => {
		const loop = { ...first, deleted: true, values: {}, note: '', parentRevisionId: first.revisionId }
		const restored = editEntry([loop], sck(6), laptop('2026-12-07T23:00:00.000Z'))
		const plan = planImport([loop], exported([restored]), SEED_CATALOG, phone('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([restored])
		expect(plan.changes).toContainEqual({ entryId: first.entryId, practiceId: 'sck', field: 'deleted', before: true, after: false })
	})

	it('reject an incoming Revision whose parentRevisionId belongs to another Entry', async () => {
		const other = createEntry(shoonya('06:30'), laptop('2026-12-07T22:31:00.000Z'))
		const cross = { ...other, revisionId: rid('r0000000000000099'), parentRevisionId: first.revisionId, recordedAt: utc('2026-12-07T22:40:00.000Z') }
		const file = await roundTrip([cross])
		const plan = planImport([first, other], file, SEED_CATALOG, phone('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([])
		expect(plan.errors).toHaveLength(1)
		expect(plan.errors[0]?.message).toContain(first.revisionId)
	})
})

describe('re-importing a superseded spreadsheet edit after a later in-app edit', () => {
	it('keeps the later in-app edit instead of re-applying the older spreadsheet edit', async () => {
		const r1 = createEntry(sck(8, 'first'), phone('2026-12-07T22:00:00.000Z'))
		const r2 = editEntry([r1], sck(8, 'updated note'), phone('2026-12-07T22:10:00.000Z'))
		// Spreadsheet edits R1's Naga count from 8 to 6 while R2 is already current.
		const csv = (await encodeLogCsv([r1], SEED_CATALOG)).replace(',8,', ',6,')
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		const firstImport = planImport([r1, r2], parsed, SEED_CATALOG, phone('2026-12-07T22:20:00.000Z'))
		expect(firstImport.spreadsheetEdits).toHaveLength(1)
		const r3 = firstImport.spreadsheetEdits[0]!
		expect(r3.values[NAGA]).toBe(6)
		expect(r3.note).toBe('updated note')

		// Practitioner later edits R3 in-app to 4 repetitions, then re-imports the old CSV.
		const r4 = editEntry([r1, r2, r3], sck(4, 'updated note'), phone('2026-12-07T22:30:00.000Z'))
		const reimport = planImport([r1, r2, r3, r4], parsed, SEED_CATALOG, phone('2026-12-07T22:40:00.000Z'))
		expect(reimport.spreadsheetEdits).toEqual([])
		expect(reimport.unchangedEditedRows).toBe(1)
	})
})
