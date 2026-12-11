import { describe, expect, it } from 'vitest'
import { SEED_CATALOG } from '../domain/catalog'
import { base32 } from '../domain/ids'
import { sha256 } from '../platform/crypto'
import { encodeUtf8 } from '../platform/encoding'
import type { DeviceId, EntryId, LocalDateTime, MeasureKey, PracticeId, Revision, RevisionId, UtcDateTime } from '../domain/types'
import { decodeFileBytes, encodeLogCsv, parseLogCsv, revisionChecksum } from './csv'
import type { ParsedRow } from './csv'

const k = (key: string) => key as MeasureKey
const PHONE = 'd0000000001' as DeviceId
const LAPTOP = 'd0000000002' as DeviceId

const rev = (over: Partial<Revision> & Pick<Revision, 'revisionId' | 'entryId' | 'practiceId'>): Revision => ({
	v: 1,
	parentRevisionId: null,
	recordedAt: '2026-12-07T22:10:04.120Z' as UtcDateTime,
	device: 'phone',
	deviceId: PHONE,
	deleted: false,
	performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
	values: {},
	note: '',
	pairedWith: null,
	...over,
})

const E = (n: number) => `e${String(n).padStart(12, '0')}` as EntryId
const R = (n: number) => `r${String(n).padStart(16, '0')}` as RevisionId

const sck = rev({
	revisionId: R(1),
	entryId: E(1),
	practiceId: 'sck' as PracticeId,
	performedAt: '2026-12-08T05:00:00+08:00' as LocalDateTime,
	recordedAt: '2026-12-07T21:40:00.000Z' as UtcDateTime,
	values: {
		[k('sck/nadha/done')]: 1,
		[k('sck/mudra/done')]: 1,
		[k('sck/sukha-pranayama/done')]: 0,
		[k('sck/mahath-prana/repetitions')]: 15,
		[k('sck/swana/repetitions')]: 15,
		[k('sck/kaka/repetitions')]: 15,
		[k('sck/naga/repetitions')]: 8,
		[k('sck/pancha-sahitha/done')]: 1,
	},
})
const suryaShakti = rev({
	revisionId: R(2),
	entryId: E(2),
	practiceId: 'surya-shakti' as PracticeId,
	performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
	recordedAt: '2026-12-07T22:30:00.000Z' as UtcDateTime,
	values: { [k('surya-shakti/slow/cycles')]: 3, [k('surya-shakti/fast/cycles')]: 9 },
	device: 'laptop',
	deviceId: LAPTOP,
})
const yogasanas = rev({
	revisionId: R(3),
	entryId: E(3),
	practiceId: 'yogasanas' as PracticeId,
	performedAt: '2026-12-08T07:00:00+08:00' as LocalDateTime,
	recordedAt: '2026-12-07T23:20:00.000Z' as UtcDateTime,
	values: { [k('yogasanas/postures')]: 65, [k('yogasanas/seconds')]: 15 },
})
const yogasanasEdit = rev({
	...yogasanas,
	revisionId: R(4),
	parentRevisionId: R(3),
	recordedAt: '2026-12-08T01:00:00.000Z' as UtcDateTime,
	values: { [k('yogasanas/postures')]: 60, [k('yogasanas/seconds')]: 15 },
	note: 'skipped a few',
})
const shoonya = rev({
	revisionId: R(5),
	entryId: E(5),
	practiceId: 'shoonya' as PracticeId,
	performedAt: '2026-12-08T19:00:00+08:00' as LocalDateTime,
	recordedAt: '2026-12-08T11:16:00.000Z' as UtcDateTime,
	values: { [k('shoonya/minutes')]: 15 },
})
const shoonyaDelete = rev({
	...shoonya,
	revisionId: R(6),
	parentRevisionId: R(5),
	recordedAt: '2026-12-08T11:20:00.000Z' as UtcDateTime,
	deleted: true,
	values: {},
})

/** In performedAt order, then recordedAt: the order the export writes. */
const LOG = [sck, suryaShakti, yogasanas, yogasanasEdit, shoonya, shoonyaDelete]

