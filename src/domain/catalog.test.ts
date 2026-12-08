import { describe, expect, it } from 'vitest'
import { pickablePractices, SEED_CATALOG } from './catalog'
import type { GroupId, PracticeId } from './types'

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
