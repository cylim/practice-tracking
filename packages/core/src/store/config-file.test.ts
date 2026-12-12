import { describe, expect, it } from 'vitest'
import { SEED_CONFIG } from '../domain/catalog'
import type { Config, MeasureKey, Routine } from '../domain/types'
import { configsEqual, diffConfig, encodeConfigJson, parseConfigJson } from './config-file'

/**
 * The seed Config as JSON text with edits applied. A path walks object keys, list
 * indexes, or list items by id, such as `catalog.practices.sck.steps.naga.measures.0.default`.
 * A path ending in `+` appends to the list.
 */
function seedWith(...edits: [path: string, value: unknown][]): string {
	const json: unknown = JSON.parse(encodeConfigJson(SEED_CONFIG))
	for (const [path, value] of edits) {
		const parts = path.split('.')
		const last = parts.pop() ?? ''
		const node = parts.reduce(child, json)
		if (last === '+' && Array.isArray(node)) node.push(value)
		else (node as Record<string, unknown>)[last] = value
	}
	return JSON.stringify(json)
}

function child(node: unknown, part: string): unknown {
	const next = Array.isArray(node)
		? /^\d+$/.test(part)
			? node[Number(part)]
			: node.find((item: { id?: unknown }) => item.id === part)
		: (node as Record<string, unknown>)[part]
	if (next === undefined) throw new Error(`no ${part} in the seed Config`)
	return next
}

const errorsOf = (text: string, current: Config = SEED_CONFIG): readonly string[] => {
	const result = parseConfigJson(text, current)
	if (result.ok) throw new Error('expected the import to be rejected')
	return result.errors
}

const shambhaviTwice = {
	id: 'shambhavi-twice',
	practiceId: 'shambhavi',
	timesPerDay: 2,
	since: '2026-12-01',
	mandala: { startDate: '2026-12-01', days: 40 },
}

describe('encodeConfigJson', () => {
	it('writes 2-space JSON with a trailing newline and a fixed key order', () => {
		const text = encodeConfigJson({ ...SEED_CONFIG, routines: [shambhaviTwice as Routine] })
		expect(text.endsWith('}\n')).toBe(true)
		expect(text.startsWith('{\n  "v": 1,\n  "catalog": {\n    "groups": [\n      {\n        "id": "hatha-yoga",\n        "name": "Hatha Yoga"\n      },')).toBe(true)
		expect(text).toContain('"kind": "count",\n                "id": "repetitions",\n                "unit": "repetitions",\n                "default": 8,\n                "allowed": [\n                  4,\n                  6,\n                  8\n                ]')
		const shuffled: Routine = { since: '2026-12-01', mandala: { days: 40, startDate: '2026-12-01' }, timesPerDay: 2, practiceId: 'shambhavi', id: 'shambhavi-twice' } as Routine
		expect(encodeConfigJson({ ...SEED_CONFIG, routines: [shuffled] })).toBe(text)
		expect(text).not.toContain('until')
		expect(text).not.toContain('active')
	})

	it('writes until right after since, only when the Routine has ended', () => {
		const ended = { ...shambhaviTwice, until: '2026-12-08' } as Routine
		expect(encodeConfigJson({ ...SEED_CONFIG, routines: [ended] })).toContain('"since": "2026-12-01",\n      "until": "2026-12-08",\n      "mandala"')
	})

	it('round-trips through parseConfigJson unchanged', () => {
		const config: Config = {
			...SEED_CONFIG,
			catalog: {
				...SEED_CONFIG.catalog,
				groups: SEED_CONFIG.catalog.groups.map((g, i) => (i === 1 ? { ...g, hidden: true } : g)),
			},
			routines: [shambhaviTwice as Routine, { id: 'shoonya', practiceId: 'shoonya', timesPerDay: 1, since: '2026-11-20', until: '2026-12-08' } as Routine],
		}
		const parsed = parseConfigJson(encodeConfigJson(config), SEED_CONFIG)
		expect(parsed).toEqual({ ok: true, config })
		if (parsed.ok) expect(encodeConfigJson(parsed.config)).toBe(encodeConfigJson(config))
	})
})