const HEADER = [
	'live',
	'day',
	'week',
	'month',
	'practice',
	'totalMinutes',
	'performedAt',
	'practiceId',
	'm:upa-yoga/minutes',
	'm:yoga-namaskar/cycles',
	'm:surya-kriya/cycles',
	'm:surya-shakti/slow/cycles',
	'm:surya-shakti/fast/cycles',
	'm:angamardana/minutes',
	'm:yogasanas/postures',
	'm:yogasanas/seconds',
	'm:bhuta-shuddhi/times',
	'm:shambhavi/times',
	'm:sck/nadha/done',
	'm:sck/mudra/done',
	'm:sck/sukha-pranayama/done',
	'm:sck/mahath-prana/repetitions',
	'm:sck/swana/repetitions',
	'm:sck/kaka/repetitions',
	'm:sck/naga/repetitions',
	'm:sck/pancha-sahitha/done',
	'm:shoonya/minutes',
	'm:isha-kriya/times',
	'note',
	'deleted',
	'device',
	'deviceId',
	'entryId',
	'revisionId',
	'parentRevisionId',
	'recordedAt',
	'pairedWith',
	'v',
	'sum',
].join(',')

/** Splits CSV text with no quoted fields into a header and rows of cells. */
function table(csv: string): { header: string[]; rows: string[][] } {
	const [header = [], ...rows] = csv
		.replace(/^﻿/, '')
		.split('\r\n')
		.filter((l) => l !== '')
		.map((l) => l.split(','))
	return { header, rows }
}

function toCsv(header: readonly string[], rows: readonly (readonly string[])[], eol = '\r\n', delimiter = ','): string {
	return [header, ...rows].map((r) => r.join(delimiter)).join(eol) + eol
}

function setCell(t: { header: string[]; rows: string[][] }, row: number, column: string, value: string): void {
	const i = t.header.indexOf(column)
	const cells = t.rows[row]
	if (i === -1 || !cells) throw new Error(`no cell ${row} ${column}`)
	cells[i] = value
}

const intactRevisions = (rows: readonly ParsedRow[]) => rows.map((r) => (r.kind === 'intact' ? r.revision : r))

