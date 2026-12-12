import { describe, expect, it } from 'vitest'
import { SEED_CONFIG } from '../domain/catalog'
import type { DeviceId, EntryDraft, LocalDate, LocalDateTime, MeasureKey, PracticeId, UtcDateTime } from '../domain/types'
import { planImport } from './merge'
import { createEntry, deleteEntry, editEntry, type WriteContext } from './revise'
import { detectImportFormat, encodeRevisionLine, encodeSyncJsonl, parseRevisionObject, parseSyncJsonl } from './sync-file'
import { getMessages } from '../i18n/index'
import { encodeConfigJson } from '../store/config-file'

const phone = (iso: string): WriteContext => ({
	now: new Date(iso),
	device: 'Phone',
	deviceId: 'd0000000001' as DeviceId,
})

const laptop = (iso: string): WriteContext => ({
	now: new Date(iso),
	device: 'Laptop',
	deviceId: 'd0000000002' as DeviceId,
})

const draft = (practiceId: string, performedAt: string, values: Record<string, number>, note = ''): EntryDraft => ({
	practiceId: practiceId as PracticeId,
	performedAt: performedAt as LocalDateTime,
	values: values as Record<MeasureKey, number>,
	note,
})

describe('sync-file (.jsonl)', () => {
	it('round-trips full Sync NDJSON with Config, creates, edits, deletes, and notes', () => {
		const r1 = createEntry(draft('surya-shakti', '2026-12-08T06:10:00+08:00', { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 6 }, 'line1\nline2'), phone('2026-12-07T22:11:00.000Z'))
		const r2 = editEntry([r1], draft('surya-shakti', '2026-12-08T06:10:00+08:00', { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 9 }, 'better'), phone('2026-12-07T22:20:00.000Z'))
		const r3 = createEntry(draft('shoonya', '2026-12-08T07:00:00+08:00', { 'shoonya/minutes': 15 }), phone('2026-12-07T23:00:00.000Z'))
		const r4 = deleteEntry([r3], phone('2026-12-07T23:05:00.000Z'))

		const config = {
			...SEED_CONFIG,
			routines: [{ id: 'rt1', practiceId: 'shambhavi' as PracticeId, timesPerDay: 2, since: '2026-12-01' as LocalDate }],
		}

		const text = encodeSyncJsonl([r1, r2, r3, r4], config, {
			exportedAt: '2026-12-08T00:00:00.000Z' as UtcDateTime,
			device: 'Phone',
			deviceId: 'd0000000001' as DeviceId,
		})

		const lines = text.trim().split('\n')
		expect(lines).toHaveLength(5) // 1 meta + 4 revisions
		expect(detectImportFormat('practice-sync-phone-2026-12-08.jsonl', text)).toBe('sync-jsonl')

		const parsed = parseSyncJsonl(text, SEED_CONFIG)
		expect(parsed.errors).toEqual([])
		expect(parsed.configErrors).toEqual([])
		expect(parsed.meta?.v).toBe(2)
		expect(parsed.meta?.mode).toBe('full')
		expect(parsed.config?.routines).toHaveLength(1)
		expect(parsed.rows).toHaveLength(4)

		const revs = parsed.rows.map((row) => (row.kind === 'intact' ? row.revision : null))
		expect(revs).toEqual([r1, r2, r3, r4])

		const plan = planImport([], parsed, parsed.config!.catalog, laptop('2026-12-08T01:00:00.000Z'))
		expect(plan.incoming).toHaveLength(4)
		expect(plan.errors).toEqual([])
	})

	it('exports only Revisions strictly after `since` in delta mode', () => {
		const r1 = createEntry(draft('shoonya', '2026-12-07T07:00:00+08:00', { 'shoonya/minutes': 15 }), phone('2026-12-06T23:00:00.000Z'))
		const r2 = createEntry(draft('shoonya', '2026-12-08T07:00:00+08:00', { 'shoonya/minutes': 15 }), phone('2026-12-07T23:00:00.000Z'))

		const delta = encodeSyncJsonl([r1, r2], SEED_CONFIG, {
			since: '2026-12-07T00:00:00.000Z' as UtcDateTime,
			exportedAt: '2026-12-08T00:00:00.000Z' as UtcDateTime,
		})
		const parsed = parseSyncJsonl(delta, SEED_CONFIG)
		expect(parsed.meta?.mode).toBe('delta')
		expect(parsed.meta?.since).toBe('2026-12-07T00:00:00.000Z')
		expect(parsed.rows).toHaveLength(1)
		expect(parsed.rows[0]?.kind === 'intact' && parsed.rows[0].revision.revisionId).toBe(r2.revisionId)
	})

	it('omits default fields in compact encodeRevisionLine and restores them cleanly on parse', () => {
		const r = createEntry(draft('surya-kriya', '2026-12-08T06:00:00+08:00', { 'surya-kriya/cycles': 1 }), phone('2026-12-07T22:01:00.000Z'))
		const line = encodeRevisionLine(r)
		expect(line).not.toContain('parentRevisionId')
		expect(line).not.toContain('deleted')
		expect(line).not.toContain('note')
		expect(line).not.toContain('pairedWith')
		const restored = parseRevisionObject(JSON.parse(line), getMessages('en').logImport)
		expect(restored).toEqual(r)
	})

	it('reports malformed lines without discarding valid Revisions', () => {
		const r = createEntry(draft('shambhavi', '2026-12-08T06:00:00+08:00', { 'shambhavi/times': 1 }), phone('2026-12-07T22:01:00.000Z'))
		const raw = [
			JSON.stringify({ type: 'meta', v: 2, mode: 'full', config: SEED_CONFIG }),
			'{not valid json',
			encodeRevisionLine(r),
			JSON.stringify({ revisionId: 'bad', entryId: r.entryId }),
		].join('\n')
		const parsed = parseSyncJsonl(raw, SEED_CONFIG)
		expect(parsed.rows).toHaveLength(1)
		expect(parsed.errors.map((e) => e.line)).toEqual([2, 4])
	})

	it('detects sync-jsonl, config-json, and csv formats by content', () => {
		const syncText = encodeSyncJsonl([], SEED_CONFIG)
		const configText = encodeConfigJson(SEED_CONFIG)
		const csvText = 'date,time,tz,practice,minutes,values,note,entryId\r\n2026-12-08,06:10,\'+08:00,Shoonya Meditation,15,minutes=15,,\r\n'
		expect(detectImportFormat('unknown.txt', syncText)).toBe('sync-jsonl')
		expect(detectImportFormat('unknown.txt', configText)).toBe('config-json')
		expect(detectImportFormat('unknown.txt', csvText)).toBe('csv')
	})

	it('accepts meta-less JSONL revision streams and rejects unsupported meta versions', () => {
		const r = createEntry(draft('shoonya', '2026-12-08T06:00:00+08:00', { 'shoonya/minutes': 15 }), phone('2026-12-07T22:01:00.000Z'))
		const parsedRaw = parseSyncJsonl(`${encodeRevisionLine(r)}\n`, SEED_CONFIG)
		expect(parsedRaw.meta).toBeNull()
		expect(parsedRaw.config).toBeNull()
		expect(parsedRaw.rows).toHaveLength(1)

		const badMeta = parseSyncJsonl('{"type":"meta","v":99}\n', SEED_CONFIG)
		expect(badMeta.errors).toHaveLength(1)
		expect(badMeta.errors[0]?.message).toContain('99')
	})

	it('handles UTF-8 BOM, CRLF line endings, pairedWith, and empty delta files', () => {
		const r1 = createEntry(draft('shoonya', '2026-12-08T06:00:00+08:00', { 'shoonya/minutes': 15 }), phone('2026-12-07T22:01:00.000Z'))
		const paired = { ...r1, pairedWith: 'e000000000099' as typeof r1.entryId }
		const encoded = encodeSyncJsonl([paired], SEED_CONFIG, {
			exportedAt: '2026-12-08T00:00:00.000Z' as UtcDateTime,
			device: 'Phone',
			deviceId: 'd0000000001' as DeviceId,
		})
		const crlfWithBom = '\uFEFF' + encoded.replace(/\n/g, '\r\n')
		const parsed = parseSyncJsonl(crlfWithBom, SEED_CONFIG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(1)
		expect(parsed.rows[0]?.kind === 'intact' && parsed.rows[0].revision).toEqual(paired)

		const emptyDelta = encodeSyncJsonl([paired], SEED_CONFIG, {
			since: '2026-12-08T00:00:00.000Z' as UtcDateTime,
			exportedAt: '2026-12-09T00:00:00.000Z' as UtcDateTime,
		})
		const parsedEmpty = parseSyncJsonl(emptyDelta, SEED_CONFIG)
		expect(parsedEmpty.errors).toEqual([])
		expect(parsedEmpty.meta?.mode).toBe('delta')
		expect(parsedEmpty.rows).toEqual([])
		expect(parsedEmpty.config).not.toBeNull()
	})
})