describe('parseConfigJson rejects', () => {
	const rejects: [what: string, text: string, errors: string[]][] = [
		['a version other than 1', seedWith(['v', 2]), ['Config version 2 is not supported: this app reads version 1']],
		['a duplicate Group id', seedWith(['catalog.groups.+', { id: 'hatha-yoga', name: 'Hatha again' }]), ['Group "hatha-yoga" appears more than once']],
		[
			'a duplicate Practice id',
			seedWith(['catalog.practices.+', { id: 'shoonya', groupId: 'hatha-yoga', name: 'Shoonya again', measures: [], steps: [] }]),
			['Practice "shoonya" appears more than once'],
		],
		['a duplicate Step id', seedWith(['catalog.practices.sck.steps.+', { id: 'naga', name: 'Naga again', measures: [] }]), ['Practice "sck" Step "naga" appears more than once']],
		[
			'a duplicate measure id',
			seedWith(['catalog.practices.shoonya.measures.+', { kind: 'count', id: 'minutes', unit: 'minutes', default: 20 }]),
			['Practice "shoonya": measure id "minutes" appears more than once'],
		],
		['a Practice in an unknown Group', seedWith(['catalog.practices.shoonya.groupId', 'meditations']), ['Practice "shoonya": Group "meditations" is not in the Catalog']],
		[
			'a count measure without a finite default',
			seedWith(['catalog.practices.shoonya.measures.0.default', null], ['catalog.practices.surya-shakti.steps.fast.measures.0.default', '2']),
			['Practice "surya-shakti" Step "fast": a count measure needs a finite default, got "2"', 'Practice "shoonya": a count measure needs a finite default, got null'],
		],
		['allowed values without the default', seedWith(['catalog.practices.sck.steps.naga.measures.0.default', 5]), ['Practice "sck" Step "naga": default 5 is not one of 4, 6, 8']],
		[
			'multiplies naming a measure outside the same Practice',
			seedWith(['catalog.practices.yogasanas.measures.1.multiplies', 'asanas']),
			['Practice "yogasanas" measure "seconds": multiplies "asanas", which is not a measure of the same Practice'],
		],
		['a Routine naming an unknown Practice', seedWith(['routines.+', { ...shambhaviTwice, practiceId: 'kundalini' }]), ['Routine "shambhavi-twice": Practice "kundalini" is not in the Catalog']],
		['timesPerDay below 1', seedWith(['routines.+', { ...shambhaviTwice, timesPerDay: 0 }]), ['Routine "shambhavi-twice": timesPerDay must be a whole number of at least 1, got 0']],
		[
			'a since date that does not exist',
			seedWith(['routines.+', { ...shambhaviTwice, since: '2026-02-30' }]),
			['Routine "shambhavi-twice": since must be a date such as "2026-12-08", got "2026-02-30"'],
		],
		[
			'an until that is not a date',
			seedWith(['routines.+', { ...shambhaviTwice, until: '2026-12-32' }]),
			['Routine "shambhavi-twice": until must be a date such as "2026-12-08", got "2026-12-32"'],
		],
		[
			'an until before since',
			seedWith(['routines.+', { ...shambhaviTwice, until: '2026-11-30' }]),
			['Routine "shambhavi-twice": until 2026-11-30 is before since 2026-12-01'],
		],
		[
			'a malformed Mandala startDate',
			seedWith(['routines.+', { ...shambhaviTwice, mandala: { startDate: '1/12/2026', days: 40 } }]),
			['Routine "shambhavi-twice": mandala startDate must be a date such as "2026-12-08", got "1/12/2026"'],
		],
		[
			'several problems, each reported',
			seedWith(['catalog.practices.shoonya.groupId', 'meditations'], ['routines.+', { ...shambhaviTwice, timesPerDay: 1.5 }]),
			['Practice "shoonya": Group "meditations" is not in the Catalog', 'Routine "shambhavi-twice": timesPerDay must be a whole number of at least 1, got 1.5'],
		],
	]
	it.each(rejects)('%s', (_what, text, errors) => {
		expect(errorsOf(text)).toEqual(errors)
	})

	it('text that is not JSON', () => {
		expect(errorsOf('{"v": 1,')).toEqual([expect.stringMatching(/^The file is not valid JSON: /)])
	})
})