describe('encodeLogCsv', () => {
	it('writes a byte-order mark, the exact header, and CRLF records', async () => {
		const csv = await encodeLogCsv(LOG, SEED_CATALOG)
		expect(csv.startsWith('﻿' + HEADER + '\r\n')).toBe(true)
		expect(csv.split('\r\n')).toHaveLength(LOG.length + 2)
		expect(csv.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
	})

	it('derives the reading columns', async () => {
		const t = table(await encodeLogCsv([yogasanas], SEED_CATALOG))
		const row = t.rows[0] ?? []
		expect(row.slice(0, 8)).toEqual(['1', '2026-12-08', '2026-W50', '2026-12', 'Yogasanas', '16.25', '2026-12-08T07:00:00+08:00', 'yogasanas'])
	})

	it('sets live to 1 only for the winning Revision of an Entry that is not deleted', async () => {
		const t = table(await encodeLogCsv([...LOG].reverse(), SEED_CATALOG))
		const live = t.rows.map((r) => [r[t.header.indexOf('revisionId')], r[0]])
		expect(live).toEqual([
			[R(1), '1'],
			[R(2), '1'],
			[R(3), '0'],
			[R(4), '1'],
			[R(5), '0'],
			[R(6), '0'],
		])
	})

	it('sorts rows by performedAt instant across offsets, then recordedAt', async () => {
		const utc = rev({ ...shoonya, revisionId: R(7), entryId: E(7), performedAt: '2026-12-07T23:00:00+00:00' as LocalDateTime })
		const t = table(await encodeLogCsv([utc, suryaShakti], SEED_CATALOG))
		expect(t.rows.map((r) => r[t.header.indexOf('revisionId')])).toEqual([R(2), R(7)])
	})

	it('adds columns for measure keys the Catalog does not know, sorted, after the Catalog columns', async () => {
		const odd = rev({ ...shoonya, values: { [k('zz/x')]: 1, [k('aa/y')]: 2, [k('shoonya/minutes')]: 15 } })
		const t = table(await encodeLogCsv([odd], SEED_CATALOG))
		expect(t.header.slice(t.header.indexOf('m:isha-kriya/times') + 1, t.header.indexOf('note'))).toEqual(['m:aa/y', 'm:zz/x'])
		const parsed = await parseLogCsv(await encodeLogCsv([odd], SEED_CATALOG), SEED_CATALOG)
		expect(intactRevisions(parsed.rows)).toEqual([odd])
	})

	it('quotes a measure column name that holds a comma, a double quote, or a line break', async () => {
		const keys = [k('odd/a,b'), k('odd/say "hi"'), k('odd/two\nlines')]
		const catalog = { ...SEED_CATALOG, measureKeys: [...SEED_CATALOG.measureKeys, ...keys] }
		const odd = rev({ ...shoonya, values: { [k('odd/a,b')]: 1, [k('odd/say "hi"')]: 2, [k('odd/two\nlines')]: 3 } })
		const csv = await encodeLogCsv([odd], catalog)
		expect(csv).toContain(',"m:odd/a,b","m:odd/say ""hi""","m:odd/two\nlines",note,')
		const parsed = await parseLogCsv(csv, catalog)
		expect(parsed.errors).toEqual([])
		expect(intactRevisions(parsed.rows)).toEqual([odd])
	})

	it('picks the comma delimiter when a quoted column name holds many semicolons and a line break', async () => {
		const key = k(`odd/${';'.repeat(80)}\nend`)
		const catalog = { ...SEED_CATALOG, measureKeys: [...SEED_CATALOG.measureKeys, key] }
		const odd = rev({ ...shoonya, values: { [key]: 1 } })
		const parsed = await parseLogCsv(await encodeLogCsv([odd], catalog), catalog)
		expect(parsed.errors).toEqual([])
		expect(intactRevisions(parsed.rows)).toEqual([odd])
	})

	it('picks the semicolon delimiter when a quoted column name holds many commas', async () => {
		const key = k(`odd/${','.repeat(80)}`)
		const catalog = { ...SEED_CATALOG, measureKeys: [...SEED_CATALOG.measureKeys, key] }
		const odd = rev({ ...shoonya, values: { [key]: 1 } })
		let quoted = false
		const csv = [...(await encodeLogCsv([odd], catalog))]
			.map((c) => {
				if (c === '"') quoted = !quoted
				return c === ',' && !quoted ? ';' : c
			})
			.join('')
		expect(csv).toContain(`;"m:odd/${','.repeat(80)}";`)
		const parsed = await parseLogCsv(csv, catalog)
		expect(parsed.errors).toEqual([])
		expect(intactRevisions(parsed.rows)).toEqual([odd])
	})
})

describe('parseLogCsv round trip', () => {
	it('parses its own export as intact rows equal to the input Revisions', async () => {
		const parsed = await parseLogCsv(await encodeLogCsv(LOG, SEED_CATALOG), SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows.map((r) => r.kind)).toEqual(LOG.map(() => 'intact'))
		expect(intactRevisions(parsed.rows)).toEqual(LOG)
		expect(parsed.rows.map((r) => r.line)).toEqual([2, 3, 4, 5, 6, 7])
	})

	it('keeps the deviceId of each Revision in its own column after device', async () => {
		const renamed = rev({ ...shoonya, device: 'pixel' })
		const csv = await encodeLogCsv([sck, suryaShakti, renamed], SEED_CATALOG)
		const t = table(csv)
		expect(t.header.indexOf('deviceId')).toBe(t.header.indexOf('device') + 1)
		expect(t.rows.map((r) => [r[t.header.indexOf('device')], r[t.header.indexOf('deviceId')]])).toEqual([
			['phone', PHONE],
			['laptop', LAPTOP],
			['pixel', PHONE],
		])
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.rows.map((r) => r.kind)).toEqual(['intact', 'intact', 'intact'])
		expect(parsed.rows.map((r) => r.kind === 'intact' && r.revision.deviceId)).toEqual([PHONE, LAPTOP, PHONE])
	})

	it('keeps a note with a comma, double quotes, a line break, and Tamil text', async () => {
		const note = 'Felt calm, "very" still\nஅமைதியாக இருந்தது'
		const r = rev({ ...shoonya, note })
		const csv = await encodeLogCsv([r], SEED_CATALOG)
		expect(csv).toContain('"Felt calm, ""very"" still\nஅமைதியாக இருந்தது"')
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		expect(intactRevisions(parsed.rows)).toEqual([r])
	})

	it('writes notes that look like formulas with one leading apostrophe and reads them back', async () => {
		const tired = rev({ ...shoonya, note: '-tired' })
		const formula = rev({ ...suryaShakti, note: '=1+1' })
		const quoted = rev({ ...yogasanas, note: "'already quoted" })
		const csv = await encodeLogCsv([tired, formula, quoted], SEED_CATALOG)
		expect(csv).toContain(",'-tired,")
		expect(csv).toContain(",'=1+1,")
		expect(csv).toContain(",''already quoted,")
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		expect(intactRevisions(parsed.rows)).toEqual([formula, quoted, tired])
	})

	describe('with a device, Practice name, and Practice id that look like formulas', () => {
		const shoonyaDef = SEED_CATALOG.practices.find((p) => p.id === 'shoonya')
		if (!shoonyaDef) throw new Error('no shoonya in the seed Catalog')
		const catalog = { ...SEED_CATALOG, practices: [...SEED_CATALOG.practices, { ...shoonyaDef, id: '+shoonya' as PracticeId, name: '=Shoonya' }] }
		const formula = rev({ ...shoonya, practiceId: '+shoonya' as PracticeId, device: '=1+1' })
		const quoted = rev({ ...suryaShakti, device: "'quoted" })
		const dashed = rev({ ...yogasanas, device: '-phone' })
		const at = rev({ ...sck, device: '@phone' })

		it('writes each with one leading apostrophe', async () => {
			const t = table(await encodeLogCsv([formula], catalog))
			const row = t.rows[0] ?? []
			expect([row[t.header.indexOf('practice')], row[t.header.indexOf('practiceId')], row[t.header.indexOf('device')]]).toEqual([
				"'=Shoonya",
				"'+shoonya",
				"'=1+1",
			])
			const devices = table(await encodeLogCsv([at, quoted, dashed], catalog))
			expect(devices.rows.map((r) => r[devices.header.indexOf('device')])).toEqual(["'@phone", "''quoted", "'-phone"])
		})

		it('reads them back as intact Revisions equal to the input', async () => {
			const parsed = await parseLogCsv(await encodeLogCsv([formula, quoted, dashed, at], catalog), catalog)
			expect(parsed.errors).toEqual([])
			expect(parsed.rows.map((r) => r.kind)).toEqual(['intact', 'intact', 'intact', 'intact'])
			expect(intactRevisions(parsed.rows)).toEqual([at, quoted, dashed, formula])
		})

		it('resolves a new row by the guarded Practice name it copied from an exported row', async () => {
			const t = table(await encodeLogCsv([formula], catalog))
			for (const column of ['practiceId', 'entryId', 'revisionId', 'deviceId', 'sum']) setCell(t, 0, column, '')
			const [row] = (await parseLogCsv(toCsv(t.header, t.rows), catalog)).rows
			expect(row?.kind === 'new' && row.draft.practiceId).toBe('+shoonya')
		})
	})

	it('keeps an apostrophe a spreadsheet user typed before ordinary text', async () => {
		const t = table(await encodeLogCsv([shoonya], SEED_CATALOG))
		setCell(t, 0, 'note', "'quiet")
		const [row] = (await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)).rows
		expect(row?.kind === 'edited' && row.found.note).toBe("'quiet")
	})
})

