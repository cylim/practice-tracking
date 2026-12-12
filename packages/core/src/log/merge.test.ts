import { describe, expect, it, vi } from 'vitest'
import { SEED_CATALOG, SEED_CONFIG } from '../domain/catalog'
import { currentEntries, winningRevisions } from '../domain/entries'
import type { DeviceId, EntryDraft, EntryId, LocalDateTime, MeasureKey, PracticeId, Revision, RevisionId } from '../domain/types'
import { decodeWindows1252, encodeUtf8 } from '../platform/encoding'
import { encodeLogCsv, parseLogCsv, type ParsedLog, type ParsedRow } from './csv'
import { findConflicts, findDuplicates, planImport } from './merge'
import { answerDuplicate, createEntry, deleteEntry, editEntry, restoreRevision } from './revise'
import { encodeSyncJsonl, parseSyncJsonl } from './sync-file'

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

/** A Sync NDJSON file exported from a device holding `revisions`, read back with every row intact. */
const exported = (revisions: readonly Revision[], extra: readonly ParsedRow[] = []): ParsedLog => ({
	rows: [...revisions.map((revision, i): ParsedRow => ({ kind: 'intact', line: i + 2, revision })), ...extra],
	errors: [],
})

const csvRow = (line: number, entryId: EntryId, draft: EntryDraft, timeHadSeconds = true, tzExplicit = true): ParsedRow => ({
	kind: 'csv-entry',
	line,
	entryId,
	draft,
	timeHadSeconds,
	tzExplicit,
})

/** Plans an import and applies it, as the app does after the Practitioner confirms. */
const importInto = (local: readonly Revision[], file: ParsedLog, ctx = laptop('2026-12-08T01:00:00.000Z')) => {
	const plan = planImport(local, file, SEED_CATALOG, ctx)
	return { plan, after: [...local, ...plan.incoming, ...plan.spreadsheetEdits] }
}

const winners = (revisions: readonly Revision[]) =>
	[...winningRevisions(revisions).values()].map((r) => r.revisionId).sort()

function nagaConflict() {
	const first = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
	const phoneEdit = editEntry([first], sck(6), phone('2026-12-07T23:00:00.000Z'))
	const laptopDelete = deleteEntry([first], laptop('2026-12-07T23:30:00.000Z'))
	return { first, phoneEdit, laptopDelete, phoneLog: [first, phoneEdit], laptopLog: [first, laptopDelete] }
}

/** Exports live Entries to v2 CSV text, runs `transform` as a spreadsheet would, and parses it back. */
function roundTripCsv(revisions: readonly Revision[], transform: (csv: string) => string = (s) => s): ParsedLog {
	const live = currentEntries(revisions)
	return parseLogCsv(transform(encodeLogCsv(live, SEED_CATALOG)), SEED_CATALOG)
}

