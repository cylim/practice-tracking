import { describe, expect, it } from 'vitest'
import { SEED_CATALOG, defaultValues, findPractice } from '../domain/catalog'
import type { Catalog, GroupId, MeasureId, MeasureKey, PracticeId, StepId } from '../domain/types'
import { addPractice, addStep, canAddStep, catalogProblems, parseAllowed, uniqueId, updateMeasure, updatePractice, updateStep } from './catalog-edit'

const HATHA = 'hatha-yoga' as GroupId

describe('uniqueId', () => {
	it('makes a slug and avoids ids already taken', () => {
		expect(uniqueId('Kapalbhati', [])).toBe('kapalbhati')
		expect(uniqueId('Surya Kriya', ['surya-kriya'])).toBe('surya-kriya-2')
		expect(uniqueId('Surya Kriya', ['surya-kriya', 'surya-kriya-2'])).toBe('surya-kriya-3')
	})
})

describe('addPractice', () => {
	it('adds a count Practice after the last Practice of its Group and appends its MeasureKey', () => {
		const { catalog, practiceId } = addPractice(SEED_CATALOG, { groupId: HATHA, name: 'Jala Neti', measure: { kind: 'count', unit: 'times', default: 1 } })
		expect(practiceId).toBe('jala-neti')
		expect(catalog.measureKeys.slice(0, SEED_CATALOG.measureKeys.length)).toEqual(SEED_CATALOG.measureKeys)
		expect(catalog.measureKeys.at(-1)).toBe('jala-neti/times')
		const ids = catalog.practices.map((p) => p.id)
		expect(ids.indexOf(practiceId)).toBe(ids.indexOf('bhuta-shuddhi' as PracticeId) + 1)
		const p = findPractice(catalog, practiceId)
		expect(p && defaultValues(p)).toEqual({ 'jala-neti/times': 1 })
	})
	it('adds a done Practice', () => {
		const { catalog, practiceId } = addPractice(SEED_CATALOG, { groupId: HATHA, name: 'Sit', measure: { kind: 'done' } })
		expect(catalog.measureKeys.at(-1)).toBe(`${practiceId}/done`)
	})
	it('adds a Practice measured in Steps', () => {
		const { catalog, practiceId } = addPractice(SEED_CATALOG, { groupId: HATHA, name: 'Nadi Shuddhi', firstStep: { name: 'Left', measure: { kind: 'count', unit: 'cycles', default: 9 } } })
		const p = findPractice(catalog, practiceId)
		expect(p?.measures).toEqual([])
		expect(catalog.measureKeys.at(-1)).toBe('nadi-shuddhi/left/cycles')
	})
	it('never reuses the id of a hidden Practice', () => {
		const hidden = updatePractice(SEED_CATALOG, 'upa-yoga' as PracticeId, { hidden: true })
		const { practiceId } = addPractice(hidden, { groupId: HATHA, name: 'Upa Yoga', measure: { kind: 'count', unit: 'minutes', default: 5 } })
		expect(practiceId).toBe('upa-yoga-2')
	})
	it('never reuses the id of a Practice that a Config import dropped but measureKeys still names', () => {
		const dropped: Catalog = { ...SEED_CATALOG, practices: SEED_CATALOG.practices.filter((p) => p.id !== 'upa-yoga') }
		const { catalog, practiceId } = addPractice(dropped, { groupId: HATHA, name: 'Upa Yoga', measure: { kind: 'count', unit: 'minutes', default: 5 } })
		expect(practiceId).toBe('upa-yoga-2')
		expect(catalog.measureKeys.at(-1)).toBe('upa-yoga-2/minutes')
	})
})