describe('parseLogCsv spreadsheet formats', () => {
	const plain = [sck, suryaShakti, yogasanas, yogasanasEdit, shoonyaDelete]

	it('reads semicolons, LF line ends, no byte-order mark', async () => {
		const t = table(await encodeLogCsv(plain, SEED_CATALOG))
		const parsed = await parseLogCsv(toCsv(t.header, t.rows, '\n', ';'), SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(intactRevisions(parsed.rows)).toEqual(plain)
	})

	it('reads CR-only line ends', async () => {
		const t = table(await encodeLogCsv(plain, SEED_CATALOG))
		expect(intactRevisions((await parseLogCsv(toCsv(t.header, t.rows, '\r'), SEED_CATALOG)).rows)).toEqual(plain)
	})

	it('reads reordered columns, an added helper column, and dropped or edited reading columns', async () => {
		const t = table(await encodeLogCsv(plain, SEED_CATALOG))
		const order = [...t.header.keys()].reverse()
		const header = [...order.map((i) => t.header[i] ?? ''), 'my total']
		const rows = t.rows.map((r) => [...order.map((i) => r[i] ?? ''), '=A2*2'])
		const reordered = { header, rows }
		setCell(reordered, 0, 'practice', 'Something else')
		setCell(reordered, 0, 'live', '7')
		const withoutDay = { header: header.filter((h) => h !== 'day'), rows: rows.map((r) => r.filter((_, i) => header[i] !== 'day')) }
		const parsed = await parseLogCsv(toCsv(withoutDay.header, withoutDay.rows), SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(intactRevisions(parsed.rows)).toEqual(plain)
	})

	it('keeps a row intact when a spreadsheet reformats times, numbers, and done cells', async () => {
		const t = table(await encodeLogCsv([sck, suryaShakti], SEED_CATALOG))
		setCell(t, 0, 'performedAt', '2026-12-08 05:00:00+08:00')
		setCell(t, 0, 'recordedAt', '2026-12-07 21:40:00Z')
		setCell(t, 0, 'm:sck/naga/repetitions', '8.0')
		setCell(t, 0, 'm:sck/nadha/done', 'TRUE')
		setCell(t, 0, 'm:sck/sukha-pranayama/done', 'FALSE')
		setCell(t, 1, 'performedAt', '2026-12-08T06:10+0800')
		setCell(t, 1, 'deleted', 'FALSE')
		const parsed = await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)
		expect(parsed.rows.map((r) => r.kind)).toEqual(['intact', 'intact'])
		expect(intactRevisions(parsed.rows)).toEqual([sck, suryaShakti])
	})

	it('reads decimal commas in a semicolon file', async () => {
		const t = table(await encodeLogCsv([shoonya], SEED_CATALOG))
		setCell(t, 0, 'm:shoonya/minutes', '15,0')
		const parsed = await parseLogCsv(toCsv(t.header, t.rows, '\r\n', ';'), SEED_CATALOG)
		expect(intactRevisions(parsed.rows)).toEqual([shoonya])
	})

	it('reads a time with no offset in the runtime offset', async () => {
		const t = table(await encodeLogCsv([shoonya], SEED_CATALOG))
		setCell(t, 0, 'performedAt', '2026-12-08 19:00')
		const [row] = (await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)).rows
		const performedAt = row?.kind === 'edited' || row?.kind === 'intact' ? (row.kind === 'edited' ? row.found : row.revision).performedAt : ''
		expect(performedAt).toMatch(/^2026-12-08T19:00:00[+-]\d{2}:\d{2}$/)
	})

	it('skips fully empty lines and counts lines from 1 with the header', async () => {
		const t = table(await encodeLogCsv([sck, shoonya], SEED_CATALOG))
		const csv = toCsv(t.header, [t.rows[0] ?? [], [], t.header.map(() => ''), t.rows[1] ?? []])
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.rows.map((r) => [r.kind, r.line])).toEqual([
			['intact', 2],
			['intact', 5],
		])
	})
})

