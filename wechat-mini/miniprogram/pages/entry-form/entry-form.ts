import {
	defaultValues,
	displayGroupName,
	displayPracticeName,
	displayStepHint,
	displayStepName,
	entryMinutes,
	findPractice,
	formatDateTime,
	formatMinutes,
	fromDateAndTime,
	measureKey,
	pickablePractices,
	stepBy,
	summarizeEntry,
	toDateAndTime,
	toLocalDateTime,
	unitLabel,
	warmupWarning,
	type Entry,
	type EntryDraft,
	type EntryId,
	type LocalDateTime,
	type MeasureDef,
	type MeasureKey,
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
	controls: ControlVM[]
}

Page({
	data: {
		isEdit: false,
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
		practiceControls: [] as ControlVM[],
		steps: [] as StepVM[],
		totalTimeText: '',
		warning: '',
		note: '',
		saving: false,
		error: '',
		t: {} as Record<string, string>,
	},

	entryId: null as EntryId | null,
	entryRef: null as Entry | null,
	originalTime: '' as LocalDateTime,
	practiceId: '' as PracticeId,
	values: {} as Record<MeasureKey, number>,

	onLoad(query: Record<string, string | undefined>) {
		void appStore.init().then(() => {
			const state = appStore.getState()
			const app = state.controller
			const m = state.messages
			if (!app) return

			const entryIdParam = query.entryId ? (decodeURIComponent(query.entryId) as EntryId) : null
			const practiceIdParam = query.practiceId ? (decodeURIComponent(query.practiceId) as PracticeId) : null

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
				this.setData({ isEdit: true, dateStr: date, timeStr: time, note: entry.note })
				appStore.setNavTitle(m.entryForm.editEntryTitle)
				this.rebuildView()
				return
			}

			const practice = practiceIdParam ? findPractice(app.config.catalog, practiceIdParam) : app.config.catalog.practices.find((p) => !p.hidden)
			if (!practice) {
				appStore.setNavTitle(m.entryForm.entryTitle)
				this.setData({ missingMessage: m.entryForm.missingPractice })
				return
			}
			this.originalTime = toLocalDateTime(new Date())
			this.practiceId = practice.id
			this.values = defaultValues(practice)
			const { date, time } = toDateAndTime(this.originalTime)
			this.setData({ isEdit: false, dateStr: date, timeStr: time, note: '' })
			appStore.setNavTitle(m.entryForm.newEntryTitle)
			this.rebuildView()
		})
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
		return {
			key,
			kind: 'stepper',
			label,
			valueText: val === undefined ? '' : String(val),
			disableMinus: (val ?? 0) <= 0,
		}
	},

	currentPerformedAt(): LocalDateTime | null {
		const orig = toDateAndTime(this.originalTime)
		if (this.data.dateStr === orig.date && this.data.timeStr === orig.time) return this.originalTime
		return fromDateAndTime(this.data.dateStr, this.data.timeStr)
	},

	rebuildView() {
		const state = appStore.getState()
		const app = state.controller
		if (!app) return
		const m = state.messages
		const catalog = app.config.catalog
		const practice = findPractice(catalog, this.practiceId)
		if (!practice) return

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
			.map((s, i) => ({
				id: s.id,
				index: i + 1,
				name: displayStepName(practice.id, s, app.locale),
				hint: displayStepHint(practice.id, s, app.locale) ?? '',
				controls: s.measures.map((def) => this.buildControl(practice, def, s.id)),
			}))

		const minutes = entryMinutes({ practiceId: this.practiceId, values: this.values }, catalog)
		const performedAt = this.currentPerformedAt()
		const draft: EntryDraft | null = performedAt ? { practiceId: this.practiceId, performedAt, values: this.values, note: this.data.note.trim() } : null
		const others = this.entryId ? app.currentEntries.filter((e) => e.entryId !== this.entryId) : app.currentEntries
		const warning = draft ? warmupWarning(draft, others, app.locale) ?? '' : ''

		this.setData({
			practiceOptions,
			practiceIndex,
			selectedPracticeLabel: displayPracticeName(practice, app.locale),
			practiceControls,
			steps,
			totalTimeText: minutes !== null ? m.entryForm.totalLabel(formatMinutes(minutes, app.locale)) : '',
			warning,
			t: {
				practiceLabel: m.entryForm.practiceLabel,
				dateLabel: m.entryForm.dateLabel,
				timeLabel: m.entryForm.timeLabel,
				noteLabel: m.entryForm.noteLabel,
				notePlaceholder: m.entryForm.notePlaceholder,
				saveEntry: m.entryForm.saveEntry,
				saveChanges: m.entryForm.saveChanges,
				delete: m.common.delete,
			},
		})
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
		this.values[key] = Math.max(0, stepBy(cur, delta))
		this.rebuildView()
	},

	onNumberInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { key: MeasureKey }>) {
		const key = e.currentTarget.dataset.key
		const text = e.detail.value.trim()
		if (text === '') {
			delete this.values[key]
		} else {
			const n = Number(text)
			if (Number.isFinite(n) && n >= 0) this.values[key] = n
		}
		this.rebuildView()
	},

	onNoteInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ note: e.detail.value })
	},

	async onSave() {
		const state = appStore.getState()
		const app = state.controller
		const m = state.messages
		if (!app || this.data.saving) return
		const performedAt = this.currentPerformedAt()
		if (!performedAt) {
			this.setData({ error: m.entryForm.invalidDateError })
			return
		}
		const draft: EntryDraft = { practiceId: this.practiceId, performedAt, values: { ...this.values }, note: this.data.note.trim() }
		const practice = findPractice(app.config.catalog, this.practiceId)
		const practiceName = practice ? displayPracticeName(practice, app.locale) : this.practiceId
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
			await app.deleteEntry(entry.entryId)
			appStore.showToast({
				message: m.entryForm.deletedToast(practiceName),
				actionLabel: m.common.undo,
				actionRun: () => appStore.getState().controller?.restoreRevision(entry.entryId, entry.revisionId),
			})
			wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/history/history' }) })
		} catch (err) {
			this.setData({ saving: false, error: err instanceof Error ? err.message : String(err) })
		}
	},
})
