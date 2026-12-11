import {
	addDays,
	buildMonthCalendar,
	bumpInputTime,
	daysBetween,
	daysInRange,
	defaultValues,
	displayGroupName,
	displayPracticeName,
	displayStepHint,
	displayStepName,
	entryMinutes,
	findPractice,
	firstWarmupWarning,
	formatDate,
	formatDateTime,
	formatMinutes,
	formatMonthYear,
	formatRecordedAt,
	fromDateAndTime,
	isCurrentOn,
	isValidLocalDate,
	localDate,
	measureKey,
	measureLabel,
	missedDaysInRange,
	monthShift,
	pickablePractices,
	planBackfillDrafts,
	relativeDayLabel,
	stepBy,
	suggestedTimeForDay,
	summarizeEntry,
	today,
	toDateAndTime,
	toLocalDateTime,
	unitLabel,
	warmupWarning,
	type BackfillPlan,
	type Catalog,
	type Entry,
	type EntryDraft,
	type EntryId,
	type LocalDate,
	type LocalDateTime,
	type Locale,
	type MeasureDef,
	type MeasureKey,
	type Messages,
	type PracticeDef,
	type PracticeId,
	type StepId,
} from '../../core/index'
import { appStore } from '../../services/app-store'

interface ControlVM {
	key: MeasureKey
	kind: 'done' | 'choice' | 'stepper'
	label: string
	checked?: boolean
	value?: number
	valueText?: string
	disableMinus?: boolean
	options?: readonly number[]
	outsideHint?: string
}

interface StepVM {
	id: string
	index: number
	name: string
	hint: string
	compactDone: boolean
	compactKey: MeasureKey | ''
	compactChecked: boolean
	controls: ControlVM[]
}

interface CalDayVM {
	day: LocalDate
	dayOfMonth: number
	inMonth: boolean
	isToday: boolean
	isFuture: boolean
	selected: boolean
	hasExisting: boolean
}

