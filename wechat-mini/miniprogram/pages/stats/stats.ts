import {
	addDays,
	buildHeatmapMonthLabels,
	dayTotalMinutes,
	describeHeatmapCell,
	displayPracticeName,
	displayPracticeNameById,
	findPractice,
	formatDate,
	formatDay,
	formatPeriod,
	heatmap,
	HEATMAP_WEEKS,
	heatmapLevel,
	isCurrentOn,
	isoWeek,
	localDate,
	mandalaProgress,
	mandalaText,
	measureTotalAmount,
	measureTotalName,
	practiceMeasureKeys,
	streak,
	today,
	totals,
	weekStart,
	type HeatmapCell,
	type LocalDate,
	type MeasureKey,
} from '../../core/index'
import { appStore } from '../../services/app-store'

interface MandalaVM {
	id: string
	name: string
	text: string
	elapsedPct: number
	metPct: number
	sub: string
}

interface StreakVM {
	id: string
	days: number
	unit: string
	name: string
}

interface CellVM {
	day: LocalDate
	level: number
	isToday: boolean
}

interface TotalRowVM {
	practiceId: string
	name: string
	figure: string
	barPct: number
	sums: { label: string; amount: string }[]
}

Page({
	data: {
		kpis: [] as { value: string; label: string }[],
		mandalas: [] as MandalaVM[],
		streaks: [] as StreakVM[],
		weekdays: [] as readonly string[],
		monthCols: [] as string[],
		heatmapCols: [] as CellVM[][],
		heatmapScrollLeft: 9999,
		selectedDay: '' as LocalDate,
		selectedReadout: '',
		heatmapLogLabel: '',
		heatmapFootnote: '',
		totalsBy: 'week' as 'week' | 'month',
		periodLabel: '',
		canPrevPeriod: false,
		canNextPeriod: false,
		totalRows: [] as TotalRowVM[],
		totalsEmptyText: '',
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	active: false,
	heatmapCells: [] as HeatmapCell[],
	pickedPeriod: { week: '', month: '' },
	periods: [] as string[],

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
		appStore.setNavTitle(m.tabs.stats)
		const app = state.controller
		if (!app) return

		const day = today(new Date())
		const locale = app.locale

		const practicesWithEntries = app.config.catalog.practices.filter((p) => app.currentEntries.some((e) => e.practiceId === p.id))
		const activeDayCount = new Set(app.currentEntries.map((e) => localDate(e.performedAt))).size
		const totalMinutesAll = dayTotalMinutes(app.currentEntries, app.config.catalog)
		const kpis: { value: string; label: string }[] =
			app.currentEntries.length > 0
				? [
						{ value: String(app.currentEntries.length), label: m.stats.overviewEntries },
						{ value: String(activeDayCount), label: m.stats.overviewActiveDays },
						totalMinutesAll !== null && totalMinutesAll > 0
							? { value: m.format.formatDurationShort(totalMinutesAll), label: m.stats.overviewTime }
							: { value: String(practicesWithEntries.length), label: m.stats.overviewPractices },
					]
				: []

		const mandalas: MandalaVM[] = []
		for (const routine of app.config.routines) {
			if (!isCurrentOn(routine, day) || !routine.mandala) continue
			const progress = mandalaProgress(app.currentEntries, routine, day)
			if (!progress) continue
			mandalas.push({
				id: routine.id,
				name: displayPracticeNameById(app.config.catalog, routine.practiceId, locale),
				text: mandalaText(progress, locale),
				elapsedPct: Math.min(100, Math.round((progress.day / progress.days) * 100)),
				metPct: Math.min(100, Math.round((progress.met / progress.days) * 100)),
				sub: m.stats.mandalaSub(progress.met, formatDate(progress.attemptStart, locale), routine.timesPerDay),
			})
		}

		const streaks: StreakVM[] = app.config.catalog.practices
			.filter((p) => app.currentEntries.some((e) => e.practiceId === p.id))
			.map((p) => {
				const days = streak(app.currentEntries, p.id, day)
				return { id: p.id, days, unit: m.stats.streakDayUnit(days), name: displayPracticeName(p, locale) }
			})
			.sort((a, b) => b.days - a.days)

		const cells = heatmap(app.currentEntries, app.config.routines, addDays(weekStart(day), -7 * (HEATMAP_WEEKS - 1)), day)
		this.heatmapCells = cells
		const maxEntries = Math.max(1, ...cells.map((c) => c.entryCount))
		const columns = Math.ceil(cells.length / 7)
		const heatmapCols: CellVM[][] = []
		for (let col = 0; col < columns; col++) {
			const slice: CellVM[] = []
			for (let row = 0; row < 7; row++) {
				const cell = cells[col * 7 + row]
				if (cell) {
					slice.push({ day: cell.day, level: heatmapLevel(cell, maxEntries), isToday: cell.day === day })
				}
			}
			heatmapCols.push(slice)
		}

		const monthCols: string[] = Array.from({ length: columns }, () => '')
		const firstCell = cells[0]
		if (firstCell) {
			for (const lbl of buildHeatmapMonthLabels(firstCell.day, columns, locale)) {
				monthCols[lbl.col] = lbl.text
			}
		}

		const selectedDay = cells.some((c) => c.day === this.data.selectedDay) ? this.data.selectedDay : day
		const selectedCell = cells.find((c) => c.day === selectedDay) ?? cells[cells.length - 1]
		const hasRoutines = cells.some((c) => c.routineShare !== null)

		const by = this.data.totalsBy
		const currentPeriod = by === 'week' ? isoWeek(day) : day.slice(0, 7)
		const rows = totals(app.currentEntries, app.config.catalog, by)
		const periods = [...new Set([...rows.map((r) => r.period), currentPeriod])].sort()
		this.periods = periods
		if (!this.pickedPeriod.week) this.pickedPeriod.week = isoWeek(day)
		if (!this.pickedPeriod.month) this.pickedPeriod.month = day.slice(0, 7)
		const period = periods.includes(this.pickedPeriod[by]) ? this.pickedPeriod[by] : currentPeriod
		const periodIdx = periods.indexOf(period)

		const inPeriod = rows
			.filter((r) => r.period === period)
			.sort((a, b) => app.config.catalog.practices.findIndex((p) => p.id === a.practiceId) - app.config.catalog.practices.findIndex((p) => p.id === b.practiceId))
		const maxPeriodEntries = Math.max(1, ...inPeriod.map((r) => r.entries))

		const totalRows: TotalRowVM[] = inPeriod.map((row) => {
			const p = findPractice(app.config.catalog, row.practiceId)
			const order = p ? practiceMeasureKeys(p) : []
			const keys = [...order.filter((k) => k in row.sums), ...Object.keys(row.sums).filter((k) => !order.includes(k as MeasureKey))] as MeasureKey[]
			const figure =
				row.minutes !== null
					? `${m.stats.totalEntries(row.entries)} · ${m.stats.totalMinutesShort(row.minutes)}`
					: m.stats.totalEntries(row.entries)
			return {
				practiceId: row.practiceId,
				name: displayPracticeNameById(app.config.catalog, row.practiceId, locale),
				figure,
				barPct: Math.round((row.entries / maxPeriodEntries) * 100),
				sums: keys.map((k) => ({
					label: measureTotalName(app.config.catalog, k, locale),
					amount: measureTotalAmount(app.config.catalog, k, row.sums[k] ?? 0, locale),
				})),
			}
		})

		this.setData({
			kpis,
			mandalas,
			streaks,
			weekdays: m.stats.heatmapWeekdays,
			monthCols,
			heatmapCols,
			selectedDay,
			selectedReadout: selectedCell ? describeHeatmapCell(selectedCell, locale) : '',
			heatmapLogLabel: selectedCell ? m.stats.heatmapLogForDay(formatDay(selectedCell.day, locale)) : '',
			heatmapFootnote: hasRoutines ? m.stats.heatmapFootnoteWithRoutines : m.stats.heatmapFootnoteWithoutRoutines,
			periodLabel: formatPeriod(period, locale),
			canPrevPeriod: periodIdx > 0,
			canNextPeriod: periodIdx < periods.length - 1,
			totalRows,
			totalsEmptyText: app.currentEntries.length > 0 ? m.stats.totalsEmptyPeriod(formatPeriod(period, locale)) : m.stats.totalsEmptyAll,
			toast: state.toast
				? {
						message: state.toast.message,
						...(state.toast.detail ? { detail: state.toast.detail } : {}),
						...(state.toast.actionLabel ? { actionLabel: state.toast.actionLabel } : {}),
					}
				: null,
			t: {
				title: m.stats.title,
				mandalasSection: m.stats.mandalasSection,
				streaksSection: m.stats.streaksSection,
				streaksEmpty: m.stats.streaksEmpty,
				lastWeeksSection: m.stats.lastWeeksSection(HEATMAP_WEEKS),
				heatmapLess: m.stats.heatmapLess,
				heatmapMore: m.stats.heatmapMore,
				totalsSection: m.stats.totalsSection,
				week: m.stats.week,
				month: m.stats.month,
			},
		})
	},

	onSelectDay(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { day: LocalDate }>) {
		const picked = e.currentTarget.dataset.day
		const state = appStore.getState()
		const locale = state.locale
		const cell = this.heatmapCells.find((c) => c.day === picked)
		if (!cell) return
		this.setData({
			selectedDay: picked,
			selectedReadout: describeHeatmapCell(cell, locale),
			heatmapLogLabel: state.messages.stats.heatmapLogForDay(formatDay(cell.day, locale)),
		})
	},

	onLogSelectedDay() {
		const day = this.data.selectedDay || today(new Date())
		wx.navigateTo({ url: `/pages/entry-form/entry-form?day=${encodeURIComponent(day)}` })
	},

	onTotalsBy(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { by: 'week' | 'month' }>) {
		const by = e.currentTarget.dataset.by
		if (by !== 'week' && by !== 'month') return
		this.setData({ totalsBy: by })
		this.refresh()
	},

	onStepPeriod(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { delta: string }>) {
		const delta = Number(e.currentTarget.dataset.delta)
		const by = this.data.totalsBy
		const found = this.periods.indexOf(this.pickedPeriod[by])
		const idx = found >= 0 ? found : this.periods.length - 1
		const next = this.periods[idx + delta]
		if (!next) return
		this.pickedPeriod[by] = next
		this.refresh()
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},
})