describe('parseLogCsv spreadsheet edits', () => {
	it('marks a row edited when a measure changes, with the new value in found', async () => {
		const t = table(await encodeLogCsv([sck], SEED_CATALOG))
		setCell(t, 0, 'm:sck/naga/repetitions', '6')
		const parsed = await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)
		expect(parsed.rows).toEqual([{ kind: 'edited', line: 2, found: { ...sck, values: { ...sck.values, [k('sck/naga/repetitions')]: 6 } } }])
	})

	it('marks a row edited when its sum is blank', async () => {
		const t = table(await encodeLogCsv([sck], SEED_CATALOG))
		setCell(t, 0, 'sum', '')
		expect((await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)).rows).toEqual([{ kind: 'edited', line: 2, found: sck }])
	})

	it('reads a row with blank ids and a Practice name as new', async () => {
		const t = table(await encodeLogCsv([sck], SEED_CATALOG))
		const blank = t.header.map(() => '')
		const row = { header: t.header, rows: [blank] }
		setCell(row, 0, 'practice', 'shoonya meditation')
		setCell(row, 0, 'performedAt', '2026-12-09 06:00+08:00')
		setCell(row, 0, 'm:shoonya/minutes', '20')
		setCell(row, 0, 'note', 'added later')
		const parsed = await parseLogCsv(toCsv(t.header, row.rows), SEED_CATALOG)
		expect(parsed).toEqual({
			rows: [
				{
					kind: 'new',
					line: 2,
					deleted: false,
					draft: {
						practiceId: 'shoonya',
						performedAt: '2026-12-09T06:00:00+08:00',
						values: { 'shoonya/minutes': 20 },
						note: 'added later',
					},
				},
			],
			errors: [],
		})
	})

	it('reports a bad row and still parses the rows after it', async () => {
		const t = table(await encodeLogCsv([sck, suryaShakti, yogasanas, shoonya], SEED_CATALOG))
		setCell(t, 0, 'performedAt', 'yesterday')
		setCell(t, 1, 'revisionId', '')
		setCell(t, 2, 'm:yogasanas/postures', 'lots')
		const extra = t.header.map(() => '')
		const added = { header: t.header, rows: [...t.rows, extra] }
		setCell(added, 4, 'practice', 'Hakini Mudra')
		setCell(added, 4, 'performedAt', '2026-12-09T06:00:00+08:00')
		const parsed = await parseLogCsv(toCsv(added.header, added.rows), SEED_CATALOG)
		expect(parsed.errors.map((e) => e.line)).toEqual([2, 3, 4, 6])
		expect(parsed.errors.every((e) => e.message.length > 0)).toBe(true)
		expect(parsed.rows).toEqual([{ kind: 'intact', line: 5, revision: shoonya }])
	})

	it('reports a row with a missing or malformed deviceId as a RowError', async () => {
		const t = table(await encodeLogCsv([sck, suryaShakti, shoonya], SEED_CATALOG))
		setCell(t, 0, 'deviceId', '')
		setCell(t, 1, 'deviceId', 'laptop')
		const parsed = await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)
		expect(parsed.errors).toEqual([
			{ line: 2, message: 'deviceId is blank.' },
			{ line: 3, message: 'deviceId "laptop" is not a device id.' },
		])
		expect(parsed.rows).toEqual([{ kind: 'intact', line: 4, revision: shoonya }])
	})

	it('reports a row with no deviceId column as a RowError', async () => {
		const t = table(await encodeLogCsv([sck], SEED_CATALOG))
		const i = t.header.indexOf('deviceId')
		const without = { header: t.header.filter((_, j) => j !== i), rows: t.rows.map((r) => r.filter((_, j) => j !== i)) }
		const parsed = await parseLogCsv(toCsv(without.header, without.rows), SEED_CATALOG)
		expect(parsed.errors).toEqual([{ line: 2, message: 'deviceId is blank.' }])
		expect(parsed.rows).toEqual([])
	})

	it('reports an unclosed quote as an error on its line', async () => {
		const t = table(await encodeLogCsv([shoonya], SEED_CATALOG))
		setCell(t, 0, 'note', '"never closed')
		const parsed = await parseLogCsv(toCsv(t.header, t.rows), SEED_CATALOG)
		expect(parsed.rows).toEqual([])
		expect(parsed.errors.map((e) => e.line)).toEqual([2])
	})

	it('returns nothing for empty text', async () => {
		expect(await parseLogCsv('', SEED_CATALOG)).toEqual({ rows: [], errors: [] })
	})
})

