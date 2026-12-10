import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const THEME_KEY = 'pt:theme'
const listeners = new Set<() => void>()

function isThemePreference(value: unknown): value is ThemePreference {
	return value === 'system' || value === 'light' || value === 'dark'
}

function readStoredPreference(): ThemePreference {
	try {
		const raw = globalThis.localStorage?.getItem(THEME_KEY)
		return isThemePreference(raw) ? raw : 'system'
	} catch {
		return 'system'
	}
}

let currentPreference: ThemePreference = readStoredPreference()
let storageSyncBound = false

function notify(): void {
	for (const listener of listeners) listener()
}

function ensureStorageSync(): void {
	if (storageSyncBound || typeof window === 'undefined') return
	storageSyncBound = true
	window.addEventListener('storage', (e: StorageEvent) => {
		if (e.key !== THEME_KEY && e.key !== null) return
		currentPreference = readStoredPreference()
		applyTheme(currentPreference)
		notify()
	})
}

export function getThemePreference(): ThemePreference {
	return currentPreference
}

export function applyTheme(pref: ThemePreference): void {
	if (typeof document === 'undefined') return
	if (pref === 'system') delete document.documentElement.dataset.theme
	else document.documentElement.dataset.theme = pref
}

export function initTheme(): void {
	currentPreference = readStoredPreference()
	applyTheme(currentPreference)
	ensureStorageSync()
}

export function setThemePreference(pref: ThemePreference): void {
	currentPreference = pref
	applyTheme(pref)
	try {
		globalThis.localStorage?.setItem(THEME_KEY, pref)
	} catch {
		// Private browsing or blocked storage: keep in-memory selection.
	}
	notify()
}

function subscribe(listener: () => void): () => void {
	ensureStorageSync()
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export function useTheme(): ThemePreference {
	return useSyncExternalStore(subscribe, getThemePreference)
}
