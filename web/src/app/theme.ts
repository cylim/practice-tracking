import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const THEME_KEY = 'pt:theme'
const listeners = new Set<() => void>()

function isThemePreference(value: unknown): value is ThemePreference {
	return value === 'system' || value === 'light' || value === 'dark'
}

export function getThemePreference(): ThemePreference {
	try {
		const raw = globalThis.localStorage?.getItem(THEME_KEY)
		return isThemePreference(raw) ? raw : 'system'
	} catch {
		return 'system'
	}
}

export function applyTheme(pref: ThemePreference): void {
	if (typeof document === 'undefined') return
	if (pref === 'system') delete document.documentElement.dataset.theme
	else document.documentElement.dataset.theme = pref
}

export function initTheme(): void {
	applyTheme(getThemePreference())
}

export function setThemePreference(pref: ThemePreference): void {
	try {
		globalThis.localStorage?.setItem(THEME_KEY, pref)
	} catch {
		// Private browsing or blocked storage.
	}
	applyTheme(pref)
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener)
	const onStorage = (e: StorageEvent) => {
		if (e.key === THEME_KEY) {
			applyTheme(getThemePreference())
			listener()
		}
	}
	window.addEventListener('storage', onStorage)
	return () => {
		listeners.delete(listener)
		window.removeEventListener('storage', onStorage)
	}
}

export function useTheme(): ThemePreference {
	return useSyncExternalStore(subscribe, getThemePreference)
}
