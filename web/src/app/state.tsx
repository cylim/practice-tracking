// Web React adapter over the shared PracticeController in @practice-tracking/core.
// Default language for Web is English ('en').
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
	createPracticeController,
	getMessages,
	isLocale,
	loadSnapshot,
	type ConfigImportPreview,
	type CsvImportPreview,
	type LoadedSnapshot,
	type Locale,
	type LogImportPreview,
	type LogImportResult,
	type Messages,
	type PracticeController,
	type Store,
	type SyncImportPreview,
	type UnifiedImportPreview,
} from '@practice-tracking/core'
import { openStore } from '../store/db'
import { downloadText } from './download'

export type { ConfigImportPreview, CsvImportPreview, LogImportPreview, LogImportResult, SyncImportPreview, UnifiedImportPreview }

export const WEB_DEFAULT_LOCALE: Locale = 'en'
const LOCALE_HINT_KEY = 'pt:locale'

/** Reads the cached locale hint synchronously for first-paint splash and error screens. */
export function cachedWebLocale(): Locale {
	try {
		const raw = globalThis.localStorage?.getItem(LOCALE_HINT_KEY)
		return isLocale(raw) ? raw : WEB_DEFAULT_LOCALE
	} catch {
		return WEB_DEFAULT_LOCALE
	}
}

function writeCachedWebLocale(locale: Locale): void {
	try {
		globalThis.localStorage?.setItem(LOCALE_HINT_KEY, locale)
	} catch {
		// Private browsing or blocked storage.
	}
}

export interface AppState extends PracticeController {
	readonly messages: Messages
	planImport(file: File): Promise<UnifiedImportPreview>
	planConfigImport(file: File): Promise<ConfigImportPreview>
}

type Load =
	| { readonly status: 'loading' }
	| { readonly status: 'failed'; readonly message: string }
	| { readonly status: 'ready'; readonly data: LoadedSnapshot }

const AppContext = createContext<AppState | null>(null)

export function useApp(): AppState {
	const state = useContext(AppContext)
	if (!state) throw new Error('useApp must be used inside AppProvider')
	return state
}

async function load(): Promise<LoadedSnapshot> {
	const store = await openStore()
	return loadSnapshot(store, WEB_DEFAULT_LOCALE)
}

export function AppProvider({ children, loading, failed }: { children: ReactNode; loading: ReactNode; failed: (message: string) => ReactNode }) {
	const [state, setState] = useState<Load>({ status: 'loading' })

	useEffect(() => {
		let cancelled = false
		let opened: Store | null = null
		load().then(
			(data) => {
				opened = data.store
				if (cancelled) data.store.close()
				else setState({ status: 'ready', data })
			},
			(error: unknown) => {
				if (!cancelled) setState({ status: 'failed', message: error instanceof Error ? error.message : String(error) })
			},
		)
		// Ask the browser not to evict the Log under storage pressure. Clearing site data still deletes it.
		void navigator.storage?.persist?.().catch(() => false)
		return () => {
			cancelled = true
			opened?.close()
		}
	}, [])

	const data = state.status === 'ready' ? state.data : null
	const latestDataRef = useRef<LoadedSnapshot | null>(null)
	useEffect(() => {
		latestDataRef.current = data
	}, [data])
	const getLatestSnapshot = useCallback(
		(fallback: LoadedSnapshot) => latestDataRef.current ?? fallback,
		[],
	)
	const value = useMemo(() => {
		if (!data) return null
		// Functional update, so two writes that finish together both land.
		const patch = (changes: Partial<LoadedSnapshot>) =>
			setState((s) => {
				if (s.status !== 'ready') return s
				const next = { ...s.data, ...changes }
				latestDataRef.current = next
				return { status: 'ready', data: next }
			})
		return buildState(data, patch, () => getLatestSnapshot(data))
	}, [data, getLatestSnapshot])

	useEffect(() => {
		if (value) {
			document.documentElement.lang = value.locale
			writeCachedWebLocale(value.locale)
		}
	}, [value])

	if (state.status === 'loading') return loading
	if (state.status === 'failed') return failed(state.message)
	return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function buildState(
	data: LoadedSnapshot,
	set: (changes: Partial<LoadedSnapshot>) => void,
	getSnapshot?: () => LoadedSnapshot,
): AppState {
	const controller = createPracticeController(
		data,
		set,
		{
			saveFile: (file) => downloadText(file.fileName, file.content, file.mimeType),
		},
		getSnapshot,
	)
	return Object.assign(Object.create(controller) as PracticeController, {
		messages: getMessages(controller.locale),
		planImport: async (file: File) => controller.planImportBytes(file.name, new Uint8Array(await file.arrayBuffer())),
		planConfigImport: async (file: File) => controller.planConfigImportText(file.name, await file.text()),
	})
}