describe('parseConfigJson measureKeys', () => {
	it('keeps a key this device has when the file lacks it, so a Config from a device that never had it still imports', () => {
		const local = 'kundalini/minutes' as MeasureKey
		const current: Config = { ...SEED_CONFIG, catalog: { ...SEED_CONFIG.catalog, measureKeys: [...SEED_CONFIG.catalog.measureKeys, local] } }
		const result = parseConfigJson(seedWith(['catalog.measureKeys', SEED_CONFIG.catalog.measureKeys.filter((k) => k !== 'sck/naga/repetitions')]), current)
		if (!result.ok) throw new Error(result.errors.join('\n'))
		expect(result.config.catalog.measureKeys).toEqual([...SEED_CONFIG.catalog.measureKeys, local])
	})

	it('keeps current keys in their order, then adds new keys in Catalog order', () => {
		const [a, b, c, ...rest] = SEED_CONFIG.catalog.measureKeys
		if (!a || !b || !c) throw new Error('the seed has at least 3 measure keys')
		// This device created columns in the order c, a, b. The file lists them in seed order.
		const current: Config = { ...SEED_CONFIG, catalog: { ...SEED_CONFIG.catalog, measureKeys: [c, a, b, ...rest] } }
		const text = seedWith(['catalog.measureKeys.+', 'old-practice/minutes'], [
			'catalog.practices.+',
			{
				id: 'nadi-shuddhi',
				groupId: 'kriyas-and-meditations',
				name: 'Nadi Shuddhi',
				measures: [],
				steps: [{ id: 'left', name: 'Left', measures: [{ kind: 'count', id: 'cycles', unit: 'cycles', default: 6 }] }],
			},
		])
		const result = parseConfigJson(text, current)
		if (!result.ok) throw new Error(result.errors.join('\n'))
		expect(result.config.catalog.measureKeys).toEqual([c, a, b, ...rest, 'old-practice/minutes', 'nadi-shuddhi/left/cycles'])
	})
})

