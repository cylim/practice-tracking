import {
	addDays,
	dayTotalMinutes,
	defaultValues,
	displayGroupName,
	displayPracticeName,
	displayPracticeNameById,
	exportStatus,
	findPractice,
	formatDay,
	formatLongDay,
	formatTime,
	instant,
	isValidLocalDate,
	localDate,
	relativeDayLabel,
	routinesOnDay,
	suggestedTimeForDay,
	summarizeEntry,
	today,
	toLocalDateTime,
	warmupWarning,
	type EntryDraft,
	type LocalDate,
	type Locale,
	type PracticeId,
} from '../../core/index'
import { appStore } from '../../services/app-store'

interface RoutineVM {
	id: string
	practiceId: string
	name: string
	progressText: string
	met: boolean
	flames: boolean[]
}

interface DayEntryVM {
	entryId: string
	time: string
	practiceName: string
	summary: string
	note: string
}

interface GroupVM {
	id: string
	name: string
	practices: { id: string; name: string; logged: boolean }[]
}

Page({
	data: {
		ready: false,
		loadingText: '正在打开日志',
		needsDevice: false,
		locale: 'zh-CN' as Locale,
		deviceDraft: '',
		suggestions: [] as readonly string[],
		canSaveDevice: false,
		savingDevice: false,
		todayDay: '' as LocalDate,
		selectedDay: '' as LocalDate,
		isPast: false,
		weekday: '',
		relLabel: '',
		dateTitle: '',
		pastBannerText: '',
		summaryEntriesText: '',
		summaryDurationText: '',
		summaryRoutinesText: '',
		summaryRoutinesMet: false,
		conflictBadge: '',
		duplicateBadge: '',
		exportDue: false,
		exportStatusText: '',
		routines: [] as RoutineVM[],
		dayEntries: [] as DayEntryVM[],
		dayEntriesMoreLabel: '',
		dayEntriesSectionTitle: '',
		groups: [] as GroupVM[],
		busyPracticeId: '' as string,
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	active: false,
	pickedDay: '' as LocalDate | '',
	showAllDayEntries: false,
	swipeStart: null as { x: number; y: number } | null,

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
		appStore.setNavTitle(m.tabs.today)

		if (!state.ready || !state.controller) {
			this.setData({ ready: false, loadingText: state.error ?? m.boot.openingLog })
			return
		}

		const app = state.controller
		const now = new Date()
		const todayDay = today(now)
		const selectedDay = this.pickedDay && this.pickedDay <= todayDay ? this.pickedDay : todayDay
		const isPast = selectedDay < todayDay
		const heading = formatLongDay(selectedDay, app.locale)
		const relLabel = relativeDayLabel(selectedDay, todayDay, app.locale) ?? ''
		const status = exportStatus(app.device?.lastExportedAt ?? null, app.currentEntries.length, now, app.locale)
		const routineDays = routinesOnDay(app.currentEntries, app.config.routines, selectedDay)
		const routines: RoutineVM[] = []
		let metRoutines = 0
		for (const item of routineDays) {
			const p = findPractice(app.config.catalog, item.routine.practiceId)
			if (!p) continue
			const met = item.done >= item.target
			if (met) metRoutines++
			const flames: boolean[] = []
			if (item.target <= 8) {
				for (let i = 0; i < item.target; i++) flames.push(i < item.done)
			}
			routines.push({
				id: item.routine.id,
				practiceId: p.id,
				name: displayPracticeName(p, app.locale),
				progressText: m.today.routineProgress(item.done, item.target),
				met,
				flames,
			})
		}

		const rawDayEntries = app.currentEntries
			.filter((e) => localDate(e.performedAt) === selectedDay)
			.sort((a, b) => instant(b.performedAt) - instant(a.performedAt))
		const dayMinutes = dayTotalMinutes(rawDayEntries, app.config.catalog)
		const loggedSet = new Set(rawDayEntries.map((e) => e.practiceId))
		const shownEntries = this.showAllDayEntries ? rawDayEntries : rawDayEntries.slice(0, 4)
		const dayEntries: DayEntryVM[] = shownEntries.map((e) => ({
			entryId: e.entryId,
			time: formatTime(e.performedAt),
			practiceName: displayPracticeNameById(app.config.catalog, e.practiceId, app.locale),
			summary: summarizeEntry(app.config.catalog, e.practiceId, e.values, app.locale),
			note: e.note,
		}))

		const groups: GroupVM[] = []
		for (const g of app.config.catalog.groups) {
			if (g.hidden) continue
			const practices = app.config.catalog.practices
				.filter((p) => p.groupId === g.id && !p.hidden)
				.map((p) => ({ id: p.id, name: displayPracticeName(p, app.locale), logged: loggedSet.has(p.id) }))
			if (practices.length > 0) groups.push({ id: g.id, name: displayGroupName(g, app.locale), practices })
		}

		const hasAnyRoutines = app.config.routines.length > 0
		this.setData({
			ready: true,
			needsDevice: app.device === null,
			locale: app.locale,
			suggestions: m.nameDevice.suggestions,
			canSaveDevice: this.data.deviceDraft.trim().length > 0 && !this.data.savingDevice,
			todayDay,
			selectedDay,
			isPast,
			weekday: heading.weekday,
			relLabel,
			dateTitle: heading.date,
			pastBannerText: isPast ? m.today.viewingPastBanner(formatDay(selectedDay, app.locale)) : '',
			summaryEntriesText: rawDayEntries.length > 0 || routineDays.length > 0 ? m.today.summaryEntries(rawDayEntries.length) : '',
			summaryDurationText: dayMinutes !== null && dayMinutes > 0 ? m.format.formatDurationShort(dayMinutes) : '',
			summaryRoutinesText: routineDays.length > 0 ? m.today.summaryRoutines(metRoutines, routineDays.length) : '',
			summaryRoutinesMet: routineDays.length > 0 && metRoutines === routineDays.length,
			conflictBadge: app.openConflicts.length > 0 ? m.today.conflictBadge(app.openConflicts.length) : '',
			duplicateBadge: app.duplicates.length > 0 ? m.today.duplicateBadge(app.duplicates.length) : '',
			exportDue: status.due,
			exportStatusText: status.text,
			routines,
			dayEntries,
			dayEntriesMoreLabel:
				rawDayEntries.length > 4 ? (this.showAllDayEntries ? m.common.showLess : m.common.showAllCount(rawDayEntries.length)) : '',
			dayEntriesSectionTitle: isPast ? m.today.loggedOnDaySection(formatDay(selectedDay, app.locale)) : m.today.loggedTodaySection,
			groups,
			toast: state.toast
				? {
						message: state.toast.message,
						...(state.toast.detail ? { detail: state.toast.detail } : {}),
						...(state.toast.actionLabel ? { actionLabel: state.toast.actionLabel } : {}),
					}
				: null,
			t: {
				chinese: m.common.chinese,
				english: m.common.english,
				nameTitle: m.nameDevice.title,
				nameLede: m.nameDevice.lede,
				deviceNameLabel: m.nameDevice.deviceNameLabel,
				devicePlaceholder: m.nameDevice.placeholder,
				startLogging: m.nameDevice.startLogging,
				footerMini: m.nameDevice.footerMini,
				exportPromptBody: m.today.exportPromptBodyMini,
				exportLogCsv: m.today.exportLogCsv,
				routinesSection: m.today.routinesSection,
				emptyRoutinesBefore: hasAnyRoutines ? m.today.noRoutineTodayBefore : m.today.noRoutinesBefore,
				emptyRoutinesLink: hasAnyRoutines ? m.today.turnBackOnOrAddLink : m.today.addRoutineLink,
				emptyRoutinesAfter: hasAnyRoutines ? m.today.noRoutineTodayAfter : m.today.noRoutinesAfter,
				logAction: m.today.logAction,
				logAPracticeSection: m.today.logAPracticeSection,
				logPastEntriesLink: m.today.logPastEntriesLink,
				backToToday: m.today.backToToday,
				viewHistoryLink: m.today.viewHistoryLink,
				syncLink: m.today.syncLink,
			},
		})
	},

	onSetLocale(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { locale: Locale }>) {
		const next = e.currentTarget.dataset.locale
		const app = appStore.getState().controller
		if (app && (next === 'en' || next === 'zh-CN')) {
			void app.setLocale(next)
		}
	},

	onDeviceInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const deviceDraft = e.detail.value
		this.setData({ deviceDraft, canSaveDevice: deviceDraft.trim().length > 0 && !this.data.savingDevice })
	},

	onPickSuggestion(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { name: string }>) {
		const name = e.currentTarget.dataset.name
		if (!name) return
		this.setData({ deviceDraft: name, canSaveDevice: !this.data.savingDevice })
	},

	async onSaveDevice() {
		const trimmed = this.data.deviceDraft.trim()
		const state = appStore.getState()
		if (!trimmed || !state.controller || this.data.savingDevice) return
		this.setData({ savingDevice: true, canSaveDevice: false })
		try {
			await state.controller.setDeviceName(trimmed)
			this.setData({ deviceDraft: '', savingDevice: false })
		} catch (err) {
			appStore.showToast({
				message: state.messages.nameDevice.saveFailedToast,
				detail: err instanceof Error ? err.message : String(err),
			})
			this.setData({ savingDevice: false, canSaveDevice: true })
		}
	},

	selectDay(day: LocalDate) {
		const nowDay = today(new Date())
		this.showAllDayEntries = false
		this.pickedDay = day >= nowDay ? '' : day
		this.refresh()
	},

	onPrevDay() {
		const cur = this.data.selectedDay || today(new Date())
		this.selectDay(addDays(cur, -1))
	},

	onNextDay() {
		if (!this.data.isPast) return
		const cur = this.data.selectedDay || today(new Date())
		this.selectDay(addDays(cur, 1))
	},

	onPickDay(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const val = e.detail.value
		const nowDay = today(new Date())
		if (isValidLocalDate(val) && val <= nowDay) this.selectDay(val)
	},

	onBackToToday() {
		this.selectDay(today(new Date()))
	},

	onSwipeStart(e: { touches?: readonly { clientX: number; clientY: number }[] }) {
		const t = e.touches?.[0]
		this.swipeStart = e.touches?.length === 1 && t ? { x: t.clientX, y: t.clientY } : null
	},

	onSwipeEnd(e: { changedTouches?: readonly { clientX: number; clientY: number }[] }) {
		const start = this.swipeStart
		this.swipeStart = null
		const t = e.changedTouches?.[0]
		if (!start || !t) return
		const dx = t.clientX - start.x
		const dy = t.clientY - start.y
		if (Math.abs(dx) < 56 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
		if (dx > 0) this.onPrevDay()
		else if (this.data.isPast) this.onNextDay()
	},

	onToggleAllDayEntries() {
		this.showAllDayEntries = !this.showAllDayEntries
		this.refresh()
	},

	onOpenPractice(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: string }>) {
		const practiceId = e.currentTarget.dataset.practiceId
		if (!practiceId) return
		const dayParam = this.data.isPast ? `&day=${encodeURIComponent(this.data.selectedDay)}` : ''
		wx.navigateTo({ url: `/pages/entry-form/entry-form?practiceId=${encodeURIComponent(practiceId)}${dayParam}` })
	},

	onOpenBatchLog() {
		const dayParam = this.data.isPast ? `&day=${encodeURIComponent(this.data.selectedDay)}` : ''
		wx.navigateTo({ url: `/pages/entry-form/entry-form?mode=batch${dayParam}` })
	},

	onOpenEntry(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { entryId: string }>) {
		const entryId = e.currentTarget.dataset.entryId
		if (!entryId) return
		wx.navigateTo({ url: `/pages/entry-form/entry-form?entryId=${encodeURIComponent(entryId)}` })
	},

	async onQuickLog(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: string }>) {
		const practiceId = e.currentTarget.dataset.practiceId as PracticeId
		const state = appStore.getState()
		const app = state.controller
		if (!app) return
		const practice = findPractice(app.config.catalog, practiceId)
		if (!practice) return
		const name = displayPracticeName(practice, app.locale)
		const now = new Date()
		const performedAt = this.data.isPast
			? suggestedTimeForDay(this.data.selectedDay, app.currentEntries, now)
			: toLocalDateTime(now)
		if (this.data.isPast && localDate(performedAt) !== this.data.selectedDay) {
			appStore.showToast({
				message: state.messages.today.couldNotLogToast(name),
				detail: state.messages.entryForm.invalidDateError,
			})
			return
		}
		const draft: EntryDraft = {
			practiceId: practice.id,
			performedAt,
			values: defaultValues(practice),
			note: '',
		}
		const warning = warmupWarning(draft, app.currentEntries, app.locale)
		this.setData({ busyPracticeId: practice.id })
		try {
			const rev = await app.logEntry(draft)
			appStore.showToast({
				message: this.data.isPast
					? state.messages.today.loggedOnDayToast(name, formatDay(this.data.selectedDay, app.locale))
					: state.messages.today.loggedToast(name),
				...(warning ? { detail: warning } : {}),
				actionLabel: state.messages.common.undo,
				actionRun: () => appStore.getState().controller?.deleteEntry(rev.entryId),
			})
		} catch (err) {
			appStore.showToast({
				message: state.messages.today.couldNotLogToast(name),
				detail: err instanceof Error ? err.message : String(err),
			})
		} finally {
			this.setData({ busyPracticeId: '' })
		}
	},

	async onExportLog() {
		const state = appStore.getState()
		const app = state.controller
		if (!app) return
		try {
			await app.exportLog()
			appStore.showToast({
				message: appStore.getLastExportOutcome() === 'copied' ? state.messages.sync.copiedToClipboardToast : state.messages.sync.exportedLogToast,
			})
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			if (!/cancel/i.test(msg)) {
				appStore.showToast({ message: state.messages.common.exportFailed, detail: msg })
			}
		}
	},

	onGoHistory() {
		wx.switchTab({ url: '/pages/history/history' })
	},

	onGoSync() {
		wx.switchTab({ url: '/pages/sync/sync' })
	},

	onGoSettings() {
		wx.switchTab({ url: '/pages/settings/settings' })
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},
})
