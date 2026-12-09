import { describe, expect, it } from 'vitest'
import { entryMinutes, pickablePractices, SEED_CATALOG } from './catalog'
import type { GroupId, MeasureValues, PracticeId } from './types'

describe('pickablePractices', () => {
	const kriyas = 'kriyas-and-meditations' as GroupId
	const hiddenGroup = { ...SEED_CATALOG, groups: SEED_CATALOG.groups.map((g) => (g.id === kriyas ? { ...g, hidden: true } : g)) }

	it('leaves out Practices of a hidden Group, as Today does', () => {
		const ids = pickablePractices(hiddenGroup).map((p) => p.id)
		expect(ids).not.toContain('shambhavi')
		expect(ids).toContain('surya-kriya')
	})

	it('keeps the Practice an Entry or Routine already has, even when it is hidden', () => {
		expect(pickablePractices(hiddenGroup, 'sck' as PracticeId).map((p) => p.id)).toContain('sck')
	})
})

describe('entryMinutes', () => {
	const yogasanas = (values: Record<string, number>) => entryMinutes({ practiceId: 'yogasanas' as PracticeId, values: values as MeasureValues }, SEED_CATALOG)

	it('multiplies the hold time by the Postures', () => {
		expect(yogasanas({ 'yogasanas/postures': 65, 'yogasanas/seconds': 15 })).toBe(16.25)
	})

	it('is 0 when the Practitioner recorded 0 Postures', () => {
		expect(yogasanas({ 'yogasanas/postures': 0, 'yogasanas/seconds': 15 })).toBe(0)
	})

	it('records no time when the Postures were not recorded, since a missing value is not 0', () => {
		expect(yogasanas({ 'yogasanas/seconds': 15 })).toBeNull()
	})
})