describe('revisionChecksum', () => {
	it('is s plus 12 base32 characters, the same for reformatted values, and different for changed values', async () => {
		const sum = await revisionChecksum(sck)
		expect(sum).toMatch(/^s[0-9a-hjkmnp-tv-z]{12}$/)
		const reformatted = rev({
			...sck,
			performedAt: '2026-12-08 05:00+08:00' as LocalDateTime,
			recordedAt: '2026-12-08T05:40:00+08:00' as UtcDateTime,
		})
		expect(await revisionChecksum(reformatted)).toBe(sum)
		expect(await revisionChecksum({ ...sck, note: 'x' })).not.toBe(sum)
		expect(await revisionChecksum({ ...sck, deleted: true })).not.toBe(sum)
	})

	it('changes when deviceId changes, with the same device name', async () => {
		expect(await revisionChecksum({ ...sck, deviceId: LAPTOP })).not.toBe(await revisionChecksum(sck))
	})

	it('hashes deviceId right after device in the canonical form', async () => {
		const r = { ...suryaShakti, note: 'n', pairedWith: E(9) }
		const fields = ['1', r.revisionId, r.entryId, '', r.recordedAt, r.device, r.deviceId, '0', r.practiceId, r.performedAt, r.note, r.pairedWith]
		const measures = ['surya-shakti/fast/cycles=9', 'surya-shakti/slow/cycles=3']
		const digest = sha256(encodeUtf8([...fields, ...measures].join('\u001f')))
		expect(await revisionChecksum(r)).toBe('s' + base32(digest).slice(0, 12))
	})
})