describe('diffConfig', () => {
	const edited = (...edits: [path: string, value: unknown][]): Config => {
		const result = parseConfigJson(seedWith(...edits), SEED_CONFIG)
		if (!result.ok) throw new Error(result.errors.join('\n'))
		return result.config
	}

	it('is empty when nothing changed', () => {
		expect(diffConfig(SEED_CONFIG, edited())).toEqual([])
	})

	it('describes a renamed Practice', () => {
		expect(diffConfig(SEED_CONFIG, edited(['catalog.practices.sck.name', 'SCK']))).toEqual(['Rename Practice sck: Shakti Chalana Kriya → SCK'])
	})

	it('describes a hidden Step and showing it again', () => {
		const hidden = edited(['catalog.practices.sck.steps.swana.hidden', true])
		expect(diffConfig(SEED_CONFIG, hidden)).toEqual(['Hide Step Swana Kriya in Shakti Chalana Kriya'])
		expect(diffConfig(hidden, SEED_CONFIG)).toEqual(['Show Step Swana Kriya in Shakti Chalana Kriya'])
	})

	it('describes changed Defaults and allowed values in Catalog order', () => {
		const after = edited(
			['catalog.practices.shoonya.measures.0.default', 20],
			['catalog.practices.sck.steps.naga.measures.0.default', 6],
			['catalog.practices.sck.steps.naga.measures.0.allowed', [4, 6]],
		)
		expect(diffConfig(SEED_CONFIG, after)).toEqual([
			'Shakti Chalana Kriya Naga Kriya repetitions: default 8 → 6',
			'Shakti Chalana Kriya Naga Kriya repetitions: allowed 4, 6, 8 → 4, 6',
			'Shoonya Meditation minutes: default 15 → 20',
		])
	})

	it('describes a changed unit, kind, and multiplied measure, and a removed measure', () => {
		const after = edited(
			['catalog.practices.shoonya.measures.0.unit', 'seconds'],
			['catalog.practices.sck.steps.nadha.measures.0', { kind: 'count', id: 'done', unit: 'times', default: 1 }],
			['catalog.practices.yogasanas.measures', [{ kind: 'count', id: 'postures', unit: 'postures', default: 65 }]],
		)
		expect(diffConfig(SEED_CONFIG, after)).toEqual([
			'Remove measure seconds from Yogasanas',
			'Shakti Chalana Kriya Nadha Kriya done: kind done → count',
			'Shakti Chalana Kriya Nadha Kriya done: unit none → times',
			'Shoonya Meditation minutes: unit minutes → seconds',
		])
		expect(diffConfig(after, SEED_CONFIG)).toContain('Add measure seconds to Yogasanas')
	})

	it('describes a measure that starts or stops multiplying another', () => {
		const plain = edited(['catalog.practices.yogasanas.measures.1', { kind: 'count', id: 'seconds', unit: 'seconds', default: 15 }])
		expect(diffConfig(SEED_CONFIG, plain)).toEqual(['Yogasanas seconds: multiplies "postures" → nothing'])
		expect(diffConfig(plain, SEED_CONFIG)).toEqual(['Yogasanas seconds: multiplies nothing → "postures"'])
	})

	it('describes a measure that starts multiplying a measure whose id is nothing', () => {
		const nothing = { kind: 'count', id: 'nothing', unit: 'postures', default: 1 }
		const plain = edited(['catalog.practices.yogasanas.measures', [nothing, { kind: 'count', id: 'seconds', unit: 'seconds', default: 15 }]])
		const multiplying = edited(['catalog.practices.yogasanas.measures', [nothing, { kind: 'count', id: 'seconds', unit: 'seconds', default: 15, multiplies: 'nothing' }]])
		expect(diffConfig(plain, multiplying)).toEqual(['Yogasanas seconds: multiplies nothing → "nothing"'])
		expect(diffConfig(multiplying, plain)).toEqual(['Yogasanas seconds: multiplies "nothing" → nothing'])
	})

	it('is empty for a Config imported from its own export', () => {
		const withRoutine = edited(['routines.+', shambhaviTwice])
		const reimported = parseConfigJson(encodeConfigJson(withRoutine), withRoutine)
		expect(reimported.ok && diffConfig(withRoutine, reimported.config)).toEqual([])
	})

	it('describes added, changed, and removed Routines', () => {
		const withRoutine = edited(['routines.+', shambhaviTwice])
		expect(diffConfig(SEED_CONFIG, withRoutine)).toEqual(['Add Routine Shambhavi Mahamudra Kriya 2 times a day since 2026-12-01, 40-day Mandala from 2026-12-01'])
		const changed = edited(['routines.+', { ...shambhaviTwice, timesPerDay: 1 }])
		expect(diffConfig(withRoutine, changed)).toEqual(['Change Routine Shambhavi Mahamudra Kriya: 2 times a day → once a day'])
		expect(diffConfig(withRoutine, SEED_CONFIG)).toEqual(['Remove Routine Shambhavi Mahamudra Kriya 2 times a day since 2026-12-01, 40-day Mandala from 2026-12-01'])
	})

	it('describes an ended Routine and one turned back on', () => {
		const running = edited(['routines.+', shambhaviTwice])
		const ended = edited(['routines.+', { ...shambhaviTwice, until: '2026-12-08' }])
		expect(diffConfig(running, ended)).toEqual(['Ended Routine Shambhavi Mahamudra Kriya on 2026-12-08'])
		expect(diffConfig(ended, running)).toEqual(['Turned Routine Shambhavi Mahamudra Kriya back on'])
		expect(diffConfig(SEED_CONFIG, ended)).toEqual(['Add Routine Shambhavi Mahamudra Kriya 2 times a day since 2026-12-01, 40-day Mandala from 2026-12-01, ended 2026-12-08'])
	})

	it('ignores a leftover active field', () => {
		expect(diffConfig(edited(['routines.+', shambhaviTwice]), edited(['routines.+', { ...shambhaviTwice, active: false }]))).toEqual([])
	})

	it('describes moving a Practice between Groups, changing a Step hint, and localizes measure fields in zh-CN', () => {
		const moved = edited(['catalog.practices.shoonya.groupId', 'hatha-yoga'])
		expect(diffConfig(SEED_CONFIG, moved)).toEqual(['Move Practice Shoonya Meditation: Kriyas and meditations → Hatha Yoga'])

		const hintChanged = edited(['catalog.practices.sck.steps.mahath-prana.hint', 'Custom hint'])
		expect(diffConfig(SEED_CONFIG, hintChanged)).toEqual(['Shakti Chalana Kriya Mahath Prana Kriya hint: Always 3 Cycles → Custom hint'])

		const defaultChanged = edited(['catalog.practices.shoonya.measures.0.default', 20])
		expect(diffConfig(SEED_CONFIG, defaultChanged, 'zh-CN')).toEqual(['苏尼亚冥想 minutes：默认值 15 → 20'])

		const reorderedSteps: Config = {
			...SEED_CONFIG,
			catalog: {
				...SEED_CONFIG.catalog,
				practices: SEED_CONFIG.catalog.practices.map((p) => (p.id === 'sck' ? { ...p, steps: [...p.steps].reverse() } : p)),
			},
		}
		expect(configsEqual(SEED_CONFIG, reorderedSteps)).toBe(false)
		expect(diffConfig(SEED_CONFIG, reorderedSteps)).toEqual(['Reorder Steps in Shakti Chalana Kriya'])
	})
})

