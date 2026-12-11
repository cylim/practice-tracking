import {
	addPractice,
	addStep,
	ALL_UNITS,
	canAddStep,
	canTurnBackOn,
	catalogProblems,
	displayGroupName,
	displayPracticeName,
	displayPracticeNameById,
	displayStepName,
	endRoutine,
	formatDate,
	isCustomizedSeedGroup,
	isCustomizedSeedPractice,
	isCustomizedSeedStep,
	newRoutineId,
	parseAllowed,
	pickablePractices,
	practiceDefaultSummary,
	seedGroupDefaultName,
	seedPracticeDefaultName,
	seedStepDefaultName,
	today,
	turnRoutineBackOn,
	unitLabel,
	updateGroup,
	updateMeasure,
	updatePractice,
	updateStep,
	type Catalog,
	type GroupId,
	type LocalDate,
	type Locale,
	type MeasureDef,
	type MeasureId,
	type NewMeasure,
	type PracticeId,
	type Routine,
	type StepId,
	type Unit,
} from '../../core/index'
import { appStore } from '../../services/app-store'

interface RoutineDraftState {
	practiceId: PracticeId | ''
	timesPerDay: number
	since: LocalDate
	mandala: boolean
	mandalaStart: LocalDate
	mandalaDays: number
}

interface MeasureVM {
	id: MeasureId
	kind: 'count' | 'done'
	unitLabel: string
	defaultDone: boolean
	defaultText: string
	allowedText: string
	allowedError: string
}

interface StepVM {
	id: StepId
	name: string
	customized: boolean
	hidden: boolean
	measures: MeasureVM[]
}

interface PracticeVM {
	id: PracticeId
	title: string
	name: string
	defaultSummary: string
	customized: boolean
	hidden: boolean
	expanded: boolean
	canAddStep: boolean
	measures: MeasureVM[]
	steps: StepVM[]
}

interface GroupVM {
	id: GroupId
	name: string
	customized: boolean
	hidden: boolean
	practices: PracticeVM[]
}

const toNewMeasure = (kind: string, def: number): NewMeasure => (kind === 'done' ? { kind: 'done' } : { kind: 'count', unit: kind as Unit, default: def })

