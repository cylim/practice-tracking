import {
	defaultValues,
	displayGroupName,
	displayPracticeName,
	exportStatus,
	findPractice,
	formatLongDay,
	routinesOnDay,
	today,
	toLocalDateTime,
	warmupWarning,
	type EntryDraft,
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

interface GroupVM {
	id: string
	name: string
	practices: { id: string; name: string }[]
}

Page({
	data: {
		ready: false,
		loadingText: '正在打开日志',
		needsDevice: false,
		locale: 'zh-CN' as Locale,
		deviceDraft: '',
		canSaveDevice: false,
		savingDevice: false,
		weekday: '',
		dateTitle: '',
		conflictBadge: '',
		duplicateBadge: '',
		exportDue: false,
		exportStatusText: '',
		routines: [] as RoutineVM[],
		groups: [] as GroupVM[],
		busyPracticeId: '' as string,
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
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
		appStore.setNavTitle(m.tabs.today)

		if (!state.ready || !state.controller) {
			this.setData({ ready: false, loadingText: state.error ?? m.boot.openingLog })
			return
		}

		const app = state.controller
		const now = new Date()
		const day = today(now)
		const heading = formatLongDay(day, app.locale)
		const status = exportStatus(app.device?.lastExportedAt ?? null, app.currentEntries.length, now, app.locale)
		const routineDays = routinesOnDay(app.currentEntries, app.config.routines, day)
		const routines: RoutineVM[] = []
		for (const item of routineDays) {
			const p = findPractice(app.config.catalog, item.routine.practiceId)
			if (!p) continue
			const flames: boolean[] = []
			if (item.target <= 8) {
				for (let i = 0; i < item.target; i++) flames.push(i < item.done)
			}
			routines.push({
				id: item.routine.id,
				practiceId: p.id,
				name: displayPracticeName(p, app.locale),
				progressText: m.today.routineProgress(item.done, item.target),
				met: item.done >= item.target,
				flames,
			})
		}

		const groups: GroupVM[] = []
		for (const g of app.config.catalog.groups) {
			if (g.hidden) continue
			const practices = app.config.catalog.practices
				.filter((p) => p.groupId === g.id && !p.hidden)
				.map((p) => ({ id: p.id, name: displayPracticeName(p, app.locale) }))
			if (practices.length > 0) groups.push({ id: g.id, name: displayGroupName(g, app.locale), practices })
		}

		const hasAnyRoutines = app.config.routines.length > 0
		this.setData({
			ready: true,
			needsDevice: app.device === null,
			locale: app.locale,
			canSaveDevice: this.data.deviceDraft.trim().length > 0 && !this.data.savingDevice,
			weekday: heading.weekday,
			dateTitle: heading.date,
			conflictBadge: app.openConflicts.length > 0 ? m.today.conflictBadge(app.openConflicts.length) : '',
			duplicateBadge: app.duplicates.length > 0 ? m.today.duplicateBadge(app.duplicates.length) : '',
			exportDue: status.due,
			exportStatusText: status.text,
			routines,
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

	onOpenPractice(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: string }>) {
		const practiceId = e.currentTarget.dataset.practiceId
		if (!practiceId) return
		wx.navigateTo({ url: `/pages/entry-form/entry-form?practiceId=${encodeURIComponent(practiceId)}` })
	},

	async onQuickLog(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: string }>) {
		const practiceId = e.currentTarget.dataset.practiceId as PracticeId
		const state = appStore.getState()
		const app = state.controller
		if (!app) return
		const practice = findPractice(app.config.catalog, practiceId)
		if (!practice) return
		const name = displayPracticeName(practice, app.locale)
		const draft: EntryDraft = {
			practiceId: practice.id,
			performedAt: toLocalDateTime(new Date()),
			values: defaultValues(practice),
			note: '',
		}
		const warning = warmupWarning(draft, app.currentEntries, app.locale)
		this.setData({ busyPracticeId: practice.id })
		try {
			const rev = await app.logEntry(draft)
			appStore.showToast({
				message: state.messages.today.loggedToast(name),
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
			appStore.showToast({ message: state.messages.sync.exportedLogToast })
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			if (!/cancel/i.test(msg)) {
				appStore.showToast({ message: state.messages.common.exportFailed, detail: msg })
			}
		}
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
