// URL hash routing, so the browser back button moves between screens. No router package.
import { useSyncExternalStore } from 'react'
import type { EntryId, PracticeId } from '@practice-tracking/core'

export type Tab = 'today' | 'history' | 'stats' | 'sync' | 'settings'

export type Route =
	| { readonly screen: Tab }
	| { readonly screen: 'new-entry'; readonly practiceId: PracticeId }
	| { readonly screen: 'edit-entry'; readonly entryId: EntryId }

export const TABS: readonly Tab[] = ['today', 'history', 'stats', 'sync', 'settings']

/** Reads a route from a location hash. A hash this app did not write, such as one with a broken `%` escape, opens Today. */
export function parseHash(hash: string): Route {
	let parts: string[]
	try {
		parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
	} catch {
		return { screen: 'today' }
	}
	const [head, arg] = parts
	if (head === 'log' && arg) return { screen: 'new-entry', practiceId: arg as PracticeId }
	if (head === 'entry' && arg) return { screen: 'edit-entry', entryId: arg as EntryId }
	const tab = TABS.find((t) => t === head)
	return { screen: tab ?? 'today' }
}

export function routeHash(route: Route): string {
	switch (route.screen) {
		case 'new-entry':
			return `#/log/${encodeURIComponent(route.practiceId)}`
		case 'edit-entry':
			return `#/entry/${encodeURIComponent(route.entryId)}`
		default:
			return `#/${route.screen}`
	}
}

function subscribe(onChange: () => void): () => void {
	window.addEventListener('hashchange', onChange)
	return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
	const hash = useSyncExternalStore(subscribe, () => window.location.hash)
	return parseHash(hash)
}

/** In-app navigation depth stored on each history entry, so `goBack` knows whether Back stays in the app. */
function depth(): number {
	const state: unknown = window.history.state
	if (typeof state === 'object' && state !== null && 'depth' in state && typeof state.depth === 'number') return state.depth
	return 0
}

export function navigate(route: Route): void {
	const next = depth() + 1
	window.location.hash = routeHash(route)
	window.history.replaceState({ depth: next }, '')
}

/** Goes back one screen, or to Today when the app was opened straight onto this screen. */
export function goBack(): void {
	if (depth() > 0) window.history.back()
	else window.location.replace(routeHash({ screen: 'today' }))
}
