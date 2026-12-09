import { describe, expect, it } from 'vitest'
import { parseHash, routeHash, type Route } from './route'
import type { EntryId, PracticeId } from '@practice-tracking/core'

describe('parseHash', () => {
	it('reads back every route that routeHash writes, including ids that need escaping', () => {
		const routes: Route[] = [
			{ screen: 'today' },
			{ screen: 'stats' },
			{ screen: 'new-entry', practiceId: 'surya-shakti/fast' as PracticeId },
			{ screen: 'edit-entry', entryId: 'e 1%' as EntryId },
		]
		for (const route of routes) expect(parseHash(routeHash(route))).toEqual(route)
	})

	it('falls back to Today when the hash is not valid percent-encoding', () => {
		expect(parseHash('#/log/%E0%A4')).toEqual({ screen: 'today' })
		expect(parseHash('#/entry/%')).toEqual({ screen: 'today' })
	})

	it('falls back to Today for an unknown screen', () => {
		expect(parseHash('#/nowhere')).toEqual({ screen: 'today' })
		expect(parseHash('')).toEqual({ screen: 'today' })
	})
})
