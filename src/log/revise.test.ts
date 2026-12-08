import { describe, expect, it } from 'vitest'
import { winningRevisions } from '../domain/entries'
import { isEntryId, isRevisionId } from '../domain/ids'
import type { DeviceId, EntryDraft, EntryId, LocalDateTime, MeasureKey, PracticeId, Revision } from '../domain/types'
import { answerDuplicate, createEntry, deleteEntry, editEntry, nextRecordedAt, restoreRevision, StaleDuplicateError } from './revise'

const NAGA = 'sck/naga/repetitions' as MeasureKey
const MAHATH = 'sck/mahath-prana/repetitions' as MeasureKey

const sck = (naga: number, note = ''): EntryDraft => ({
	practiceId: 'sck' as PracticeId,
	performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
	values: { [MAHATH]: 15, [NAGA]: naga },
	note,
})

const shoonya = (performedAt: string): EntryDraft => ({
	practiceId: 'shoonya' as PracticeId,
	performedAt: performedAt as LocalDateTime,
	values: { ['shoonya/minutes' as MeasureKey]: 15 },
	note: '',
})

const DEVICE_IDS: Record<string, DeviceId> = { phone: 'd0000000001' as DeviceId, laptop: 'd0000000002' as DeviceId }
const at = (iso: string, device: string) => ({ now: new Date(iso), device, deviceId: DEVICE_IDS[device] ?? ('d0000000009' as DeviceId) })
const winner = (history: readonly Revision[]) => winningRevisions(history).get(history[0]?.entryId as Revision['entryId'])

describe('createEntry', () => {
	it('writes a first Revision with fresh ids, the device name and id, and a UTC recordedAt', () => {
		const r = createEntry(sck(8, 'calm'), at('2026-12-07T22:10:04.120Z', 'phone'))
		expect(isEntryId(r.entryId)).toBe(true)
		expect(isRevisionId(r.revisionId)).toBe(true)
		expect(r).toMatchObject({
			v: 1,
			parentRevisionId: null,
			recordedAt: '2026-12-07T22:10:04.120Z',
			device: 'phone',
			deviceId: 'd0000000001',
			deleted: false,
			practiceId: 'sck',
			performedAt: '2026-12-08T06:10:00+08:00',
			values: { [MAHATH]: 15, [NAGA]: 8 },
			note: 'calm',
			pairedWith: null,
		})
	})

	it('gives every new Entry its own ids', () => {
		const ctx = at('2026-12-07T22:10:00.000Z', 'phone')
		const a = createEntry(sck(8), ctx)
		const b = createEntry(sck(8), ctx)
		expect(a.entryId).not.toBe(b.entryId)
		expect(a.revisionId).not.toBe(b.revisionId)
	})
})

describe('nextRecordedAt', () => {
	it('uses the clock when it is past every Revision of the Entry', () => {
		const first = createEntry(sck(8), at('2026-12-07T22:10:00.000Z', 'phone'))
		expect(nextRecordedAt([first], at('2026-12-07T23:00:00.000Z', 'phone'))).toBe('2026-12-07T23:00:00.000Z')
	})

	it('uses 1 ms after the latest Revision when the clock is behind it', () => {
		const first = createEntry(sck(8), at('2026-12-07T22:10:00.000Z', 'phone'))
		expect(nextRecordedAt([first], at('2026-12-07T21:00:00.000Z', 'laptop'))).toBe('2026-12-07T22:10:00.001Z')
	})
})

describe('editEntry', () => {
	it('names the current winner as its parent and sorts after it', () => {
		const first = createEntry(sck(8), at('2026-12-07T22:10:00.000Z', 'phone'))
		const edit = editEntry([first], sck(6), at('2026-12-07T22:20:00.000Z', 'phone'))
		const second = editEntry([first, edit], sck(4), at('2026-12-07T22:30:00.000Z', 'phone'))
		expect(edit).toMatchObject({ entryId: first.entryId, parentRevisionId: first.revisionId, values: { [NAGA]: 6 } })
		expect(second.parentRevisionId).toBe(edit.revisionId)
		expect(winner([first, edit, second])).toBe(second)
	})

	it('still sorts after an edit made while a phone clock was one day fast', () => {
		const first = createEntry(sck(8), at('2026-12-07T22:10:00.000Z', 'laptop'))
		const phoneEdit = editEntry([first], sck(6), at('2026-12-08T22:15:00.000Z', 'phone'))
		const laptopEdit = editEntry([first, phoneEdit], sck(4), at('2026-12-07T22:20:00.000Z', 'laptop'))
		expect(laptopEdit.recordedAt).toBe('2026-12-08T22:15:00.001Z')
		expect(laptopEdit.parentRevisionId).toBe(phoneEdit.revisionId)
		expect(winner([first, phoneEdit, laptopEdit])).toBe(laptopEdit)
	})
})