/** Exports full Revision history to v2 Sync NDJSON text and parses it back. */
function roundTripSync(revisions: readonly Revision[]): ParsedLog {
	return parseSyncJsonl(encodeSyncJsonl(revisions, SEED_CONFIG), SEED_CONFIG)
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
			csvRow(3, phoneFirst.entryId, sck(6)),
			{ kind: 'new', line: 4, draft: shoonya('20:00') },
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
			rows: [csvRow(2, original.entryId, sck(6))],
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

	it('counts an unchanged csv-entry row as unchanged, even when Excel drops non-zero seconds', () => {
		const original = createEntry(
			{ ...sck(8), performedAt: '2026-12-08T06:10:42+08:00' as LocalDateTime },
			phone('2026-12-07T22:15:00.000Z'),
		)
		const file: ParsedLog = {
			rows: [csvRow(2, original.entryId, { ...sck(8), performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime }, false, true)],
			errors: [],
		}
		const plan = planImport([original], file, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.unchangedEditedRows).toBe(1)
		expect(plan.spreadsheetEdits).toEqual([])
	})

	it('creates an Entry for a new row and lists each field with before = null', () => {
		const plan = planImport([], { rows: [{ kind: 'new', line: 2, draft: shoonya('06:30') }], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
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
		const plan = planImport([original], { rows: [csvRow(2, original.entryId, sck(8, '?????'))], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.warnings).toHaveLength(1)
		expect(plan.warnings[0]?.message).toMatch(/\?/)
		expect(plan.changes).toEqual([{ entryId: original.entryId, practiceId: 'sck', field: 'note', before: 'நன்று', after: '?????' }])
	})

	it('warns when performedAt keeps its clock time but changes offset', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const plan = planImport(
			[original],
			{ rows: [csvRow(2, original.entryId, { ...sck(8), performedAt: '2026-12-08T06:10:00+00:00' as LocalDateTime })], errors: [] },
			SEED_CATALOG,
			laptop('2026-12-08T01:00:00.000Z'),
		)
		expect(plan.warnings).toHaveLength(1)
		expect(plan.warnings[0]?.message).toMatch(/offset/)
	})

	it('warns about a value outside the allowed set and an unknown practice', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:15:00.000Z'))
		const plan = planImport(
			[original],
			{
				rows: [
					csvRow(2, original.entryId, sck(5)),
					{ kind: 'new', line: 3, draft: { ...shoonya('06:30'), practiceId: 'kundalini' as PracticeId } },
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
		expect(findDuplicates([phoneShoonya, laptopShoonya])).toEqual([{ a: phoneShoonya, b: laptopShoonya }])
	})

	it('ignores two Sessions on the same device or more than 30 minutes apart', () => {
		const sameDevice = createEntry(shoonya('06:35'), phone('2026-12-07T22:36:00.000Z'))
		const later = createEntry(shoonya('07:06'), laptop('2026-12-07T23:07:00.000Z'))
		expect(findDuplicates([phoneShoonya, sameDevice, later])).toEqual([])
	})

	it('does not pair a renamed device with itself', () => {
		const renamed = createEntry(shoonya('06:35'), at('2026-12-07T22:36:00.000Z', 'new phone name', PHONE))
		expect(findDuplicates([phoneShoonya, renamed])).toEqual([])
	})

	it('clears the pair after answering different-sessions or same-session', () => {
		const laptopShoonya = createEntry(shoonya('06:32'), laptop('2026-12-07T22:33:00.000Z'))
		const diff = answerDuplicate([phoneShoonya], [laptopShoonya], 'different-sessions', phone('2026-12-07T23:00:00.000Z'))
		expect(findDuplicates([phoneShoonya, laptopShoonya, diff])).toEqual([])

		const same = answerDuplicate([phoneShoonya], [laptopShoonya], 'same-session', phone('2026-12-07T23:00:00.000Z'))
		expect(findDuplicates([phoneShoonya, laptopShoonya, same])).toEqual([])
		expect(currentEntries([phoneShoonya, laptopShoonya, same])).toHaveLength(1)
	})
})

describe('open Conflicts', () => {
	it('stay open when one side edited the Entry again before syncing, and offer the other side to restore', () => {
		const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const p1 = editEntry([first], sck(6), phone('2026-12-07T23:00:00.000Z'))
		const p2 = editEntry([first, p1], sck(6, 'felt good'), phone('2026-12-07T23:05:00.000Z'))
		const l1 = editEntry([first], sck(4), laptop('2026-12-07T23:02:00.000Z'))
		const onLaptop = importInto([first, l1], roundTripSync([first, p1, p2])).after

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

describe('planImport of v2 spreadsheet edits', () => {
	it('applies Find and Replace on the exported live CSV cleanly without creating conflicts', () => {
		const original = createEntry({ ...sck(8, 'after shambavi'), performedAt: '2026-12-08T07:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:10:00.123Z'))
		const edit = editEntry([original], { ...sck(6, 'after shambavi'), performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime }, phone('2026-12-07T23:20:00.456Z'))
		const log = [original, edit]
		const file = roundTripCsv(log, (s) => s.replaceAll('shambavi', 'Shambhavi'))
		// Only the live Entry was exported to CSV (not superseded Revisions!).
		expect(file.rows).toHaveLength(1)

		const { plan, after } = importInto(log, file, phone('2026-12-09T00:00:00.000Z'))
		expect(plan.spreadsheetEdits).toHaveLength(1)
		expect(winningRevisions(after).get(original.entryId)).toMatchObject({ performedAt: '2026-12-08T06:00:00+08:00', values: { [NAGA]: 6 }, note: 'after Shambhavi' })
		expect(plan.changes).toEqual([{ entryId: original.entryId, practiceId: 'sck', field: 'note', before: 'after shambavi', after: 'after Shambhavi' }])
		expect(findConflicts(after)).toEqual([])
	})

	it('creates one Entry when two devices import the same new spreadsheet row', () => {
		const file: ParsedLog = { rows: [{ kind: 'new', line: 2, draft: shoonya('20:00') }], errors: [] }
		const onPhone = importInto([], file, phone('2026-12-08T13:00:00.000Z'))
		const onLaptop = importInto([], file, laptop('2026-12-08T13:05:00.000Z'))
		const merged = importInto(onLaptop.after, exported(onPhone.after)).after
		expect(currentEntries(merged)).toHaveLength(1)
		expect(findDuplicates(merged)).toEqual([])
		expect(findConflicts(merged)).toEqual([])
	})

	it('creates one Entry when devices in different zones import the same new row written without tz', () => {
		const text = 'date,time,tz,practice,minutes,values,note,entryId\r\n2026-12-08,20:00,,Shoonya Meditation,15,minutes=15,,\r\n'
		const importIn = (zone: string, ctx: ReturnType<typeof phone>) => {
			vi.stubEnv('TZ', zone)
			try {
				return importInto([], parseLogCsv(text, SEED_CATALOG), ctx)
			} finally {
				vi.unstubAllEnvs()
			}
		}
		const onPhone = importIn('Asia/Singapore', phone('2026-12-08T13:00:00.000Z'))
		const onLaptop = importIn('Asia/Kolkata', laptop('2026-12-08T13:05:00.000Z'))
		expect(onPhone.plan.spreadsheetEdits).toHaveLength(1)
		expect(onLaptop.plan.spreadsheetEdits).toHaveLength(1)

		const merged = importInto(onLaptop.after, exported(onPhone.after)).after
		expect(currentEntries(merged)).toHaveLength(1)
	})

	it('skips csv-entry rows whose Entry this device lacks', () => {
		const original = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const file = roundTripCsv([original], (s) => s.replace('naga/repetitions=8', 'naga/repetitions=6'))
		const plan = planImport([], file, SEED_CATALOG, laptop('2026-12-08T00:00:00.000Z'))
		expect(plan.spreadsheetEdits).toEqual([])
		expect(plan.skippedEditedRows).toBe(1)
		expect(plan.warnings).toHaveLength(1)
	})

	it('does not bring back a new row whose Entry was deleted after the first import', () => {
		const file: ParsedLog = { rows: [{ kind: 'new', line: 2, draft: shoonya('20:00') }], errors: [] }
		const first = importInto([], file, phone('2026-12-08T13:00:00.000Z')).after
		const deleted = [...first, deleteEntry(first, phone('2026-12-08T13:10:00.000Z'))]
		const again = planImport(deleted, file, SEED_CATALOG, phone('2026-12-08T13:20:00.000Z'))
		expect(again.spreadsheetEdits).toEqual([])
		expect(again.alreadyPresent).toBe(1)
	})

	it('treats one spreadsheet edit imported on two devices as one change', () => {
		const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
		const file = roundTripCsv([first], (s) => s.replace('naga/repetitions=8', 'naga/repetitions=6'))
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
	it('round-trips a decomposed Tamil note across Sync NDJSON unchanged and quiet', () => {
		const decomposed = 'நல்லது கொ'.normalize('NFD')
		const first = createEntry(sck(8, decomposed), phone('2026-12-07T22:00:00.789Z'))
		const onLaptop = importInto([], roundTripSync([first])).after
		expect(onLaptop).toEqual([first])

		const back = planImport([first], roundTripSync(onLaptop), SEED_CATALOG, phone('2026-12-09T00:00:00.000Z'))
		expect(back.warnings).toEqual([])
		const csvBack = planImport([first], roundTripCsv([first]), SEED_CATALOG, phone('2026-12-09T00:00:00.000Z'))
		expect(csvBack.spreadsheetEdits).toEqual([])
		expect(csvBack.changes).toEqual([])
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
		const plan = planImport([original], { rows: [csvRow(2, original.entryId, sck(8, garbled))], errors: [] }, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.warnings.map((w) => w.message)).toEqual([expect.stringMatching(/Windows-1252/)])
	})
})

describe('Revisions whose parentRevisionId leads back to themselves', () => {
	const first = createEntry(sck(8), phone('2026-12-07T22:00:00.000Z'))
	const rid = (s: string) => s as RevisionId
	const utc = (s: string) => s as Revision['recordedAt']
	const lineOf = (file: ParsedLog, r: Revision) => file.rows.find((x) => x.kind === 'intact' && x.revision.revisionId === r.revisionId)?.line

	it('are row errors at import and are not saved, while a missing parent stays legal', () => {
		const selfParent = { ...first, parentRevisionId: first.revisionId }
		const a = { ...first, revisionId: rid('r000000000000000a'), parentRevisionId: rid('r000000000000000b'), recordedAt: utc('2026-12-07T22:01:00.000Z') }
		const b = { ...first, revisionId: rid('r000000000000000b'), parentRevisionId: rid('r000000000000000a'), recordedAt: utc('2026-12-07T22:02:00.000Z') }
		const orphan = { ...createEntry(shoonya('06:30'), laptop('2026-12-07T22:31:00.000Z')), parentRevisionId: rid('r00000000000000zz') }
		const file = roundTripSync([selfParent, a, b, orphan])
		expect(file.rows.every((r) => r.kind === 'intact')).toBe(true)

		const plan = planImport([], file, SEED_CATALOG, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([orphan])
		expect(plan.errors.map((e) => e.line).sort()).toEqual([lineOf(file, selfParent), lineOf(file, a), lineOf(file, b)].sort())
		expect(plan.errors.every((e) => /parentRevisionId/.test(e.message))).toBe(true)
	})

	it('reject an incoming Revision that closes a loop through a stored one', () => {
		const x = { ...first, revisionId: rid('r000000000000000x'), parentRevisionId: rid('r000000000000000y') }
		const y = { ...first, revisionId: rid('r000000000000000y'), parentRevisionId: rid('r000000000000000x'), recordedAt: utc('2026-12-07T22:05:00.000Z') }
		const file = roundTripSync([y])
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

	it('reject an incoming Revision whose parentRevisionId belongs to another Entry', () => {
		const other = createEntry(shoonya('06:30'), laptop('2026-12-07T22:31:00.000Z'))
		const cross = { ...other, revisionId: rid('r0000000000000099'), parentRevisionId: first.revisionId, recordedAt: utc('2026-12-07T22:40:00.000Z') }
		const file = roundTripSync([cross])
		const plan = planImport([first, other], file, SEED_CATALOG, phone('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toEqual([])
		expect(plan.errors).toHaveLength(1)
		expect(plan.errors[0]?.message).toContain(first.revisionId)
	})

	it('preserves existing values and note when an imported CSV omits those columns', () => {
		const existing = createEntry({ ...shoonya('06:30'), note: 'keep me' }, phone('2026-12-07T22:31:00.000Z'))
		const csv = `date,time,tz,practice,entryId\r\n2026-12-08,06:30,'+08:00,Shoonya Meditation,${existing.entryId}\r\n`
		const plan = planImport([existing], parseLogCsv(csv, SEED_CATALOG), SEED_CATALOG, laptop('2026-12-08T00:00:00.000Z'))
		expect(plan.spreadsheetEdits).toEqual([])
		expect(plan.unchangedEditedRows).toBe(1)

		const movedTime = `date,time,tz,practice,entryId\r\n2026-12-08,07:00,'+08:00,Shoonya Meditation,${existing.entryId}\r\n`
		const editedPlan = planImport([existing], parseLogCsv(movedTime, SEED_CATALOG), SEED_CATALOG, laptop('2026-12-08T00:05:00.000Z'))
		expect(editedPlan.spreadsheetEdits).toHaveLength(1)
		expect(editedPlan.spreadsheetEdits[0]?.values).toEqual(existing.values)
		expect(editedPlan.spreadsheetEdits[0]?.note).toBe('keep me')
	})

	it('validates a long linear ancestry chain in linear time while still rejecting cycles', () => {
		const chain = [first]
		let prev = first
		for (let i = 1; i < 5000; i++) {
			const next = {
				...first,
				revisionId: rid(`r${String(i).padStart(16, '0')}`),
				parentRevisionId: prev.revisionId,
				recordedAt: utc(`2026-12-08T00:${String(Math.floor(i / 600)).padStart(2, '0')}:${String(Math.floor((i % 600) / 10)).padStart(2, '0')}.${String((i % 10) * 100).padStart(3, '0')}Z`),
			}
			chain.push(next)
			prev = next
		}
		const plan = planImport([], exported(chain), SEED_CATALOG, phone('2026-12-09T00:00:00.000Z'))
		expect(plan.errors).toEqual([])
		expect(plan.incoming).toHaveLength(5000)
	})
})
