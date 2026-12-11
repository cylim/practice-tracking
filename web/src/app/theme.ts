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

const LIGHT_THEME_COLOR = '#f2f1ec'
const DARK_THEME_COLOR = '#0c1015'

function syncThemeColorMeta(pref: ThemePreference): void {
	if (typeof document === 'undefined') return
	const existing = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
	const override = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-override]')
	if (pref === 'system') {
		override?.remove()
		for (const meta of existing) {
			const originalMedia = meta.dataset.origMedia
			if (originalMedia !== undefined) meta.media = originalMedia
		}
		return
	}
	const color = pref === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
	for (const meta of existing) {
		if (meta.hasAttribute('data-override')) continue
		if (meta.dataset.origMedia === undefined) meta.dataset.origMedia = meta.media
		meta.media = 'not all'
	}
	if (override) {
		override.content = color
	} else {
		const meta = document.createElement('meta')
		meta.name = 'theme-color'
		meta.content = color
		meta.setAttribute('data-override', 'true')
		document.head.appendChild(meta)
	}
}

export function applyTheme(pref: ThemePreference): void {
	if (typeof document === 'undefined') return
	if (pref === 'system') delete document.documentElement.dataset.theme
	else document.documentElement.dataset.theme = pref
	syncThemeColorMeta(pref)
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