describe('parseConfigJson stricter validation', () => {
	it('rejects negative defaults, negative allowed values, self-multiplying measures, and Practices with both measures and steps', () => {
		const negDefault = parseConfigJson(seedWith(['catalog.practices.shoonya.measures.0.default', -5]), SEED_CONFIG)
		expect(negDefault.ok).toBe(false)

		const negAllowed = parseConfigJson(seedWith(['catalog.practices.sck.steps.naga.measures.0.allowed', [-4, 6, 8]]), SEED_CONFIG)
		expect(negAllowed.ok).toBe(false)

		const selfMult = parseConfigJson(
			seedWith(['catalog.practices.yogasanas.measures.1.multiplies', 'seconds']),
			SEED_CONFIG,
		)
		expect(selfMult.ok).toBe(false)

		const both = parseConfigJson(
			seedWith(['catalog.practices.shoonya.steps', [{ id: 's1', name: 'Step 1', measures: [{ kind: 'done', id: 'done', default: 1 }] }]]),
			SEED_CONFIG,
		)
		expect(both.ok).toBe(false)

		const paddedId = parseConfigJson(seedWith(['catalog.groups.+', { id: ' extra ', name: 'Extra' }]), SEED_CONFIG)
		expect(paddedId.ok).toBe(false)
		if (!paddedId.ok) expect(paddedId.errors.some((e) => /id/i.test(e))).toBe(true)

		const paddedKey = parseConfigJson(seedWith(['catalog.measureKeys', [' shoonya/minutes ']]), SEED_CONFIG)
		expect(paddedKey.ok).toBe(false)
	})
})