Page({
	data: {
		isEdit: false,
		mode: 'single' as 'single' | 'batch',
		missingMessage: '',
		unknownEntry: false,
		unknownNotice: '',
		unknownTime: '',
		unknownValues: '',
		unknownNote: '',
		practiceOptions: [] as { id: PracticeId; label: string }[],
		practiceIndex: 0,
		selectedPracticeLabel: '',
		dateStr: '',
		timeStr: '',
		todayDay: '' as LocalDate,
		quickDays: [] as { offset: number; day: LocalDate; label: string; active: boolean }[],
		quickTimes: [] as { time: string; label: string; active: boolean }[],
		pastBadgeText: '',
		isFutureSingle: false,
		calMonthLabel: '',
		calCanNext: false,
		weekdaysNarrow: [] as readonly string[],
		calDays: [] as CalDayVM[],
		selectedCount: 0,
		rangeFrom: '' as LocalDate,
		rangeTo: '' as LocalDate,
		canApplyRange: false,
		sessionsPerDay: 1 as 1 | 2,
		batchTime1: '06:30',
		batchTime2: '18:00',
		batchCount: 0,
		batchSummaryText: '',
		batchOverlapText: '',
		batchInvalidText: '',
		batchSubmitLabel: '',
		practiceControls: [] as ControlVM[],
		steps: [] as StepVM[],
		totalTimeText: '',
		warning: '',
		note: '',
		loggedMetaText: '',
		saving: false,
		error: '',
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	lastRevisionCount: -1,
	entryId: null as EntryId | null,
	entryRef: null as Entry | null,
	originalTime: '' as LocalDateTime,
	practiceId: '' as PracticeId,
	values: {} as Record<MeasureKey, number>,
	numberDrafts: new Map<MeasureKey, string>(),
	calYear: 2026,
	calMonth0: 0,
	selectedDays: new Set<LocalDate>(),

	onLoad(query: Record<string, string | undefined>) {
		this.numberDrafts = new Map()
		this.unsubscribe = appStore.subscribe(() => {
			this.syncToast()
			const revCount = appStore.getState().controller?.revisions.length ?? -1
			if (this.practiceId && revCount !== this.lastRevisionCount) {
				this.lastRevisionCount = revCount
				this.rebuildView()
			}
		})
		this.syncToast()
		void appStore.init().then(() => {
			const state = appStore.getState()
			const app = state.controller
			const m = state.messages
			if (!app) return
			this.lastRevisionCount = app.revisions.length

			const entryIdParam = query.entryId ? (decodeURIComponent(query.entryId) as EntryId) : null
			const practiceIdParam = query.practiceId ? (decodeURIComponent(query.practiceId) as PracticeId) : null
			const dayParam = query.day ? decodeURIComponent(query.day) : null
			const modeParam: 'single' | 'batch' = query.mode === 'batch' ? 'batch' : 'single'

			if (entryIdParam) {
				const entry = app.currentEntries.find((e) => e.entryId === entryIdParam)
				if (!entry) {
					appStore.setNavTitle(m.entryForm.entryTitle)
					this.setData({ missingMessage: m.entryForm.missingEntry })
					return
				}
				this.entryId = entry.entryId
				this.entryRef = entry
				const practice = findPractice(app.config.catalog, entry.practiceId)
				if (!practice) {
					appStore.setNavTitle(m.entryForm.entryTitle)
					this.setData({
						unknownEntry: true,
						unknownNotice: m.entryForm.unknownPracticeNotice(entry.practiceId),
						unknownTime: formatDateTime(entry.performedAt, app.locale),
						unknownValues: summarizeEntry(app.config.catalog, entry.practiceId, entry.values, app.locale),
						unknownNote: entry.note,
						t: { delete: m.common.delete },
					})
					return
				}
				this.originalTime = entry.performedAt
				this.practiceId = practice.id
				this.values = { ...entry.values }
				const { date, time } = toDateAndTime(entry.performedAt)
				this.setData({
					isEdit: true,
					mode: 'single',
					dateStr: date,
					timeStr: time,
					note: entry.note,
					loggedMetaText: m.entryForm.loggedMeta(entry.device, formatRecordedAt(entry.recordedAt, app.locale)),
				})
				appStore.setNavTitle(m.entryForm.editEntryTitle)
				this.rebuildView()
				return
			}

			const now = new Date()
			const todayDay = today(now)
			const pickable = pickablePractices(app.config.catalog)
			const routineDefaultId = app.config.routines.find(
				(r) => isCurrentOn(r, todayDay) && pickable.some((p) => p.id === r.practiceId),
			)?.practiceId
			const practice =
				(practiceIdParam ? findPractice(app.config.catalog, practiceIdParam) : undefined) ??
				(routineDefaultId ? findPractice(app.config.catalog, routineDefaultId) : undefined) ??
				pickable[0]
			if (!practice) {
				appStore.setNavTitle(m.entryForm.entryTitle)
				this.setData({ missingMessage: m.entryForm.missingPractice })
				return
			}
			const validDay = dayParam && isValidLocalDate(dayParam) && dayParam <= todayDay ? dayParam : undefined
			this.originalTime = validDay ? suggestedTimeForDay(validDay, app.currentEntries, now) : toLocalDateTime(now)
			this.practiceId = practice.id
			this.values = defaultValues(practice)
			const refDay = validDay ?? todayDay
			this.calYear = Number(refDay.slice(0, 4))
			this.calMonth0 = Number(refDay.slice(5, 7)) - 1
			this.selectedDays = validDay ? new Set([validDay]) : new Set()
			const { date, time } = toDateAndTime(this.originalTime)
			this.setData({
				isEdit: false,
				mode: modeParam,
				dateStr: date,
				timeStr: time,
				note: '',
				rangeFrom: addDays(todayDay, -6),
				rangeTo: todayDay,
				sessionsPerDay: this.routineTargetFor(practice.id, todayDay),
			})
			this.rebuildView()
		})
	},

	onUnload() {
		this.numberDrafts.clear()
		this.unsubscribe?.()
		this.unsubscribe = null
	},

	syncToast() {
		const toast = appStore.getState().toast
		this.setData({
			toast: toast
				? {
						message: toast.message,
						...(toast.detail ? { detail: toast.detail } : {}),
						...(toast.actionLabel ? { actionLabel: toast.actionLabel } : {}),
					}
				: null,
		})
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},

	routineTargetFor(practiceId: PracticeId, day: LocalDate): 1 | 2 {
		const app = appStore.getState().controller
		const r = app?.config.routines.find((x) => x.practiceId === practiceId && isCurrentOn(x, day))
		return r && r.timesPerDay >= 2 ? 2 : 1
	},

	buildControl(practice: PracticeDef, def: MeasureDef, stepId: StepId | undefined): ControlVM {
		const state = appStore.getState()
		const locale = state.locale
		const m = state.messages
		const key = measureKey(practice.id, def.id, stepId)
		const label = def.kind === 'done' ? m.common.done : unitLabel(def.unit, locale)
		const val = this.values[key]
		if (def.kind === 'done') {
			return { key, kind: 'done', label, checked: val === 1 }
		}
		if (def.allowed && def.allowed.length > 0) {
			const outside = val !== undefined && !def.allowed.includes(val)
			const options = outside ? [...def.allowed, val].sort((a, b) => a - b) : def.allowed
			return {
				key,
				kind: 'choice',
				label,
				value: val,
				options,
				...(outside ? { outsideHint: m.entryForm.outsideAllowedHint(val, def.allowed) } : {}),
			}
		}
		const draftText = this.numberDrafts.get(key)
		return {
			key,
			kind: 'stepper',
			label,
			valueText: draftText !== undefined ? draftText : val === undefined ? '' : String(val),
			disableMinus: (val ?? 0) <= 0,
		}
	},

	currentPerformedAt(): LocalDateTime | null {
		const orig = toDateAndTime(this.originalTime)
		if (this.data.dateStr === orig.date && this.data.timeStr === orig.time) return this.originalTime
		return fromDateAndTime(this.data.dateStr, this.data.timeStr)
	},

	currentBatchPlan(): BackfillPlan {
		const times = this.data.sessionsPerDay === 2 ? [this.data.batchTime1, this.data.batchTime2] : [this.data.batchTime1]
		return planBackfillDrafts({
			practiceId: this.practiceId,
			days: [...this.selectedDays],
			times,
			values: this.values,
			note: this.data.note,
		})
	},

	rebuildView() {
		const state = appStore.getState()
		const app = state.controller
		if (!app) return
		const m = state.messages
		const catalog = app.config.catalog
		const practice = findPractice(catalog, this.practiceId)
		if (!practice) return

		const now = new Date()
		const todayDay = today(now)

		const choosable = pickablePractices(catalog, this.practiceId)
		const practiceOptions: { id: PracticeId; label: string }[] = []
		for (const g of catalog.groups) {
			const groupLabel = displayGroupName(g, app.locale)
			for (const p of choosable) {
				if (p.groupId === g.id) {
					practiceOptions.push({ id: p.id, label: `${displayPracticeName(p, app.locale)} (${groupLabel})` })
				}
			}
		}
		const practiceIndex = Math.max(
			0,
			practiceOptions.findIndex((o) => o.id === this.practiceId),
		)

		const practiceControls = practice.measures.map((def) => this.buildControl(practice, def, undefined))
		const steps: StepVM[] = practice.steps
			.filter((s) => !s.hidden)
			.map((s, i) => {
				const hint = displayStepHint(practice.id, s, app.locale) ?? ''
				const compactDone = !hint && s.measures.length === 1 && s.measures[0]?.kind === 'done'
				const firstDone = compactDone ? s.measures[0] : undefined
				const compactKey = firstDone ? measureKey(practice.id, firstDone.id, s.id) : ''
				return {
					id: s.id,
					index: i + 1,
					name: displayStepName(practice.id, s, app.locale),
					hint,
					compactDone,
					compactKey,
					compactChecked: compactKey ? this.values[compactKey] === 1 : false,
					controls: compactDone ? [] : s.measures.map((def) => this.buildControl(practice, def, s.id)),
				}
			})

		const quickDays = [
			{ offset: 0, day: todayDay, label: m.entryForm.quickToday },
			{ offset: -1, day: addDays(todayDay, -1), label: m.entryForm.quickYesterday },
			{ offset: -2, day: addDays(todayDay, -2), label: m.entryForm.quickDaysAgo(2) },
			{ offset: -3, day: addDays(todayDay, -3), label: m.entryForm.quickDaysAgo(3) },
		].map((qd) => ({ ...qd, active: this.data.dateStr === qd.day }))

		const quickTimes = [
			{ time: '06:30', label: m.entryForm.timeMorning },
			{ time: '12:00', label: m.entryForm.timeNoon },
			{ time: '18:00', label: m.entryForm.timeEvening },
		].map((qt) => ({ ...qt, active: this.data.timeStr === qt.time }))

		const performedAt = this.currentPerformedAt()
		const relBadge = performedAt ? relativeDayLabel(localDate(performedAt), todayDay, app.locale) : null
		const isFutureSingle = Boolean(performedAt && localDate(performedAt) > todayDay)
		const pastBadgeText = relBadge && !isFutureSingle ? m.entryForm.pastDateBadge(relBadge) : ''

		// Batch calendar view model
		const practiceEntries = app.currentEntries.filter((e) => e.practiceId === this.practiceId)
		const existingDays = new Set(practiceEntries.map((e) => localDate(e.performedAt)))
		const calCells = buildMonthCalendar(this.calYear, this.calMonth0, todayDay, practiceEntries)
		const calDays: CalDayVM[] = calCells.map((c) => ({
			day: c.day,
			dayOfMonth: c.dayOfMonth,
			inMonth: c.inMonth,
			isToday: c.isToday,
			isFuture: c.isFuture,
			selected: this.selectedDays.has(c.day),
			hasExisting: c.existingCount > 0,
		}))
		const curYear = Number(todayDay.slice(0, 4))
		const curMonth0 = Number(todayDay.slice(5, 7)) - 1
		const calCanNext = this.calYear < curYear || (this.calYear === curYear && this.calMonth0 < curMonth0)

		const batchPlan = this.data.mode === 'batch' ? this.currentBatchPlan() : { drafts: [], invalid: [] }
		const batchDrafts = batchPlan.drafts
		const batchInvalidText =
			batchPlan.invalid.length > 0
				? m.entryForm.batchInvalidTimesError(batchPlan.invalid.length, `${formatDate(batchPlan.invalid[0]!.day, app.locale)} ${batchPlan.invalid[0]!.time}`)
				: ''
		const sortedDays = [...this.selectedDays].sort()
		const overlapCount = sortedDays.filter((d) => existingDays.has(d)).length
		const batchSummaryText =
			!batchInvalidText && batchDrafts.length > 0 && sortedDays[0] && sortedDays[sortedDays.length - 1]
				? m.entryForm.batchSummary(
						batchDrafts.length,
						sortedDays.length,
						m.format.dateRange(formatDate(sortedDays[0], app.locale), formatDate(sortedDays[sortedDays.length - 1]!, app.locale)),
					)
				: ''
		const batchOverlapText = overlapCount > 0 ? m.entryForm.batchExistingOverlap(overlapCount) : ''

		const minutes = entryMinutes({ practiceId: this.practiceId, values: this.values }, catalog)
		const singleDraft: EntryDraft | null = performedAt ? { practiceId: this.practiceId, performedAt, values: this.values, note: this.data.note.trim() } : null
		const others = this.entryId ? app.currentEntries.filter((e) => e.entryId !== this.entryId) : app.currentEntries
		const warning =
			this.data.mode === 'batch'
				? (firstWarmupWarning(batchDrafts, others, app.locale) ?? '')
				: singleDraft
					? (warmupWarning(singleDraft, others, app.locale) ?? '')
					: ''

		const navTitle = this.data.isEdit
			? m.entryForm.editEntryTitle
			: this.data.mode === 'batch' || (performedAt && localDate(performedAt) < todayDay)
				? m.entryForm.logPastTitle
				: m.entryForm.newEntryTitle
		appStore.setNavTitle(navTitle)

		this.setData({
			practiceOptions,
			practiceIndex,
			selectedPracticeLabel: displayPracticeName(practice, app.locale),
			todayDay,
			quickDays,
			quickTimes,
			pastBadgeText,
			isFutureSingle,
			calMonthLabel: formatMonthYear(this.calYear, this.calMonth0, app.locale),
			calCanNext,
			weekdaysNarrow: m.entryForm.weekdaysNarrow,
			calDays,
			selectedCount: this.selectedDays.size,
			canApplyRange: Boolean(
				this.data.rangeFrom &&
					this.data.rangeTo &&
					this.data.rangeFrom <= this.data.rangeTo &&
					this.data.rangeTo <= todayDay &&
					daysBetween(this.data.rangeFrom, this.data.rangeTo) <= 365,
			),
			batchCount: batchDrafts.length,
			batchSummaryText,
			batchOverlapText,
			batchInvalidText,
			batchSubmitLabel: m.entryForm.batchSubmit(batchDrafts.length),
			practiceControls,
			steps,
			totalTimeText: minutes !== null ? m.entryForm.totalLabel(formatMinutes(minutes, app.locale)) : '',
			warning,
			t: {
				modeSingle: m.entryForm.modeSingle,
				modeBatch: m.entryForm.modeBatch,
				practiceLabel: m.entryForm.practiceLabel,
				dateLabel: m.entryForm.dateLabel,
				timeLabel: m.entryForm.timeLabel,
				timeNow: m.entryForm.timeNow,
				futureDateNotice: m.entryForm.futureDateNotice,
				selectDatesLabel: m.entryForm.selectDatesLabel,
				calendarLegendExisting: m.entryForm.calendarLegendExisting,
				calendarLegendSelected: m.entryForm.calendarLegendSelected,
				quickLast7: m.entryForm.quickLast7,
				quickMissed7: m.entryForm.quickMissed7,
				quickLast30: m.entryForm.quickLast30,
				clear: m.common.clear,
				rangeFromLabel: m.entryForm.rangeFromLabel,
				rangeToLabel: m.entryForm.rangeToLabel,
				selectRangeButton: m.entryForm.selectRangeButton,
				sessionsPerDayLabel: m.entryForm.sessionsPerDayLabel,
				session1Label: m.entryForm.sessionTimeLabel(1),
				session2Label: m.entryForm.sessionTimeLabel(2),
				batchEmptyHint: m.entryForm.batchEmptyHint,
				noteLabel: m.entryForm.noteLabel,
				notePlaceholder: m.entryForm.notePlaceholder,
				saveEntry: m.entryForm.saveEntry,
				saveChanges: m.entryForm.saveChanges,
				saveAndAddAnother: m.entryForm.saveAndAddAnother,
				delete: m.common.delete,
			},
		})
	},

	onSwitchMode(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { mode: 'single' | 'batch' }>) {
		if (this.data.isEdit) return
		const mode = e.currentTarget.dataset.mode
		if (mode !== 'single' && mode !== 'batch') return
		this.setData({ mode, error: '' })
		this.rebuildView()
	},

	onPracticeChange(e: WechatMiniprogram.BaseEvent<{ value: string | number }>) {
		const idx = Number(e.detail.value)
		const picked = this.data.practiceOptions[idx]
		const app = appStore.getState().controller
		if (!picked || !app) return
		const next = findPractice(app.config.catalog, picked.id)
		if (!next) return
		this.practiceId = next.id
		this.values = defaultValues(next)
		this.numberDrafts.clear()
		this.setData({ sessionsPerDay: this.routineTargetFor(next.id, today(new Date())) })
		this.rebuildView()
	},

	onDateChange(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ dateStr: e.detail.value })
		this.rebuildView()
	},

	onTimeChange(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ timeStr: e.detail.value })
		this.rebuildView()
	},

	onQuickDay(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { day: LocalDate }>) {
		const day = e.currentTarget.dataset.day
		if (!day) return
		this.setData({ dateStr: day })
		this.rebuildView()
	},

	onQuickTime(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { time: string }>) {
		const time = e.currentTarget.dataset.time
		if (!time) return
		if (time === 'now') {
			const { date, time: t } = toDateAndTime(toLocalDateTime(new Date()))
			this.setData({ dateStr: date, timeStr: t })
		} else {
			this.setData({ timeStr: time })
		}
		this.rebuildView()
	},

	onShiftCalMonth(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { delta: string }>) {
		const delta = Number(e.currentTarget.dataset.delta)
		if (delta > 0 && !this.data.calCanNext) return
		const shifted = monthShift(this.calYear, this.calMonth0, delta)
		this.calYear = shifted.year
		this.calMonth0 = shifted.monthIndex0
		this.rebuildView()
	},

	onToggleCalDay(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { day: LocalDate; future: boolean }>) {
		const { day, future } = e.currentTarget.dataset
		if (!day || future) return
		if (this.selectedDays.has(day)) this.selectedDays.delete(day)
		else this.selectedDays.add(day)
		this.rebuildView()
	},

	focusCalendarOnSelection() {
		if (this.selectedDays.size === 0) return
		const sorted = [...this.selectedDays].sort()
		const latest = sorted[sorted.length - 1]
		if (!latest) return
		this.calYear = Number(latest.slice(0, 4))
		this.calMonth0 = Number(latest.slice(5, 7)) - 1
	},

	onBatchQuick(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { kind: string }>) {
		const kind = e.currentTarget.dataset.kind
		const app = appStore.getState().controller
		const todayDay = today(new Date())
		if (kind === '7') {
			this.selectedDays = new Set(daysInRange(addDays(todayDay, -6), todayDay))
		} else if (kind === 'missed' && app) {
			this.selectedDays = new Set(
				missedDaysInRange(addDays(todayDay, -6), todayDay, this.practiceId, app.currentEntries, this.routineTargetFor(this.practiceId, todayDay)),
			)
		} else if (kind === '30') {
			this.selectedDays = new Set(daysInRange(addDays(todayDay, -29), todayDay))
		} else if (kind === 'clear') {
			this.selectedDays = new Set()
		}
		this.focusCalendarOnSelection()
		this.rebuildView()
	},

	onRangeFromChange(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ rangeFrom: e.detail.value as LocalDate })
		this.rebuildView()
	},

	onRangeToChange(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ rangeTo: e.detail.value as LocalDate })
		this.rebuildView()
	},

	onApplyRange() {
		if (!this.data.rangeFrom || !this.data.rangeTo || daysBetween(this.data.rangeFrom, this.data.rangeTo) > 365) return
		const list = daysInRange(this.data.rangeFrom, this.data.rangeTo)
		if (list.length > 0) {
			this.selectedDays = new Set(list)
			this.focusCalendarOnSelection()
			this.rebuildView()
		}
	},

	onSetSessions(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { count: string }>) {
		const n = Number(e.currentTarget.dataset.count)
		if (n !== 1 && n !== 2) return
		this.setData({ sessionsPerDay: n })
		this.rebuildView()
	},

	onBatchTimeChange(e: WechatMiniprogram.BaseEvent<{ value: string }, { slot: string }>) {
		const slot = e.currentTarget.dataset.slot
		if (slot === '1') this.setData({ batchTime1: e.detail.value })
		else if (slot === '2') this.setData({ batchTime2: e.detail.value })
		this.rebuildView()
	},

	onDoneToggle(e: WechatMiniprogram.BaseEvent<{ value: boolean }, { key: MeasureKey }>) {
		this.values[e.currentTarget.dataset.key] = e.detail.value ? 1 : 0
		this.rebuildView()
	},

	onChoiceTap(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { key: MeasureKey; value: number }>) {
		this.values[e.currentTarget.dataset.key] = Number(e.currentTarget.dataset.value)
		this.rebuildView()
	},

	onStepTap(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { key: MeasureKey; delta: string }>) {
		const key = e.currentTarget.dataset.key
		const delta = Number(e.currentTarget.dataset.delta)
		const cur = this.values[key] ?? 0
		this.numberDrafts.delete(key)
		this.values[key] = Math.max(0, stepBy(cur, delta))
		this.rebuildView()
	},

	onNumberInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { key: MeasureKey }>) {
		const key = e.currentTarget.dataset.key
		const raw = e.detail.value
		const text = raw.trim()
		if (text === '') {
			this.numberDrafts.delete(key)
			delete this.values[key]
		} else {
			this.numberDrafts.set(key, raw)
			const n = Number(text)
			if (Number.isFinite(n) && n >= 0) this.values[key] = n
		}
		this.rebuildView()
	},

	onNoteInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ note: e.detail.value })
	},

	invalidNumberDraftError(catalog: Catalog, locale: Locale, m: Messages): string | null {
		for (const [key, raw] of this.numberDrafts) {
			const text = raw.trim()
			if (text === '') continue
			const n = Number(text)
			if (!Number.isFinite(n) || n < 0) {
				return m.logImport.measureNotNumber(measureLabel(catalog, key, locale), text)
			}
		}
		return null
	},

	async onSave() {
		const state = appStore.getState()
		const app = state.controller
		const m = state.messages
		if (!app || this.data.saving) return

		const draftErr = this.invalidNumberDraftError(app.config.catalog, app.locale, m)
		if (draftErr) {
			this.setData({ error: draftErr })
			return
		}

		const practice = findPractice(app.config.catalog, this.practiceId)
		const practiceName = practice ? displayPracticeName(practice, app.locale) : this.practiceId

		if (this.data.mode === 'batch' && !this.data.isEdit) {
			const plan = this.currentBatchPlan()
			if (plan.invalid.length > 0) {
				this.setData({
					error: m.entryForm.batchInvalidTimesError(plan.invalid.length, `${formatDate(plan.invalid[0]!.day, app.locale)} ${plan.invalid[0]!.time}`),
				})
				return
			}
			const drafts = plan.drafts
			if (drafts.length === 0) return
			const others = app.currentEntries
			const warning = firstWarmupWarning(drafts, others, app.locale)
			this.setData({ saving: true, error: '' })
			try {
				const created = await app.logEntries(drafts)
				const ids = created.map((r) => r.entryId)
				appStore.showToast({
					message: m.entryForm.batchAddedToast(created.length, practiceName),
					...(warning ? { detail: warning } : {}),
					actionLabel: m.common.undo,
					actionRun: () => appStore.getState().controller?.deleteEntries(ids),
				})
				wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/today/today' }) })
			} catch (err) {
				this.setData({ saving: false, error: err instanceof Error ? err.message : String(err) })
			}
			return
		}

		const performedAt = this.currentPerformedAt()
		if (!performedAt) {
			this.setData({ error: m.entryForm.invalidDateError })
			return
		}
		const draft: EntryDraft = { practiceId: this.practiceId, performedAt, values: { ...this.values }, note: this.data.note.trim() }
		const others = this.entryId ? app.currentEntries.filter((e) => e.entryId !== this.entryId) : app.currentEntries
		const warning = warmupWarning(draft, others, app.locale)

		this.setData({ saving: true, error: '' })
		try {
			if (this.entryId) {
				await app.editEntry(this.entryId, draft)
				appStore.showToast({ message: m.entryForm.savedToast(practiceName) })
			} else {
				const rev = await app.logEntry(draft)
				appStore.showToast({
					message: m.entryForm.loggedToast(practiceName),
					...(warning ? { detail: warning } : {}),
					actionLabel: m.common.undo,
					actionRun: () => appStore.getState().controller?.deleteEntry(rev.entryId),
				})
			}
			wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/today/today' }) })
		} catch (err) {
			this.setData({ saving: false, error: err instanceof Error ? err.message : String(err) })
		}
	},

	async onSaveAnother() {
		const state = appStore.getState()
		const app = state.controller
		const m = state.messages
		if (!app || this.data.saving || this.data.isEdit || this.data.mode !== 'single') return
		const draftErr = this.invalidNumberDraftError(app.config.catalog, app.locale, m)
		if (draftErr) {
			this.setData({ error: draftErr })
			return
		}
		const performedAt = this.currentPerformedAt()
		if (!performedAt) {
			this.setData({ error: m.entryForm.invalidDateError })
			return
		}
		const draft: EntryDraft = { practiceId: this.practiceId, performedAt, values: { ...this.values }, note: this.data.note.trim() }
		const practice = findPractice(app.config.catalog, this.practiceId)
		const practiceName = practice ? displayPracticeName(practice, app.locale) : this.practiceId
		const warning = warmupWarning(draft, app.currentEntries, app.locale)

		this.setData({ saving: true, error: '' })
		try {
			const rev = await app.logEntry(draft)
			appStore.showToast({
				message: m.entryForm.loggedToast(practiceName),
				...(warning ? { detail: warning } : {}),
				actionLabel: m.common.undo,
				actionRun: () => appStore.getState().controller?.deleteEntry(rev.entryId),
			})
			this.numberDrafts.clear()
			const bumped = bumpInputTime(`${this.data.dateStr}T${this.data.timeStr}`, 5)
			this.setData({ saving: false, dateStr: bumped.slice(0, 10), timeStr: bumped.slice(11, 16), note: '' })
			this.rebuildView()
		} catch (err) {
			this.setData({ saving: false, error: err instanceof Error ? err.message : String(err) })
		}
	},

	async onDelete() {
		const state = appStore.getState()
		const app = state.controller
		const m = state.messages
		if (!app || !this.entryRef || this.data.saving) return
		const entry = this.entryRef
		const practice = findPractice(app.config.catalog, entry.practiceId)
		const practiceName = practice ? displayPracticeName(practice, app.locale) : entry.practiceId
		this.setData({ saving: true, error: '' })
		try {
			const [deleted] = await app.deleteEntries([entry.entryId])
			if (deleted) {
				const restoreId = deleted.parentRevisionId ?? entry.revisionId
				appStore.showToast({
					message: m.entryForm.deletedToast(practiceName),
					actionLabel: m.common.undo,
					actionRun: () => appStore.getState().controller?.restoreRevision(entry.entryId, restoreId),
				})
			}
			wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/history/history' }) })
		} catch (err) {
			this.setData({ saving: false, error: err instanceof Error ? err.message : String(err) })
		}
	},
})
