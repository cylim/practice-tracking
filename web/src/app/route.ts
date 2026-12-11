// URL hash routing, so the browser back button moves between screens. No router package.
import { useSyncExternalStore } from 'react'
import { isValidLocalDate, type EntryId, type LocalDate, type PracticeId } from '@practice-tracking/core'

export type Tab = 'today' | 'history' | 'stats' | 'sync' | 'settings'
export type NewEntryMode = 'single' | 'batch'

export type Route =
	| { readonly screen: 'today'; readonly day?: LocalDate }
	| { readonly screen: 'history' | 'stats' | 'sync' | 'settings' }
	| { readonly screen: 'new-entry'; readonly practiceId?: PracticeId; readonly day?: LocalDate; readonly mode?: NewEntryMode }
	| { readonly screen: 'edit-entry'; readonly entryId: EntryId }

export const TABS: readonly Tab[] = ['today', 'history', 'stats', 'sync', 'settings']

/** Reads a route from a location hash. A hash this app did not write, such as one with a broken `%` escape, opens Today. */
export function parseHash(hash: string): Route {
	const raw = hash.replace(/^#\/?/, '')
	const qIndex = raw.indexOf('?')
	const pathPart = qIndex >= 0 ? raw.slice(0, qIndex) : raw
	const queryPart = qIndex >= 0 ? raw.slice(qIndex + 1) : ''

	let parts: string[]
	try {
		parts = pathPart.split('/').map(decodeURIComponent)
	} catch {
		return { screen: 'today' }
	}
	const params = new URLSearchParams(queryPart)
	const rawDay = params.get('day')
	const day = rawDay && isValidLocalDate(rawDay) ? rawDay : undefined
	const rawMode = params.get('mode')
	const mode: NewEntryMode | undefined = rawMode === 'batch' || rawMode === 'single' ? rawMode : undefined

	const [head, arg] = parts
	if (head === 'log') {
		return {
			screen: 'new-entry',
			...(arg ? { practiceId: arg as PracticeId } : {}),
			...(day ? { day } : {}),
			...(mode ? { mode } : {}),
		}
	}
	if (head === 'entry' && arg) return { screen: 'edit-entry', entryId: arg as EntryId }
	const tab = TABS.find((t) => t === head)
	if (tab === 'today') return { screen: 'today', ...(day ? { day } : {}) }
	if (tab) return { screen: tab }
	return { screen: 'today' }
}

export function routeHash(route: Route): string {
	switch (route.screen) {
		case 'new-entry': {
			const base = route.practiceId ? `#/log/${encodeURIComponent(route.practiceId)}` : '#/log'
			const q = new URLSearchParams()
			if (route.day) q.set('day', route.day)
			if (route.mode) q.set('mode', route.mode)
			const qs = q.toString()
			return qs ? `${base}?${qs}` : base
		}
		case 'edit-entry':
			return `#/entry/${encodeURIComponent(route.entryId)}`
		case 'today':
			return route.day ? `#/today?day=${route.day}` : '#/today'
		default:
			return `#/${route.screen}`
	}
}

const routeListeners = new Set<() => void>()

function subscribe(onChange: () => void): () => void {
	routeListeners.add(onChange)
	window.addEventListener('hashchange', onChange)
	return () => {
		routeListeners.delete(onChange)
		window.removeEventListener('hashchange', onChange)
	}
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
	const nextHash = routeHash(route)
	if (window.location.hash === nextHash) return
	const next = depth() + 1
	window.location.hash = nextHash
	window.history.replaceState({ depth: next }, '')
}

/** Replaces the current URL hash in place without adding a browser history entry or clearing in-app depth. */
export function replaceRoute(route: Route): void {
	const nextHash = routeHash(route)
	if (window.location.hash === nextHash) return
	window.history.replaceState(window.history.state, '', nextHash)
	for (const listener of routeListeners) listener()
}

/** Goes back one screen, or to Today when the app was opened straight onto this screen. */
export function goBack(): void {
	if (depth() > 0) window.history.back()
	else window.location.replace(routeHash({ screen: 'today' }))
}