describe('decodeFileBytes', () => {
	it('falls back to Windows-1252 for bytes that are not UTF-8', () => {
		expect(decodeFileBytes(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toEqual({ text: 'café', encoding: 'windows-1252', windows1252Lines: [1] })
	})

	it('reads UTF-8 and strips the byte-order mark', () => {
		const bytes = encodeUtf8('﻿café அ')
		expect(decodeFileBytes(bytes)).toEqual({ text: 'café அ', encoding: 'utf-8', windows1252Lines: [] })
	})
})

describe('decodeFileBytes with one Windows-1252 line in a UTF-8 file', () => {
	it('keeps the UTF-8 lines and decodes only the bad line as Windows-1252', () => {
		const utf8 = encodeUtf8('﻿note\r\nநல்லது\r\n')
		const bytes = new Uint8Array([...utf8, 0x63, 0x61, 0x66, 0xe9, 0x0d, 0x0a])
		expect(decodeFileBytes(bytes)).toEqual({ text: 'note\r\nநல்லது\r\ncafé\r\n', encoding: 'windows-1252', windows1252Lines: [3] })
	})

	it('reports no Windows-1252 lines for a UTF-8 file', () => {
		expect(decodeFileBytes(encodeUtf8('a\nb')).windows1252Lines).toEqual([])
	})

	it('decodes CR-only files line by line without corrupting UTF-8 lines', () => {
		const utf8 = encodeUtf8('note\rநல்லது\r')
		const bytes = new Uint8Array([...utf8, 0x63, 0x61, 0x66, 0xe9, 0x0d])
		expect(decodeFileBytes(bytes)).toEqual({ text: 'note\rநல்லது\rcafé\r', encoding: 'windows-1252', windows1252Lines: [3] })
	})
})

describe('parseLogCsv blank entryId with revisionId', () => {
	it('reports a row error instead of creating a new Entry when revisionId is present', async () => {
		const csv = 'v,revisionId,entryId,performedAt,practiceId,m:shoonya/minutes\r\n1,r0000000000000001,,2026-12-08T06:00:00+08:00,shoonya,15\r\n'
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.rows).toEqual([])
		expect(parsed.errors).toHaveLength(1)
		expect(parsed.errors[0]?.message).toContain('r0000000000000001')
	})
})
