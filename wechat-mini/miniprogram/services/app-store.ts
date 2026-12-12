// Reactive singleton application store for WeChat Mini Program pages.
// Wraps @practice-tracking/core's PracticeController with default locale 'zh-CN',
// manages page subscriptions, unsaved Catalog drafts across tab switches, Undo toast state,
// and native WeChat tabBar text/badge synchronization.
import {
	createPracticeController,
	getMessages,
	loadSnapshot,
	type Catalog,
	type ControllerIO,
	type LoadedSnapshot,
	type Locale,
	type Messages,
	type PracticeController,
	type Store,
	type TabKey,
} from '../core/index'
import { exportFileInWeChat } from './wx-file-io'
import { createWxStore } from './wx-store'

export const MINI_DEFAULT_LOCALE: Locale = 'zh-CN'

const TAB_KEYS: readonly TabKey[] = ['today', 'history', 'stats', 'sync', 'settings']

export interface MiniToast {
	readonly id: number
	readonly message: string
	readonly detail?: string
	readonly actionLabel?: string
	readonly actionRun?: () => Promise<unknown> | unknown
}

export interface CatalogDraft {
	readonly base: Catalog
	readonly edited: Catalog
	readonly saving?: boolean
}

export interface MiniAppSnapshot {
	readonly ready: boolean
	readonly error: string | null
	readonly controller: PracticeController | null
	readonly messages: Messages
	readonly locale: Locale
	readonly toast: MiniToast | null
	readonly catalogDraft: CatalogDraft | null
}

type Listener = (snapshot: MiniAppSnapshot) => void

export class MiniAppStore {
	private snapshotData: LoadedSnapshot | null = null
	private controller: PracticeController | null = null
	private error: string | null = null
	private toast: MiniToast | null = null
	private toastSeq = 0
	private toastTimer: ReturnType<typeof setTimeout> | null = null
	private catalogDraft: CatalogDraft | null = null
	private listeners = new Set<Listener>()
	private initPromise: Promise<void> | null = null
	private lastExportOutcome: 'shared' | 'copied' | null = null
	private readonly storeFactory: () => Store
	private readonly io: ControllerIO
	private readonly syncChrome: boolean

	constructor(options?: { storeFactory?: () => Store; io?: ControllerIO; syncChrome?: boolean }) {
		this.storeFactory = options?.storeFactory ?? (() => createWxStore())
		this.io = options?.io ?? {
			saveFile: async (file) => {
				this.lastExportOutcome = await exportFileInWeChat(file)
			},
		}
		this.syncChrome = options?.syncChrome ?? true
	}

	getLastExportOutcome(): 'shared' | 'copied' | null {
		return this.lastExportOutcome
	}

	init(): Promise<void> {
		if (!this.initPromise) {
			const pending = this.load().finally(() => {
				if (this.controller === null && this.initPromise === pending) {
					this.initPromise = null
				}
			})
			this.initPromise = pending
		}
		return this.initPromise
	}

	private async load(): Promise<void> {
		try {
			const store = this.storeFactory()
			const loaded = await loadSnapshot(store, MINI_DEFAULT_LOCALE)
			this.applySnapshot(loaded)
		} catch (err) {
			this.error = err instanceof Error ? err.message : String(err)
			this.emit()
		}
	}

	private applySnapshot(next: LoadedSnapshot): void {
		const localeChanged = this.snapshotData !== null && this.snapshotData.locale !== next.locale
		this.snapshotData = next
		this.controller = createPracticeController(
			next,
			(changes) => {
				if (!this.snapshotData) return
				this.applySnapshot({ ...this.snapshotData, ...changes })
			},
			this.io,
			() => this.snapshotData ?? next,
		)
		this.error = null
		if (localeChanged) {
			if (this.toastTimer !== null) {
				clearTimeout(this.toastTimer)
				this.toastTimer = null
			}
			this.toast = null
		}
		this.syncTabBar()
		this.emit()
	}

