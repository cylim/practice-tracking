import {
	addDays,
	dayLabel,
	dayTotalMinutes,
	displayPracticeName,
	displayPracticeNameById,
	formatTime,
	summarizeEntry,
	today,
	type EntryId,
	type LocalDate,
	type PracticeId,
	type RevisionId,
} from '../../core/index'
import { appStore } from '../../services/app-store'

const PAGE_SIZE = 50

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
		activeFilter: '' as string,
		filterChips: [] as { id: string; label: string }[],
		filterStatusText: '',
		days: [] as HistoryDayVM[],
		loadMoreLabel: '',
		swipedId: '' as string,
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	active: false,
	pageLimit: PAGE_SIZE,
	rowTouchStart: null as { id: string; x: number; y: number } | null,

	onLoad() {
		this.pageLimit = PAGE_SIZE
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
		const allDaysCount = app.index.dayCount
		const usedIds = app.index.usedPracticeIds()
		const filterChips = app.config.catalog.practices
			.filter((p) => usedIds.has(p.id))
			.map((p) => ({ id: p.id, label: displayPracticeName(p, app.locale) }))

		const activeFilter =
			this.data.activeFilter === '' || usedIds.has(this.data.activeFilter as PracticeId) ? this.data.activeFilter : ''
		const needle = this.data.query.trim()
		const isFiltering = activeFilter !== '' || needle !== ''
		const page = app.index.historyPage({
			...(activeFilter !== '' ? { practiceId: activeFilter as PracticeId } : {}),
			query: needle,
			limit: this.pageLimit,
			locale: app.locale,
		})

		const days: HistoryDayVM[] = page.days.map(({ day, entries }) => {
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
				? `${m.history.entryCount(app.index.liveCount)} · ${m.history.daysCount(allDaysCount)}`
				: m.history.entryCount(app.index.liveCount)

		this.setData({
			entryCountText,
			hasEntries: app.index.liveCount > 0,
			activeFilter,
			filterChips,
			filterStatusText: isFiltering ? m.history.showingFiltered(page.totalMatches, app.index.liveCount) : '',
			days,
			loadMoreLabel: page.hasMore ? m.history.loadMore(page.totalMatches - page.shownCount) : '',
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
		this.pageLimit = PAGE_SIZE
		this.setData({ query: e.detail.value })
		this.refresh()
	},

	onClearSearch() {
		this.pageLimit = PAGE_SIZE
		this.setData({ query: '' })
		this.refresh()
	},

	onSelectFilter(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { id: string }>) {
		this.pageLimit = PAGE_SIZE
		this.setData({ activeFilter: e.currentTarget.dataset.id })
		this.refresh()
	},

	onClearFilters() {
		this.pageLimit = PAGE_SIZE
		this.setData({ query: '', activeFilter: '' })
		this.refresh()
	},

	onLoadMore() {
		this.pageLimit += PAGE_SIZE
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
