import { describe, expect, it } from 'vitest'
import { SEED_CATALOG } from '../domain/catalog'
import type { Catalog, DeviceId, Entry, EntryDraft, EntryId, LocalDate, LocalDateTime, MeasureId, MeasureKey, PracticeId, RevisionId, UtcDateTime } from '../domain/types'
import { encodeUtf8 } from '../platform/encoding'
import { CSV_COLUMNS, decodeFileBytes, encodeLogCsv, formatValuesCell, parseLogCsv } from './csv'

const entry = (overrides: Partial<Entry> = {}): Entry => ({
	v: 1,
	revisionId: 'r0000000000000001' as RevisionId,
	entryId: 'e000000000001' as EntryId,
	parentRevisionId: null,
	recordedAt: '2026-12-07T22:10:04.120Z' as UtcDateTime,
	device: 'Phone',
	deviceId: 'd0000000001' as DeviceId,
	deleted: false,
	practiceId: 'surya-shakti' as PracticeId,
	performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
	values: {
		['surya-shakti/slow/cycles' as MeasureKey]: 3,
		['surya-shakti/fast/cycles' as MeasureKey]: 6,
	},
	note: '',
	pairedWith: null,
	...overrides,
})

describe('encodeLogCsv (v2 8-column live CSV)', () => {
	it('writes UTF-8 BOM, CRLF line endings, and exact 8 columns', () => {
		const e = entry({ note: 'steady breath' })
		const csv = encodeLogCsv([e], SEED_CATALOG)
		expect(csv.startsWith('\uFEFF')).toBe(true)
		expect(csv.endsWith('\r\n')).toBe(true)
		const lines = csv.slice(1).split('\r\n').filter(Boolean)
		expect(lines[0]).toBe(CSV_COLUMNS.join(','))
		expect(lines[1]).toBe("2026-12-08,06:10,'+08:00,Surya Shakti,,slow/cycles=3; fast/cycles=6,steady breath,e000000000001")
	})

	it('includes seconds only when non-zero and derives minutes for timed practices', () => {
		const y = entry({
			entryId: 'e000000000002' as EntryId,
			practiceId: 'yogasanas' as PracticeId,
			performedAt: '2026-12-08T07:15:35-05:00' as LocalDateTime,
			values: {
				['yogasanas/postures' as MeasureKey]: 65,
				['yogasanas/seconds' as MeasureKey]: 15,
			},
		})
		const csv = encodeLogCsv([y], SEED_CATALOG)
		const row = csv.slice(1).split('\r\n')[1]!
		expect(row).toBe("2026-12-08,07:15:35,'-05:00,Yogasanas,16.25,postures=65; seconds=15,,e000000000002")
	})

	it('guards formula-leading notes and practices and unguards cleanly on round-trip', () => {
		const e = entry({ note: '=SUM(A1:A5)\n"quoted", with comma' })
		const csv = encodeLogCsv([e], SEED_CATALOG)
		expect(csv).toContain("'=SUM(A1:A5)")
		const parsed = parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(1)
		const row = parsed.rows[0]!
		expect(row.kind).toBe('csv-entry')
		if (row.kind === 'csv-entry') {
			expect(row.draft.note).toBe('=SUM(A1:A5)\n"quoted", with comma')
			expect(row.draft.performedAt).toBe(e.performedAt)
			expect(row.draft.values).toEqual(e.values)
		}
	})

	it('supports optional inclusive date range export and chronological sorting', () => {
		const d1 = entry({ entryId: 'e000000000001' as EntryId, performedAt: '2026-12-05T06:00:00+08:00' as LocalDateTime })
		const d2 = entry({ entryId: 'e000000000002' as EntryId, performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime })
		const d3 = entry({ entryId: 'e000000000003' as EntryId, performedAt: '2026-12-12T06:00:00+08:00' as LocalDateTime })
		const csv = encodeLogCsv([d3, d1, d2], SEED_CATALOG, 'en', { from: '2026-12-06' as LocalDate, to: '2026-12-10' as LocalDate })
		const lines = csv.slice(1).split('\r\n').filter(Boolean)
		expect(lines).toHaveLength(2)
		expect(lines[1]).toContain('e000000000002')
	})

	it('preserves foreign MeasureKeys and unknown practices on round-trip', () => {
		const custom = entry({
			practiceId: 'surya-kriya' as PracticeId,
			values: {
				['surya-kriya/cycles' as MeasureKey]: 2,
				['shoonya/minutes' as MeasureKey]: 10,
			},
		})
		expect(formatValuesCell(custom.practiceId, custom.values)).toBe('shoonya/minutes=10; cycles=2')
		const parsed = parseLogCsv(encodeLogCsv([custom], SEED_CATALOG), SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		const row = parsed.rows[0]
		expect(row?.kind === 'csv-entry' && row.draft.values).toEqual(custom.values)
	})
})

describe('parseLogCsv (v2 spreadsheet ergonomics)', () => {
	it('fills Practice Defaults when a new row leaves values blank, or uses minutes for single-minute practices', () => {
		const csv = [
			'date,time,tz,practice,minutes,values,note,entryId',
			'2026-12-08,06:00,+08:00,Surya Kriya,,,fresh morning,',
			'2026-12-08,07:00,+08:00,Shoonya Meditation,20,,longer sit,',
		].join('\r\n')
		const parsed = parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(2)
		const [r1, r2] = parsed.rows
		expect(r1?.kind === 'new' && r1.draft).toEqual<EntryDraft>({
			practiceId: 'surya-kriya' as PracticeId,
			performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime,
			values: { ['surya-kriya/cycles' as MeasureKey]: 1 },
			note: 'fresh morning',
		})
		expect(r2?.kind === 'new' && r2.draft.values).toEqual({ 'shoonya/minutes': 20 })
	})

	it('accepts bare numbers, step shorthands, semicolon delimiters, slash dates, and Chinese names', () => {
		const csv = [
			'date;time;tz;practice;values;note',
			'2026/12/8;6:15;+08:00;苏尼亚冥想;15,5;quiet',
			'2026-12-08;07:00;+08:00;Shakti Chalana Kriya;"nadha=true; naga=6";',
		].join('\n')
		const parsed = parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(2)
		const [r1, r2] = parsed.rows
		expect(r1?.kind === 'new' && r1.draft.practiceId).toBe('shoonya')
		expect(r1?.kind === 'new' && r1.draft.values).toEqual({ 'shoonya/minutes': 15.5 })
		expect(r2?.kind === 'new' && r2.draft.values).toEqual({
			'sck/nadha/done': 1,
			'sck/naga/repetitions': 6,
		})
	})

	it('reports clear per-line errors without failing valid rows', () => {
		const csv = [
			'date,time,tz,practice,values,entryId',
			'not-a-date,06:00,+08:00,Shoonya Meditation,15,',
			'2026-12-08,25:99,+08:00,Shoonya Meditation,15,',
			'2026-12-08,06:00,+99:00,Shoonya Meditation,15,',
			'2026-12-08,06:00,+08:00,Shoonya Meditation,minutes=abc,',
			'2026-12-08,06:00,+08:00,No Such Practice,1,',
			'2026-12-08,06:00,+08:00,Shoonya Meditation,15,bad-entry-id',
			'2026-12-08,06:30,+08:00,Shoonya Meditation,15,',
		].join('\n')
		const parsed = parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.rows).toHaveLength(1)
		expect(parsed.errors.map((e) => e.line)).toEqual([2, 3, 4, 5, 6, 7])
	})

	it('handles custom catalog practice names and UTF-8 / Windows-1252 line-by-line decoding', () => {
		const customCatalog: Catalog = {
			...SEED_CATALOG,
			practices: SEED_CATALOG.practices.map((p) => (p.id === 'shoonya' ? { ...p, name: 'My Silence' } : p)),
		}
		const csv = 'date,time,tz,practice,values\n2026-12-08,06:00,+08:00,My Silence,15\n'
		const parsed = parseLogCsv(csv, customCatalog)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows[0]?.kind === 'new' && parsed.rows[0].draft.practiceId).toBe('shoonya')

		// Line 1 UTF-8, Line 2 Windows-1252 (0xe9 = é)
		const line1 = encodeUtf8('date,time,practice,note\r\n')
		const line2 = new Uint8Array([0x32, 0x30, 0x32, 0x36, 0x2d, 0x31, 0x32, 0x2d, 0x30, 0x38, 0x2c, 0x30, 0x36, 0x3a, 0x30, 0x30, 0x2c, 0x53, 0x68, 0x6f, 0x6f, 0x6e, 0x79, 0x61, 0x20, 0x4d, 0x65, 0x64, 0x69, 0x74, 0x61, 0x74, 0x69, 0x6f, 0x6e, 0x2c, 0x63, 0x61, 0x66, 0xe9])
		const joined = new Uint8Array(line1.length + line2.length)
		joined.set(line1, 0)
		joined.set(line2, line1.length)
		const decoded = decodeFileBytes(joined)
		expect(decoded.encoding).toBe('windows-1252')
		expect(decoded.windows1252Lines).toEqual([2])
		expect(decoded.text).toContain('café')
	})

	it('guards formula-leading values cells, escapes ; and = in keys, and preserves colliding foreign keys', () => {
		const weird = entry({
			practiceId: 'surya-shakti' as PracticeId,
			performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime,
			values: {
				['surya-shakti/slow/cycles' as MeasureKey]: 3,
				['slow/cycles' as MeasureKey]: 9,
				['=SUM(A1)/x' as MeasureKey]: 2,
				['surya-shakti/breath;count=1' as MeasureKey]: 5,
			},
			note: 'ok',
		})
		const csv = encodeLogCsv([weird], SEED_CATALOG)
		const dataLine = csv.slice(1).split('\r\n')[1]!
		expect(dataLine).toContain('slow/cycles=3')
		expect(dataLine).toContain('/slow/cycles=9')
		expect(dataLine).toContain('breath%3Bcount%3D1=5')
		const parsed = parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(1)
		const row = parsed.rows[0]!
		expect(row.kind === 'csv-entry' && row.draft.values).toEqual(weird.values)

		const formulaFirst = entry({
			practiceId: 'shoonya' as PracticeId,
			performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime,
			values: { ['+CMD()/x' as MeasureKey]: 1 },
		})
		const fCsv = encodeLogCsv([formulaFirst], SEED_CATALOG)
		expect(fCsv).toContain("'+CMD()/x=1")
		const fParsed = parseLogCsv(fCsv, SEED_CATALOG)
		expect(fParsed.errors).toEqual([])
		expect(fParsed.rows[0]?.kind === 'csv-entry' && fParsed.rows[0].draft.values).toEqual({ '+CMD()/x': 1 })
	})

	it('parses 3-digit compact tz offsets like +530, rejects invalid minutes with blank values, and marks omitted columns on existing rows', () => {
		const validTz = parseLogCsv('date,time,tz,practice,minutes,values,note,entryId\r\n2026-12-08,06:15,+530,Shoonya Meditation,20,,,\r\n', SEED_CATALOG)
		expect(validTz.errors).toEqual([])
		expect(validTz.rows[0]?.kind === 'new' && validTz.rows[0].draft.performedAt).toBe('2026-12-08T06:15:00+05:30')

		const badMin = parseLogCsv('date,time,tz,practice,minutes,values,note,entryId\r\n2026-12-08,06:15,+08:00,Shoonya Meditation,abc,,,\r\n', SEED_CATALOG)
		expect(badMin.rows).toEqual([])
		expect(badMin.errors).toHaveLength(1)

		const omitted = parseLogCsv('date,time,tz,practice,entryId\r\n2026-12-08,06:15,+08:00,Shoonya Meditation,e000000000001\r\n', SEED_CATALOG)
		expect(omitted.errors).toEqual([])
		const row = omitted.rows[0]
		expect(row?.kind).toBe('csv-entry')
		if (row?.kind === 'csv-entry') {
			expect(row.omittedFields).toEqual({ values: true, note: true })
		}
	})

	it('disambiguates duplicate Practice display names on export and rejects ambiguous bare names on import', () => {
		const dupCatalog: Catalog = {
			...SEED_CATALOG,
			practices: [
				...SEED_CATALOG.practices,
				{
					id: 'morning-a' as PracticeId,
					groupId: SEED_CATALOG.groups[0]!.id,
					name: 'Morning',
					measures: [{ id: 'minutes' as MeasureId, kind: 'count', unit: 'minutes', default: 10 }],
					steps: [],
				},
				{
					id: 'morning-b' as PracticeId,
					groupId: SEED_CATALOG.groups[0]!.id,
					name: 'Morning',
					measures: [{ id: 'minutes' as MeasureId, kind: 'count', unit: 'minutes', default: 20 }],
					steps: [],
				},
			],
		}
		const eB = entry({
			practiceId: 'morning-b' as PracticeId,
			performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime,
			values: { ['morning-b/minutes' as MeasureKey]: 20 },
		})
		const csv = encodeLogCsv([eB], dupCatalog)
		expect(csv).toContain('Morning [morning-b]')
		const parsed = parseLogCsv(csv, dupCatalog)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows[0]?.kind === 'csv-entry' && parsed.rows[0].draft.practiceId).toBe('morning-b')

		const ambiguous = parseLogCsv('date,time,tz,practice,values\r\n2026-12-08,06:00,+08:00,Morning,minutes=10\r\n', dupCatalog)
		expect(ambiguous.rows).toEqual([])
		expect(ambiguous.errors).toHaveLength(1)
		expect(ambiguous.errors[0]?.message).toContain('morning-a')
	})
})