	getState(): MiniAppSnapshot {
		const locale = this.controller?.locale ?? MINI_DEFAULT_LOCALE
		return {
			ready: this.controller !== null,
			error: this.error,
			controller: this.controller,
			messages: getMessages(locale),
			locale,
			toast: this.toast,
			catalogDraft: this.catalogDraft,
		}
	}

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}

	private emit(): void {
		const state = this.getState()
		for (const listener of this.listeners) listener(state)
	}

	setCatalogDraft(next: CatalogDraft | null | ((prev: CatalogDraft | null) => CatalogDraft | null)): void {
		this.catalogDraft = typeof next === 'function' ? next(this.catalogDraft) : next
		this.emit()
	}

	showToast(input: { message: string; detail?: string; actionLabel?: string; actionRun?: () => Promise<unknown> | unknown }): void {
		if (this.toastTimer !== null) clearTimeout(this.toastTimer)
		const id = ++this.toastSeq
		this.toast = {
			id,
			message: input.message,
			...(input.detail ? { detail: input.detail } : {}),
			...(input.actionLabel && input.actionRun ? { actionLabel: input.actionLabel, actionRun: input.actionRun } : {}),
		}
		const ms = input.detail ? 8000 : input.actionRun ? 6000 : 3200
		this.toastTimer = setTimeout(() => {
			if (this.toast?.id === id) {
				this.toast = null
				this.toastTimer = null
				this.emit()
			}
		}, ms)
		this.emit()
	}

	dismissToast(): void {
		if (this.toastTimer !== null) {
			clearTimeout(this.toastTimer)
			this.toastTimer = null
		}
		this.toast = null
		this.emit()
	}

	async runToastAction(): Promise<void> {
		const current = this.toast
		if (!current?.actionRun) return
		this.dismissToast()
		try {
			await current.actionRun()
		} catch (err) {
			const m = this.getState().messages
			this.showToast({
				message: m.common.couldNotAction(current.actionLabel ?? m.common.save),
				detail: err instanceof Error ? err.message : String(err),
				...(current.actionLabel ? { actionLabel: current.actionLabel } : {}),
				actionRun: current.actionRun,
			})
		}
	}

	/** Keeps WeChat native tabBar labels localized, hides tabBar during first-launch naming, and updates the Sync badge. */
	syncTabBar(): void {
		if (!this.syncChrome || typeof wx === 'undefined') return
		const state = this.getState()
		const m = state.messages
		if (state.ready && state.controller?.device === null) {
			try {
				wx.hideTabBar?.({ animation: false, fail: () => {} })
			} catch {
				// Ignore when current page is not a tabBar page.
			}
			return
		}
		if (state.ready && state.controller?.device !== null) {
			try {
				wx.showTabBar?.({ animation: false, fail: () => {} })
			} catch {
				// Ignore when current page is not a tabBar page.
			}
		}
		TAB_KEYS.forEach((key, index) => {
			try {
				wx.setTabBarItem({ index, text: m.tabs[key], fail: () => {} })
			} catch {
				// Ignore when current page is not a tabBar page.
			}
		})
		const syncIndex = TAB_KEYS.indexOf('sync')
		const alerts = state.controller ? state.controller.openConflicts.length + state.controller.duplicates.length : 0
		try {
			if (alerts > 0) {
				wx.setTabBarBadge({ index: syncIndex, text: alerts > 99 ? '99+' : String(alerts), fail: () => {} })
			} else {
				wx.removeTabBarBadge({ index: syncIndex, fail: () => {} })
			}
		} catch {
			// Ignore when current page is not a tabBar page.
		}
	}

	setNavTitle(title: string): void {
		if (!this.syncChrome || typeof wx === 'undefined') return
		try {
			wx.setNavigationBarTitle({ title, fail: () => {} })
		} catch {
			// Ignore in non-page contexts.
		}
	}
}

export const appStore = new MiniAppStore()
