import { measureKey } from './ids'
import type { Catalog, Config, GroupId, MeasureDef, MeasureId, MeasureKey, MeasureValues, PracticeDef, PracticeId, Revision, StepDef, StepId, Unit } from './types'

const count = (id: string, unit: Unit, def: number, extra: { allowed?: number[]; multiplies?: string } = {}): MeasureDef => ({
	kind: 'count',
	id: id as MeasureId,
	unit,
	default: def,
	...(extra.allowed ? { allowed: extra.allowed } : {}),
	...(extra.multiplies ? { multiplies: extra.multiplies as MeasureId } : {}),
})
const done = (): MeasureDef => ({ kind: 'done', id: 'done' as MeasureId, default: 1 })
const step = (id: string, name: string, measures: MeasureDef[], hint?: string): StepDef => ({
	id: id as StepId,
	name,
	measures,
	...(hint ? { hint } : {}),
})
const practice = (id: string, groupId: string, name: string, measures: MeasureDef[], steps: StepDef[] = []): PracticeDef => ({
	id: id as PracticeId,
	groupId: groupId as GroupId,
	name,
	measures,
	steps,
})

const HATHA = 'hatha-yoga'
const KRIYAS = 'kriyas-and-meditations'

const practices: PracticeDef[] = [
	practice('upa-yoga', HATHA, 'Upa Yoga', [count('minutes', 'minutes', 5)]),
	practice('yoga-namaskar', HATHA, 'Yoga Namaskar', [count('cycles', 'cycles', 3)]),
	practice('surya-kriya', HATHA, 'Surya Kriya', [count('cycles', 'cycles', 1)]),
	practice('surya-shakti', HATHA, 'Surya Shakti', [], [
		step('slow', 'Slow', [count('cycles', 'cycles', 3)], 'Warm-up: 3 slow Cycles, or 1 Surya Kriya first'),
		step('fast', 'Fast', [count('cycles', 'cycles', 0)]),
	]),
	practice('angamardana', HATHA, 'Angamardana', [count('minutes', 'minutes', 30)]),
	practice('yogasanas', HATHA, 'Yogasanas', [
		count('postures', 'postures', 65),
		count('seconds', 'seconds', 15, { multiplies: 'postures' }),
	]),
	practice('bhuta-shuddhi', HATHA, 'Bhuta Shuddhi', [count('times', 'times', 1)]),
	practice('shambhavi', KRIYAS, 'Shambhavi Mahamudra Kriya', [count('times', 'times', 1)]),
	practice('sck', KRIYAS, 'Shakti Chalana Kriya', [], [
		step('nadha', 'Nadha Kriya', [done()]),
		step('mudra', 'Mudra Kriya', [done()]),
		step('sukha-pranayama', 'Sukha Pranayama', [done()]),
		step('mahath-prana', 'Mahath Prana Kriya', [count('repetitions', 'repetitions', 15)], 'Always 3 Cycles'),
		step('swana', 'Swana Kriya', [count('repetitions', 'repetitions', 15)]),
		step('kaka', 'Kaka Kriya', [count('repetitions', 'repetitions', 15)]),
		step('naga', 'Naga Kriya', [count('repetitions', 'repetitions', 8, { allowed: [4, 6, 8] })], '1 Cycle'),
		step('pancha-sahitha', 'Pancha Sahitha Kriya', [done()]),
	]),
	practice('shoonya', KRIYAS, 'Shoonya Meditation', [count('minutes', 'minutes', 15)]),
	practice('isha-kriya', KRIYAS, 'Isha Kriya', [count('times', 'times', 1)]),
]

/** Every MeasureKey of a Practice, Steps in order, as the Log CSV names its columns. */
export function practiceMeasureKeys(p: PracticeDef): MeasureKey[] {
	return [
		...p.measures.map((m) => measureKey(p.id, m.id)),
		...p.steps.flatMap((s) => s.measures.map((m) => measureKey(p.id, m.id, s.id))),
	]
}

export const SEED_CATALOG: Catalog = {
	groups: [
		{ id: HATHA as GroupId, name: 'Hatha Yoga' },
		{ id: KRIYAS as GroupId, name: 'Kriyas and meditations' },
	],
	practices,
	measureKeys: practices.flatMap(practiceMeasureKeys),
}

export const SEED_CONFIG: Config = { v: 1, catalog: SEED_CATALOG, routines: [] }

export function findPractice(catalog: Catalog, id: PracticeId): PracticeDef | undefined {
	return catalog.practices.find((p) => p.id === id)
}

/** The Default values that pre-fill a new Entry for a Practice. Hidden Steps are left out. */
export function defaultValues(p: PracticeDef): Record<MeasureKey, number> {
	const values: Record<MeasureKey, number> = {}
	for (const m of p.measures) values[measureKey(p.id, m.id)] = m.default
	for (const s of p.steps) {
		if (s.hidden) continue
		for (const m of s.measures) values[measureKey(p.id, m.id, s.id)] = m.default
	}
	return values
}

/** Same calculation as `entryMinutes`, using a pre-resolved PracticeDef to avoid scanning the Catalog. */
export function entryMinutesForPractice(values: MeasureValues, p: PracticeDef): number | null {
	let minutes: number | null = null
	const add = (n: number) => (minutes = (minutes ?? 0) + n)
	const visit = (measures: readonly MeasureDef[], stepId?: StepId) => {
		for (const m of measures) {
			if (m.kind !== 'count') continue
			const value = values[measureKey(p.id, m.id, stepId)]
			if (value === undefined) continue
			if (m.unit === 'minutes') add(value)
			if (m.unit === 'seconds') {
				const times = m.multiplies ? values[measureKey(p.id, m.multiplies, stepId)] : 1
				if (times !== undefined) add((value * times) / 60)
			}
		}
	}
	visit(p.measures)
	for (const s of p.steps) visit(s.measures, s.id)
	return minutes
}

/**
 * Total minutes of one Entry, or null when its Practice records no time.
 * Minutes measures add up. A seconds measure that `multiplies` another measure
 * counts once per unit of it, so Yogasanas is postures x seconds. When the measure it
 * multiplies was not recorded, the hold time adds nothing: a missing value is not 0.
 */
export function entryMinutes(entry: Pick<Revision, 'practiceId' | 'values'>, catalog: Catalog): number | null {
	const p = findPractice(catalog, entry.practiceId)
	return p ? entryMinutesForPractice(entry.values, p) : null
}

/**
 * Practices offered for a new Entry or Routine: neither the Practice nor its Group is hidden.
 * `keep`, the Practice the Entry or Routine already has, stays in the list even when hidden.
 */
export function pickablePractices(catalog: Catalog, keep?: PracticeId): PracticeDef[] {
	const hiddenGroups = new Set(catalog.groups.filter((g) => g.hidden).map((g) => g.id))
	return catalog.practices.filter((p) => p.id === keep || (!p.hidden && !hiddenGroups.has(p.groupId)))
}
