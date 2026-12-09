import { dayLabel, displayPracticeNameById, entriesByDay, formatTime, summarizeEntry, today } from '../../core/index'
import { appStore } from '../../services/app-store'

interface HistoryEntryVM {
	entryId: string
	time: string
	practiceName: string
	summary: string
	note: string
}

interface HistoryDayVM {
	day: string
	label: string
	count: number
	entries: HistoryEntryVM[]
}

Page({
	data: {
		entryCountText: '',
		days: [] as HistoryDayVM[],
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: { title: '历史', empty: '' },
	},

	unsubscribe: null as (() => void) | null,

	onLoad() {
		this.unsubscribe = appStore.subscribe(() => this.refresh())
		void appStore.init().then(() => this.refresh())
	},

	onShow() {
		appStore.syncTabBar()
		this.refresh()
	},

	onUnload() {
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
		const days: HistoryDayVM[] = entriesByDay(app.currentEntries).map(({ day, entries }) => ({
			day,
			label: dayLabel(day, nowDay, app.locale),
			count: entries.length,
			entries: entries.map((e) => ({
				entryId: e.entryId,
				time: formatTime(e.performedAt),
				practiceName: displayPracticeNameById(app.config.catalog, e.practiceId, app.locale),
				summary: summarizeEntry(app.config.catalog, e.practiceId, e.values, app.locale),
				note: e.note,
			})),
		}))

		this.setData({
			entryCountText: m.history.entryCount(app.currentEntries.length),
			days,
			toast: state.toast
				? {
						message: state.toast.message,
						...(state.toast.detail ? { detail: state.toast.detail } : {}),
						...(state.toast.actionLabel ? { actionLabel: state.toast.actionLabel } : {}),
					}
				: null,
			t: { title: m.history.title, empty: m.history.empty },
		})
	},

	onOpenEntry(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { entryId: string }>) {
		const entryId = e.currentTarget.dataset.entryId
		if (!entryId) return
		wx.navigateTo({ url: `/pages/entry-form/entry-form?entryId=${encodeURIComponent(entryId)}` })
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},
})
