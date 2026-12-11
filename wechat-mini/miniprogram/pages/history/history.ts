import {
	addDays,
	dayLabel,
	dayTotalMinutes,
	displayPracticeName,
	displayPracticeNameById,
	entriesByDay,
	formatDay,
	formatTime,
	localDate,
	summarizeEntry,
	today,
	type EntryId,
	type LocalDate,
	type PracticeId,
	type RevisionId,
} from '../../core/index'
import { appStore } from '../../services/app-store'

interface HistoryEntryVM {
	entryId: string
	revisionId: string
	time: string
	practiceName: string
	summary: string
	note: string
}

interface HistoryDayVM {
	day: LocalDate
	label: string
	count: number
	minutesText: string
	entries: HistoryEntryVM[]
}

Page({
	data: {
		entryCountText: '',
		hasEntries: false,
		query: '',
		activeFilter: 'all' as string,
		filterChips: [] as { id: string; label: string }[],
		filterStatusText: '',
		days: [] as HistoryDayVM[],
		swipedId: '' as string,
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	active: false,
	rowTouchStart: null as { id: string; x: number; y: number } | null,

	onLoad() {
		void appStore.init().then(() => {
			if (this.active) this.refresh()
		})
	},

	onShow() {
		this.active = true
		if (!this.unsubscribe) {
			this.unsubscribe = appStore.subscribe(() => {
				if (this.active) this.refresh()
			})
		}
		appStore.syncTabBar()
		this.refresh()
	},

	onHide() {
		this.active = false
		this.unsubscribe?.()
		this.unsubscribe = null
	},

	onUnload() {
		this.active = false
		this.unsubscribe?.()
		this.unsubscribe = null
	},

	refresh() {
		const state = appStore.getState()
		const m = state.messages
		appStore.setNavTitle(m.tabs.history)
		const app = state.controller
		if (!app) return

		const nowDay = today(new Date())
		const allDaysCount = entriesByDay(app.currentEntries).length
		const usedIds = new Set(app.currentEntries.map((e) => e.practiceId))
		const filterChips = app.config.catalog.practices
			.filter((p) => usedIds.has(p.id))
			.map((p) => ({ id: p.id, label: displayPracticeName(p, app.locale) }))

		const activeFilter =
			this.data.activeFilter === 'all' || usedIds.has(this.data.activeFilter as PracticeId) ? this.data.activeFilter : 'all'
		const needle = this.data.query.trim().toLowerCase()
		const filtered = app.currentEntries.filter((e) => {
			if (activeFilter !== 'all' && e.practiceId !== activeFilter) return false
			if (!needle) return true
			const name = displayPracticeNameById(app.config.catalog, e.practiceId, app.locale).toLowerCase()
			const summary = summarizeEntry(app.config.catalog, e.practiceId, e.values, app.locale).toLowerCase()
			const dayStr = formatDay(localDate(e.performedAt), app.locale).toLowerCase()
			return name.includes(needle) || summary.includes(needle) || e.note.toLowerCase().includes(needle) || dayStr.includes(needle)
		})

		const isFiltering = activeFilter !== 'all' || needle !== ''
		const days: HistoryDayVM[] = entriesByDay(filtered).map(({ day, entries }) => {
			const totalMin = dayTotalMinutes(entries, app.config.catalog)
			return {
				day,
				label: dayLabel(day, nowDay, app.locale),
				count: entries.length,
				minutesText: totalMin !== null && totalMin > 0 ? m.format.formatDurationShort(totalMin) : '',
				entries: entries.map((e) => ({
					entryId: e.entryId,
					revisionId: e.revisionId,
					time: formatTime(e.performedAt),
					practiceName: displayPracticeNameById(app.config.catalog, e.practiceId, app.locale),
					summary: summarizeEntry(app.config.catalog, e.practiceId, e.values, app.locale),
					note: e.note,
				})),
			}
		})

		const entryCountText =
			allDaysCount > 0
				? `${m.history.entryCount(app.currentEntries.length)} · ${m.history.daysCount(allDaysCount)}`
				: m.history.entryCount(app.currentEntries.length)

		this.setData({
			entryCountText,
			hasEntries: app.currentEntries.length > 0,
			activeFilter,
			filterChips,
			filterStatusText: isFiltering ? m.history.showingFiltered(filtered.length, app.currentEntries.length) : '',
			days,
			toast: state.toast
				? {
						message: state.toast.message,
						...(state.toast.detail ? { detail: state.toast.detail } : {}),
						...(state.toast.actionLabel ? { actionLabel: state.toast.actionLabel } : {}),
					}
				: null,
			t: {
				title: m.history.title,
				empty: m.history.empty,
				logPastButton: m.history.logPastButton,
				searchPlaceholder: m.history.searchPlaceholder,
				filterAll: m.history.filterAll,
				noFilterMatches: m.history.noFilterMatches,
				clearFilters: m.history.clearFilters,
				delete: m.common.delete,
			},
		})
	},

	onSearchInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ query: e.detail.value })
		this.refresh()
	},

	onClearSearch() {
		this.setData({ query: '' })
		this.refresh()
	},

	onSelectFilter(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { id: string }>) {
		this.setData({ activeFilter: e.currentTarget.dataset.id })
		this.refresh()
	},

	onClearFilters() {
		this.setData({ query: '', activeFilter: 'all' })
		this.refresh()
	},

	onOpenPastLog() {
		const yesterday = addDays(today(new Date()), -1)
		wx.navigateTo({ url: `/pages/entry-form/entry-form?day=${encodeURIComponent(yesterday)}` })
	},

	onAddOnDay(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { day: string }>) {
		const day = e.currentTarget.dataset.day
		if (!day) return
		wx.navigateTo({ url: `/pages/entry-form/entry-form?day=${encodeURIComponent(day)}` })
	},

	onRowTouchStart(e: { touches?: readonly { clientX: number; clientY: number }[]; currentTarget: { dataset: { entryId?: string } } }) {
		const id = e.currentTarget.dataset.entryId
		const t = e.touches?.[0]
		if (!id || e.touches?.length !== 1 || !t) return
		this.rowTouchStart = { id, x: t.clientX, y: t.clientY }
	},

	onRowTouchEnd(e: { changedTouches?: readonly { clientX: number; clientY: number }[] }) {
		const start = this.rowTouchStart
		this.rowTouchStart = null
		const t = e.changedTouches?.[0]
		if (!start || !t) return
		const dx = t.clientX - start.x
		const dy = t.clientY - start.y
		if (Math.abs(dx) < 36 || Math.abs(dx) <= Math.abs(dy) * 1.3) return
		this.setData({ swipedId: dx < 0 ? start.id : '' })
	},

	async onDeleteSwiped(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { entryId: string; revisionId: string; name: string }>) {
		const { entryId, revisionId, name } = e.currentTarget.dataset
		const state = appStore.getState()
		if (!entryId || !revisionId || !state.controller) return
		this.setData({ swipedId: '' })
		try {
			const [deleted] = await state.controller.deleteEntries([entryId as EntryId])
			if (deleted) {
				const restoreId = deleted.parentRevisionId ?? (revisionId as RevisionId)
				appStore.showToast({
					message: state.messages.entryForm.deletedToast(name),
					actionLabel: state.messages.common.undo,
					actionRun: () => appStore.getState().controller?.restoreRevision(entryId as EntryId, restoreId),
				})
			}
		} catch (err) {
			appStore.showToast({
				message: state.messages.common.couldNotAction(state.messages.common.delete),
				detail: err instanceof Error ? err.message : String(err),
			})
		}
	},

	onOpenEntry(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { entryId: string }>) {
		const entryId = e.currentTarget.dataset.entryId
		if (!entryId) return
		if (this.data.swipedId) {
			this.setData({ swipedId: '' })
			return
		}
		wx.navigateTo({ url: `/pages/entry-form/entry-form?entryId=${encodeURIComponent(entryId)}` })
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},
})