describe('deleteEntry', () => {
	it('keeps practiceId and performedAt, and empties values and note', () => {
		const first = createEntry(sck(8, 'calm'), at('2026-12-07T22:10:00.000Z', 'phone'))
		const del = deleteEntry([first], at('2026-12-07T22:40:00.000Z', 'laptop'))
		expect(del).toMatchObject({
			entryId: first.entryId,
			parentRevisionId: first.revisionId,
			recordedAt: '2026-12-07T22:40:00.000Z',
			device: 'laptop',
			deviceId: 'd0000000002',
			deleted: true,
			practiceId: 'sck',
			performedAt: '2026-12-08T06:10:00+08:00',
			values: {},
			note: '',
		})
	})
})

describe('restoreRevision', () => {
	it('brings a losing edit back as the winner', () => {
		const first = createEntry(sck(8), at('2026-12-07T22:10:00.000Z', 'phone'))
		const phoneEdit = editEntry([first], sck(6), at('2026-12-07T23:00:00.000Z', 'phone'))
		const laptopDelete = deleteEntry([first], at('2026-12-07T23:30:00.000Z', 'laptop'))
		const merged = [first, phoneEdit, laptopDelete]
		expect(winner(merged)).toBe(laptopDelete)

		const [restored, ...more] = restoreRevision(merged, phoneEdit.revisionId, at('2026-12-08T00:00:00.000Z', 'phone'))
		if (!restored) throw new Error('nothing restored')
		expect(more).toEqual([])
		expect(restored.parentRevisionId).toBe(laptopDelete.revisionId)
		expect(restored).toMatchObject({ deleted: false, values: { [MAHATH]: 15, [NAGA]: 6 } })
		expect(winner([...merged, restored])).toBe(restored)
	})

	it('rejects a Revision that is not in the history', () => {
		const first = createEntry(sck(8), at('2026-12-07T22:10:00.000Z', 'phone'))
		const other = createEntry(sck(6), at('2026-12-07T22:10:00.000Z', 'phone'))
		expect(() => restoreRevision([first], other.revisionId, at('2026-12-08T00:00:00.000Z', 'phone'))).toThrow()
	})
})

describe('answerDuplicate', () => {
	const phoneEntry = createEntry(shoonya('2026-12-08T06:30:00+08:00'), at('2026-12-07T22:31:00.000Z', 'phone'))
	const laptopEntry = createEntry(shoonya('2026-12-08T06:32:00+08:00'), at('2026-12-07T22:33:00.000Z', 'laptop'))

	it('same-session deletes the Entry with the larger entryId whichever side is passed first, even when it was performed earlier', () => {
		const earlier = { ...phoneEntry, entryId: 'e000000000002' as EntryId }
		const later = { ...laptopEntry, entryId: 'e000000000001' as EntryId }
		const onPhone = answerDuplicate([earlier], [later], 'same-session', at('2026-12-07T23:00:00.000Z', 'phone'))
		const onLaptop = answerDuplicate([later], [earlier], 'same-session', at('2026-12-07T23:05:00.000Z', 'laptop'))
		for (const answer of [onPhone, onLaptop]) {
			expect(answer).toMatchObject({
				entryId: earlier.entryId,
				parentRevisionId: earlier.revisionId,
				deleted: true,
				pairedWith: later.entryId,
			})
		}
	})

	it('writes nothing for either answer when one side is already deleted, whichever side is passed first', () => {
		const smaller = { ...phoneEntry, entryId: 'e000000000001' as EntryId }
		const larger = { ...laptopEntry, entryId: 'e000000000002' as EntryId }
		const ctx = at('2026-12-07T23:10:00.000Z', 'phone')
		for (const [deletedSide, liveSide] of [
			[smaller, larger],
			[larger, smaller],
		] as const) {
			const deletedHistory = [deletedSide, deleteEntry([deletedSide], at('2026-12-07T23:00:00.000Z', 'laptop'))]
			for (const answer of ['same-session', 'different-sessions'] as const) {
				expect(() => answerDuplicate(deletedHistory, [liveSide], answer, ctx)).toThrow(StaleDuplicateError)
				expect(() => answerDuplicate([liveSide], deletedHistory, answer, ctx)).toThrow(StaleDuplicateError)
			}
		}
	})

	it('different-sessions copies a with pairedWith set to b', () => {
		const answer = answerDuplicate([phoneEntry], [laptopEntry], 'different-sessions', at('2026-12-07T23:00:00.000Z', 'phone'))
		expect(answer).toMatchObject({
			entryId: phoneEntry.entryId,
			parentRevisionId: phoneEntry.revisionId,
			deleted: false,
			performedAt: phoneEntry.performedAt,
			values: phoneEntry.values,
			pairedWith: laptopEntry.entryId,
		})
	})
})