describe('addStep', () => {
	it('appends a Step to a Practice with Steps and appends its MeasureKey', () => {
		const catalog = addStep(SEED_CATALOG, 'surya-shakti' as PracticeId, 'Cool down', { kind: 'done' })
		const p = findPractice(catalog, 'surya-shakti' as PracticeId)
		expect(p?.steps.map((s) => s.name)).toEqual(['Slow', 'Fast', 'Cool down'])
		expect(catalog.measureKeys).toEqual([...SEED_CATALOG.measureKeys, 'surya-shakti/cool-down/done'])
	})
	it('never reuses the id of a Step that a Config import dropped but measureKeys still names', () => {
		const dropped: Catalog = {
			...SEED_CATALOG,
			practices: SEED_CATALOG.practices.map((p) => (p.id === 'surya-shakti' ? { ...p, steps: p.steps.filter((s) => s.id !== 'fast') } : p)),
		}
		const catalog = addStep(dropped, 'surya-shakti' as PracticeId, 'Fast', { kind: 'count', unit: 'cycles', default: 0 })
		expect(findPractice(catalog, 'surya-shakti' as PracticeId)?.steps.map((s) => s.id)).toEqual(['slow', 'fast-2'])
		expect(catalog.measureKeys).toEqual([...SEED_CATALOG.measureKeys, 'surya-shakti/fast-2/cycles'])
	})
	it('refuses a Practice that records values on itself', () => {
		const upa = findPractice(SEED_CATALOG, 'upa-yoga' as PracticeId)
		expect(upa && canAddStep(upa)).toBe(false)
		expect(addStep(SEED_CATALOG, 'upa-yoga' as PracticeId, 'Extra', { kind: 'done' })).toEqual(SEED_CATALOG)
	})
})

describe('updateMeasure and updateStep', () => {
	it('changes a Default and the allowed values', () => {
		const sck = 'sck' as PracticeId
		const naga = 'naga' as StepId
		const reps = 'repetitions' as MeasureId
		let catalog = updateMeasure(SEED_CATALOG, sck, naga, reps, { default: 6 })
		const sckDef = findPractice(catalog, sck)
		expect(sckDef && defaultValues(sckDef)['sck/naga/repetitions' as MeasureKey]).toBe(6)
		catalog = updateMeasure(catalog, sck, naga, reps, { allowed: null })
		const step = findPractice(catalog, sck)?.steps.find((s) => s.id === naga)
		expect(step?.measures[0]).toEqual({ kind: 'count', id: 'repetitions', unit: 'repetitions', default: 6 })
	})
	it('hides a Step, which drops it from Defaults but keeps its MeasureKey', () => {
		const catalog = updateStep(SEED_CATALOG, 'surya-shakti' as PracticeId, 'fast' as StepId, { hidden: true })
		const p = findPractice(catalog, 'surya-shakti' as PracticeId)
		expect(p && defaultValues(p)).toEqual({ 'surya-shakti/slow/cycles': 3 })
		expect(catalog.measureKeys).toEqual(SEED_CATALOG.measureKeys)
	})
})

describe('parseAllowed and catalogProblems', () => {
	it('parses a comma list and treats blank as no allowed set', () => {
		expect(parseAllowed('8, 4,6')).toEqual({ ok: true, allowed: [4, 6, 8] })
		expect(parseAllowed('  ')).toEqual({ ok: true, allowed: null })
		expect(parseAllowed('4, six').ok).toBe(false)
	})
	it('reports a Default outside its allowed values and blank names', () => {
		expect(catalogProblems(SEED_CATALOG)).toEqual([])
		const bad = updateMeasure(SEED_CATALOG, 'sck' as PracticeId, 'naga' as StepId, 'repetitions' as MeasureId, { default: 5 })
		expect(catalogProblems(bad)).toEqual(['Shakti Chalana Kriya, Naga Kriya: the Default 5 is not one of the allowed values 4, 6, 8.'])
		expect(catalogProblems(updatePractice(SEED_CATALOG, 'sck' as PracticeId, { name: ' ' }))).toEqual(['Practice sck needs a name.'])
	})
})

describe('uniqueId for names without Latin letters', () => {
	it('keeps Tamil letters, so two devices that add different Practices get different ids', () => {
		const onPhone = uniqueId('ஜல நேதி', [])
		const onLaptop = uniqueId('நாடி சுத்தி', [])
		expect(onPhone).not.toBe(onLaptop)
		expect(onPhone).toBe('ஜல-நேதி')
		expect(uniqueId('Café Kriya', [])).toBe('cafe-kriya')
	})

	it('gives a name with no letters or digits a random id, not one every device shares', () => {
		expect(uniqueId('***', [])).not.toBe(uniqueId('!!!', []))
	})
})