Page({
	data: {
		locale: 'zh-CN' as Locale,
		deviceInput: '',
		canRenameDevice: false,
		savingDevice: false,
		routines: [] as { id: string; name: string; summary: string; ended: boolean; notStarted: boolean; canTurnOn: boolean }[],
		editingRoutineId: '' as string,
		routineSinceEnd: '' as LocalDate | '',
		routineError: '',
		routineDraft: {
			practiceId: '' as PracticeId | '',
			timesPerDay: 1,
			since: '' as LocalDate,
			mandala: false,
			mandalaStart: '' as LocalDate,
			mandalaDays: 40,
		},
		routinePracticeOptions: [] as { id: PracticeId; label: string }[],
		routinePracticeIndex: 0,
		routinePracticeLabel: '',
		groups: [] as GroupVM[],
		groupOptions: [] as { id: GroupId; label: string }[],
		stepMeasureOptions: [] as { value: string; label: string }[],
		practiceMeasureOptions: [] as { value: string; label: string }[],
		addStepPracticeId: '' as string,
		newStepName: '',
		newStepNameTrimmed: false,
		newStepKindIndex: 0,
		newStepDefault: 1,
		showAddPractice: false,
		newPracticeGroupIndex: 0,
		newPracticeName: '',
		newPracticeKindIndex: 3, // minutes
		newPracticeDefault: 1,
		newPracticeFirstStepName: '',
		newPracticeFirstStepKindIndex: 0,
		newPracticeFirstStepDefault: 1,
		canAddPractice: false,
		catalogDirty: false,
		catalogStale: false,
		catalogSaving: false,
		catalogHasFieldErrors: false,
		catalogProblems: [] as string[],
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	active: false,
	routineSaving: false,
	expandedPractices: new Set<string>(),
	allowedDraftTexts: new Map<string, string>(),
	allowedErrors: new Map<string, string>(),
	deviceSynced: false,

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

	measureKeyId(practiceId: string, stepId: string | undefined, measureId: string): string {
		return stepId ? `${practiceId}/${stepId}/${measureId}` : `${practiceId}/${measureId}`
	},

	mapMeasure(practiceId: string, stepId: string | undefined, def: MeasureDef, locale: Locale): MeasureVM {
		const k = this.measureKeyId(practiceId, stepId, def.id)
		const storedAllowed = def.kind === 'count' ? (def.allowed ?? []).join(', ') : ''
		return {
			id: def.id,
			kind: def.kind,
			unitLabel: def.kind === 'count' ? unitLabel(def.unit, locale) : '',
			defaultDone: def.default === 1,
			defaultText: String(def.default),
			allowedText: this.allowedDraftTexts.has(k) ? this.allowedDraftTexts.get(k)! : storedAllowed,
			allowedError: this.allowedErrors.get(k) ?? '',
		}
	},

	refresh() {
		const state = appStore.getState()
		const m = state.messages
		appStore.setNavTitle(m.tabs.settings)
		const app = state.controller
		if (!app) return

		const locale = app.locale
		const day = today(new Date())
		const deviceInput = this.deviceSynced ? this.data.deviceInput : (app.device?.deviceName ?? '')
		if (!this.deviceSynced && app.device !== null) this.deviceSynced = true

		const running = app.config.routines.filter((r) => r.until === undefined)
		const ended = app.config.routines.filter((r) => r.until !== undefined)
		const routines = [...running, ...ended].map((r) => ({
			id: r.id,
			name: displayPracticeNameById(app.config.catalog, r.practiceId, locale),
			summary: m.settings.routineSummary({
				timesPerDay: r.timesPerDay,
				since: formatDate(r.since, locale),
				...(r.mandala ? { mandala: { days: r.mandala.days, startDate: formatDate(r.mandala.startDate, locale) } } : {}),
				...(r.until !== undefined ? { until: { date: formatDate(r.until, locale), future: r.until > day } } : {}),
			}),
			ended: r.until !== undefined,
			notStarted: r.since > day,
			canTurnOn: canTurnBackOn(app.config.routines, r.id, day),
		}))

		const routinePracticeOptions = pickablePractices(app.config.catalog, this.data.routineDraft.practiceId || undefined).map((p) => ({
			id: p.id,
			label: displayPracticeName(p, locale),
		}))
		const rpIdx = routinePracticeOptions.findIndex((o) => o.id === this.data.routineDraft.practiceId)
		const routinePracticeLabel = rpIdx >= 0 ? routinePracticeOptions[rpIdx]!.label : m.settings.choosePractice

		const draft = state.catalogDraft
		const dirty = draft !== null && draft.edited !== draft.base
		const catalog = dirty ? draft.edited : app.config.catalog
		const stale = dirty && draft.base !== app.config.catalog
		const problems = dirty ? catalogProblems(catalog, locale) : []

		const groups: GroupVM[] = catalog.groups.map((g) => ({
			id: g.id,
			name: displayGroupName(g, locale),
			customized: isCustomizedSeedGroup(g),
			hidden: Boolean(g.hidden),
			practices: catalog.practices
				.filter((p) => p.groupId === g.id)
				.map((p) => {
					const name = displayPracticeName(p, locale)
					return {
						id: p.id,
						title: name || p.id,
						name,
						defaultSummary: practiceDefaultSummary(p, locale),
						customized: isCustomizedSeedPractice(p),
						hidden: Boolean(p.hidden),
						expanded: this.expandedPractices.has(p.id),
						canAddStep: canAddStep(p),
						measures: p.measures.map((def) => this.mapMeasure(p.id, undefined, def, locale)),
						steps: p.steps.map((s) => ({
							id: s.id,
							name: displayStepName(p.id, s, locale),
							customized: isCustomizedSeedStep(p.id, s),
							hidden: Boolean(s.hidden),
							measures: s.measures.map((def) => this.mapMeasure(p.id, s.id, def, locale)),
						})),
					}
				}),
		}))

		const groupOptions = catalog.groups.map((g) => ({ id: g.id, label: displayGroupName(g, locale) }))
		const stepMeasureOptions = [
			...ALL_UNITS.map((u) => ({ value: u, label: unitLabel(u, locale) })),
			{ value: 'done', label: m.settings.doneOrNotOption },
		]
		const practiceMeasureOptions = [...stepMeasureOptions, { value: 'steps', label: m.settings.stepsOption }]

		const kindOpt = practiceMeasureOptions[this.data.newPracticeKindIndex]
		const canAddPractice =
			groupOptions.length > 0 &&
			this.data.newPracticeName.trim() !== '' &&
			(kindOpt?.value !== 'steps' || this.data.newPracticeFirstStepName.trim() !== '')

		this.setData({
			locale,
			deviceInput,
			canRenameDevice: deviceInput.trim().length > 0 && deviceInput.trim() !== (app.device?.deviceName ?? '') && !this.data.savingDevice,
			routines,
			routinePracticeOptions,
			routinePracticeIndex: Math.max(0, rpIdx),
			routinePracticeLabel,
			groups,
			groupOptions,
			stepMeasureOptions,
			practiceMeasureOptions,
			canAddPractice,
			catalogDirty: dirty,
			catalogStale: stale,
			catalogSaving: draft?.saving === true,
			catalogHasFieldErrors: this.allowedErrors.size > 0,
			catalogProblems: problems,
			toast: state.toast
				? {
						message: state.toast.message,
						...(state.toast.detail ? { detail: state.toast.detail } : {}),
						...(state.toast.actionLabel ? { actionLabel: state.toast.actionLabel } : {}),
					}
				: null,
			t: {
				title: m.settings.title,
				language: m.common.language,
				languageDescription: m.common.languageDescription,
				chinese: m.common.chinese,
				english: m.common.english,
				thisDeviceSection: m.settings.thisDeviceSection,
				deviceNameLabel: m.nameDevice.deviceNameLabel,
				devicePlaceholder: m.nameDevice.placeholder,
				rename: m.nameDevice.rename,
				deviceHint: m.settings.deviceHint,
				routinesSection: m.settings.routinesSection,
				addRoutine: m.settings.addRoutine,
				saveRoutine: m.settings.saveRoutine,
				routinesEmpty: m.settings.routinesEmpty,
				practiceLabel: m.entryForm.practiceLabel,
				timesPerDayLabel: m.settings.timesPerDayLabel,
				sinceLabel: m.settings.sinceLabel,
				keepMandalaLabel: m.settings.keepMandalaLabel,
				mandalaStartsLabel: m.settings.mandalaStartsLabel,
				daysLabel: m.settings.daysLabel,
				cancel: m.common.cancel,
				edit: m.common.edit,
				remove: m.common.remove,
				deactivate: m.settings.deactivate,
				turnBackOn: m.settings.turnBackOn,
				catalogSection: m.settings.catalogSection,
				catalogHint: m.settings.catalogHint,
				groupNameLabel: m.settings.groupNameLabel,
				practiceNameLabel: m.settings.practiceNameLabel,
				stepNameLabel: m.settings.stepNameLabel,
				firstStepNameLabel: m.settings.firstStepNameLabel,
				groupLabel: m.settings.groupLabel,
				hideLabel: m.settings.hideLabel,
				hiddenTag: m.common.hiddenTag,
				doneByDefaultLabel: m.settings.doneByDefaultLabel,
				defaultLabel: m.settings.defaultLabel,
				allowedValuesLabel: m.settings.allowedValuesLabel,
				anyPlaceholder: m.common.anyPlaceholder,
				recordsLabel: m.settings.recordsLabel,
				addAStep: m.settings.addAStep,
				addStep: m.settings.addStep,
				addAPractice: m.settings.addAPractice,
				addPractice: m.settings.addPractice,
				resetDefaultName: m.settings.resetDefaultName,
				catalogStaleWarning: m.settings.catalogStaleWarning,
				unsavedChanges: m.settings.unsavedChanges,
				discard: m.settings.discard,
				saveCatalog: m.settings.saveCatalog,
				activeTag: m.settings.activeTag,
				endedTag: m.settings.endedTag,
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
		const deviceInput = e.detail.value
		const cur = appStore.getState().controller?.device?.deviceName ?? ''
		this.setData({ deviceInput, canRenameDevice: deviceInput.trim().length > 0 && deviceInput.trim() !== cur && !this.data.savingDevice })
	},

	async onRenameDevice() {
		const state = appStore.getState()
		const trimmed = this.data.deviceInput.trim()
		if (!state.controller || !trimmed || this.data.savingDevice) return
		this.setData({ savingDevice: true, canRenameDevice: false })
		try {
			await state.controller.setDeviceName(trimmed)
			appStore.showToast({ message: state.messages.nameDevice.renamedToast })
		} catch (err) {
			appStore.showToast({ message: state.messages.nameDevice.saveFailedToast, detail: err instanceof Error ? err.message : String(err) })
		} finally {
			this.setData({ savingDevice: false })
			this.refresh()
		}
	},

	// ---- Routines ----

	onStartAddRoutine() {
		const now = today(new Date())
		const draft: RoutineDraftState = { practiceId: '', timesPerDay: 1, since: now, mandala: false, mandalaStart: now, mandalaDays: 40 }
		this.setData({ editingRoutineId: 'new', routineSinceEnd: '', routineError: '', routineDraft: draft })
		this.refresh()
	},

	onEditRoutine(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { id: string }>) {
		const app = appStore.getState().controller
		const r = app?.config.routines.find((x) => x.id === e.currentTarget.dataset.id)
		if (!r) return
		const now = today(new Date())
		this.setData({
			editingRoutineId: r.id,
			routineSinceEnd: r.until ?? '',
			routineError: '',
			routineDraft: {
				practiceId: r.practiceId,
				timesPerDay: r.timesPerDay,
				since: r.since,
				mandala: Boolean(r.mandala),
				mandalaStart: r.mandala?.startDate ?? now,
				mandalaDays: r.mandala?.days ?? 40,
			},
		})
		this.refresh()
	},

	onCancelRoutine() {
		this.setData({ editingRoutineId: '', routineSinceEnd: '', routineError: '' })
	},

	onRoutinePracticePick(e: WechatMiniprogram.BaseEvent<{ value: string | number }>) {
		const opt = this.data.routinePracticeOptions[Number(e.detail.value)]
		if (!opt) return
		this.setData({ 'routineDraft.practiceId': opt.id, routinePracticeIndex: Number(e.detail.value), routinePracticeLabel: opt.label })
	},

	onRoutineTimesInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const n = Number(e.detail.value)
		if (Number.isInteger(n) && n >= 1) this.setData({ 'routineDraft.timesPerDay': n })
	},

	onRoutineSincePick(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const picked = e.detail.value as LocalDate
		const end = this.data.routineSinceEnd
		if (end && picked > end) {
			const state = appStore.getState()
			this.setData({ routineError: state.messages.validation.routineSinceAfterUntil(formatDate(end, state.locale)) })
			return
		}
		this.setData({ 'routineDraft.since': picked, routineError: '' })
	},

	onRoutineMandalaToggle(e: WechatMiniprogram.BaseEvent<{ value: boolean }>) {
		this.setData({ 'routineDraft.mandala': e.detail.value })
	},

	onRoutineMandalaStartPick(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ 'routineDraft.mandalaStart': e.detail.value as LocalDate })
	},

	onRoutineMandalaDaysInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const n = Number(e.detail.value)
		if (Number.isInteger(n) && n >= 1) this.setData({ 'routineDraft.mandalaDays': n })
	},

	async onSaveRoutine() {
		const state = appStore.getState()
		const app = state.controller
		const d = this.data.routineDraft
		if (!app || !d.practiceId) return
		const existing = this.data.editingRoutineId === 'new' ? null : (app.config.routines.find((r) => r.id === this.data.editingRoutineId) ?? null)
		if (existing?.until !== undefined && d.since > existing.until) {
			this.setData({ routineError: state.messages.validation.routineSinceAfterUntil(formatDate(existing.until, state.locale)) })
			return
		}
		const routine: Routine = {
			id: existing?.id ?? newRoutineId(),
			practiceId: d.practiceId,
			timesPerDay: d.timesPerDay,
			since: d.since,
			...(existing?.until !== undefined ? { until: existing.until } : {}),
			...(d.mandala ? { mandala: { startDate: d.mandalaStart, days: d.mandalaDays } } : {}),
		}
		const next = existing ? app.config.routines.map((r) => (r.id === existing.id ? routine : r)) : [...app.config.routines, routine]
		if (this.routineSaving) return
		this.routineSaving = true
		try {
			await app.saveConfig({ ...app.config, routines: next })
			appStore.showToast({ message: existing ? state.messages.settings.routineSavedToast : state.messages.settings.routineAddedToast })
			this.setData({ editingRoutineId: '', routineSinceEnd: '', routineError: '' })
		} catch (err) {
			appStore.showToast({ message: state.messages.common.couldNotSave, detail: err instanceof Error ? err.message : String(err) })
		} finally {
			this.routineSaving = false
		}
	},

	async onDeactivateRoutine(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { id: string }>) {
		const state = appStore.getState()
		const app = state.controller
		if (!app || this.routineSaving) return
		const id = e.currentTarget.dataset.id
		const day = today(new Date())
		const target = app.config.routines.find((r) => r.id === id)
		const notStarted = target ? target.since > day : false
		this.routineSaving = true
		try {
			await app.saveConfig({ ...app.config, routines: endRoutine(app.config.routines, id, day) })
			appStore.showToast({
				message: notStarted ? state.messages.settings.routineRemovedToast : state.messages.settings.routineDeactivatedToast,
				...(notStarted ? {} : { detail: state.messages.settings.routineDeactivatedDetail }),
			})
		} catch (err) {
			appStore.showToast({ message: state.messages.common.couldNotSave, detail: err instanceof Error ? err.message : String(err) })
		} finally {
			this.routineSaving = false
		}
	},

	async onTurnOnRoutine(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { id: string }>) {
		const state = appStore.getState()
		const app = state.controller
		if (!app || this.routineSaving) return
		const day = today(new Date())
		this.routineSaving = true
		try {
			await app.saveConfig({ ...app.config, routines: turnRoutineBackOn(app.config.routines, e.currentTarget.dataset.id, day) })
			appStore.showToast({ message: state.messages.settings.routineBackOnToast })
		} catch (err) {
			appStore.showToast({ message: state.messages.common.couldNotSave, detail: err instanceof Error ? err.message : String(err) })
		} finally {
			this.routineSaving = false
		}
	},

	// ---- Catalog Editor ----

	editCatalog(fn: (c: Catalog) => Catalog) {
		const app = appStore.getState().controller
		if (!app) return
		appStore.setCatalogDraft((d) => ({
			...d,
			base: d?.base ?? app.config.catalog,
			edited: fn(d?.edited ?? app.config.catalog),
		}))
	},

	onTogglePractice(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: string }>) {
		const id = e.currentTarget.dataset.practiceId
		if (this.expandedPractices.has(id)) this.expandedPractices.delete(id)
		else this.expandedPractices.add(id)
		this.refresh()
	},

	onGroupNameInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { groupId: GroupId }>) {
		const groupId = e.currentTarget.dataset.groupId
		this.editCatalog((c) => updateGroup(c, groupId, { name: e.detail.value }))
	},

	onResetGroupName(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { groupId: GroupId }>) {
		const groupId = e.currentTarget.dataset.groupId
		const def = seedGroupDefaultName(groupId, 'en')
		if (def) this.editCatalog((c) => updateGroup(c, groupId, { name: def }))
	},

	onGroupHideToggle(e: WechatMiniprogram.BaseEvent<{ value: boolean }, { groupId: GroupId }>) {
		const groupId = e.currentTarget.dataset.groupId
		this.editCatalog((c) => updateGroup(c, groupId, { hidden: e.detail.value }))
	},

	onPracticeNameInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { practiceId: PracticeId }>) {
		const practiceId = e.currentTarget.dataset.practiceId
		this.editCatalog((c) => updatePractice(c, practiceId, { name: e.detail.value }))
	},

	onResetPracticeName(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: PracticeId }>) {
		const practiceId = e.currentTarget.dataset.practiceId
		const def = seedPracticeDefaultName(practiceId, 'en')
		if (def) this.editCatalog((c) => updatePractice(c, practiceId, { name: def }))
	},

	onPracticeHideToggle(e: WechatMiniprogram.BaseEvent<{ value: boolean }, { practiceId: PracticeId }>) {
		const practiceId = e.currentTarget.dataset.practiceId
		this.editCatalog((c) => updatePractice(c, practiceId, { hidden: e.detail.value }))
	},

	onStepNameInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { practiceId: PracticeId; stepId: StepId }>) {
		const { practiceId, stepId } = e.currentTarget.dataset
		this.editCatalog((c) => updateStep(c, practiceId, stepId, { name: e.detail.value }))
	},

	onResetStepName(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: PracticeId; stepId: StepId }>) {
		const { practiceId, stepId } = e.currentTarget.dataset
		const def = seedStepDefaultName(practiceId, stepId, 'en')
		if (def) this.editCatalog((c) => updateStep(c, practiceId, stepId, { name: def }))
	},

	onStepHideToggle(e: WechatMiniprogram.BaseEvent<{ value: boolean }, { practiceId: PracticeId; stepId: StepId }>) {
		const { practiceId, stepId } = e.currentTarget.dataset
		this.editCatalog((c) => updateStep(c, practiceId, stepId, { hidden: e.detail.value }))
	},

	onMeasureDoneToggle(e: WechatMiniprogram.BaseEvent<{ value: boolean }, { practiceId: PracticeId; stepId?: StepId; measureId: MeasureId }>) {
		const { practiceId, stepId, measureId } = e.currentTarget.dataset
		this.editCatalog((c) => updateMeasure(c, practiceId, stepId, measureId, { default: e.detail.value ? 1 : 0 }))
	},

	onMeasureDefaultInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { practiceId: PracticeId; stepId?: StepId; measureId: MeasureId }>) {
		const n = Number(e.detail.value)
		if (e.detail.value === '' || !Number.isInteger(n) || n < 0) return
		const { practiceId, stepId, measureId } = e.currentTarget.dataset
		this.editCatalog((c) => updateMeasure(c, practiceId, stepId, measureId, { default: n }))
	},

	onMeasureAllowedInput(e: WechatMiniprogram.BaseEvent<{ value: string }, { practiceId: PracticeId; stepId?: StepId; measureId: MeasureId }>) {
		const { practiceId, stepId, measureId } = e.currentTarget.dataset
		const key = this.measureKeyId(practiceId, stepId, measureId)
		const text = e.detail.value
		this.allowedDraftTexts.set(key, text)
		const parsed = parseAllowed(text, appStore.getState().locale)
		if (!parsed.ok) {
			this.allowedErrors.set(key, parsed.message)
			this.refresh()
			return
		}
		this.allowedErrors.delete(key)
		this.editCatalog((c) => updateMeasure(c, practiceId, stepId, measureId, { allowed: parsed.allowed }))
	},

	onOpenAddStep(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { practiceId: string }>) {
		this.setData({ addStepPracticeId: e.currentTarget.dataset.practiceId, newStepName: '', newStepNameTrimmed: false, newStepKindIndex: 0, newStepDefault: 1 })
	},

	onCloseAddStep() {
		this.setData({ addStepPracticeId: '' })
	},

	onNewStepNameInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ newStepName: e.detail.value, newStepNameTrimmed: e.detail.value.trim().length > 0 })
	},

	onNewStepKindPick(e: WechatMiniprogram.BaseEvent<{ value: string | number }>) {
		this.setData({ newStepKindIndex: Number(e.detail.value) })
	},

	onNewStepDefaultInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const n = Number(e.detail.value)
		if (Number.isInteger(n) && n >= 0) this.setData({ newStepDefault: n })
	},

	onConfirmAddStep() {
		const practiceId = this.data.addStepPracticeId as PracticeId
		const name = this.data.newStepName.trim()
		const kind = this.data.stepMeasureOptions[this.data.newStepKindIndex]?.value ?? 'cycles'
		if (!practiceId || !name) return
		this.editCatalog((c) => addStep(c, practiceId, name, toNewMeasure(kind, this.data.newStepDefault)))
		this.setData({ addStepPracticeId: '', newStepName: '', newStepNameTrimmed: false })
	},

	onOpenAddPractice() {
		this.setData({
			showAddPractice: true,
			newPracticeGroupIndex: 0,
			newPracticeName: '',
			newPracticeKindIndex: 3,
			newPracticeDefault: 1,
			newPracticeFirstStepName: '',
			newPracticeFirstStepKindIndex: 0,
			newPracticeFirstStepDefault: 1,
		})
		this.refresh()
	},

	onCloseAddPractice() {
		this.setData({ showAddPractice: false })
	},

	onNewPracticeGroupPick(e: WechatMiniprogram.BaseEvent<{ value: string | number }>) {
		this.setData({ newPracticeGroupIndex: Number(e.detail.value) })
	},

	onNewPracticeNameInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ newPracticeName: e.detail.value })
		this.refresh()
	},

	onNewPracticeKindPick(e: WechatMiniprogram.BaseEvent<{ value: string | number }>) {
		this.setData({ newPracticeKindIndex: Number(e.detail.value) })
		this.refresh()
	},

	onNewPracticeDefaultInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const n = Number(e.detail.value)
		if (Number.isInteger(n) && n >= 0) this.setData({ newPracticeDefault: n })
	},

	onNewPracticeFirstStepNameInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ newPracticeFirstStepName: e.detail.value })
		this.refresh()
	},

	onNewPracticeFirstStepKindPick(e: WechatMiniprogram.BaseEvent<{ value: string | number }>) {
		this.setData({ newPracticeFirstStepKindIndex: Number(e.detail.value) })
	},

	onNewPracticeFirstStepDefaultInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		const n = Number(e.detail.value)
		if (Number.isInteger(n) && n >= 0) this.setData({ newPracticeFirstStepDefault: n })
	},

	onConfirmAddPractice() {
		const group = this.data.groupOptions[this.data.newPracticeGroupIndex]
		const kind = this.data.practiceMeasureOptions[this.data.newPracticeKindIndex]?.value ?? 'minutes'
		const stepKind = this.data.stepMeasureOptions[this.data.newPracticeFirstStepKindIndex]?.value ?? 'cycles'
		const name = this.data.newPracticeName.trim()
		if (!group || !name) return
		this.editCatalog(
			(c) =>
				addPractice(
					c,
					kind === 'steps'
						? {
								groupId: group.id,
								name,
								firstStep: { name: this.data.newPracticeFirstStepName.trim(), measure: toNewMeasure(stepKind, this.data.newPracticeFirstStepDefault) },
							}
						: { groupId: group.id, name, measure: toNewMeasure(kind, this.data.newPracticeDefault) },
				).catalog,
		)
		this.setData({ showAddPractice: false, newPracticeName: '', newPracticeFirstStepName: '' })
	},

	onDiscardCatalog() {
		this.allowedDraftTexts.clear()
		this.allowedErrors.clear()
		appStore.setCatalogDraft(null)
	},

	async onSaveCatalog() {
		const state = appStore.getState()
		const app = state.controller
		const draft = state.catalogDraft
		if (!app || !draft || draft.saving || this.allowedErrors.size > 0) return
		const submitted = { ...draft, saving: true }
		appStore.setCatalogDraft(submitted)
		try {
			await app.saveConfig({ ...app.config, catalog: draft.edited })
			this.allowedDraftTexts.clear()
			this.allowedErrors.clear()
			appStore.setCatalogDraft((d) => {
				if (d === submitted) return null
				return d && d.base === submitted.base ? { base: draft.edited, edited: d.edited } : d
			})
			appStore.showToast({ message: state.messages.settings.catalogSavedToast })
		} catch (err) {
			appStore.setCatalogDraft((d) => (d ? { base: d.base, edited: d.edited } : null))
			appStore.showToast({ message: state.messages.common.couldNotSave, detail: err instanceof Error ? err.message : String(err) })
		}
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},
})
