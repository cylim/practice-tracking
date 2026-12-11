import { useEffect, useId, useRef, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react'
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
	type GroupDef,
	type GroupId,
	type LocalDate,
	type MeasureDef,
	type NewMeasure,
	type PracticeDef,
	type PracticeId,
	type Routine,
	type StepDef,
	type StepId,
	type Unit,
} from '@practice-tracking/core'
import { ContrastIcon, GlobeIcon, LanguageSwitch, ScreenHeader, Section, ThemeSwitch } from '../components'
import { useApp } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'
import { DeviceNameForm } from './NameDevice'

/**
 * Unsaved Catalog edits. `base` is the Catalog they started from. The App holds the draft
 * above the screens, so switching tabs keeps it.
 */
export interface CatalogDraft {
	readonly base: Catalog
	readonly edited: Catalog
	/** True while Save Catalog writes this draft. Save Catalog and Discard wait for it; edits do not. */
	readonly saving?: boolean
}

export type CatalogDraftState = readonly [CatalogDraft | null, Dispatch<SetStateAction<CatalogDraft | null>>]

export function Settings({ catalogDraft }: { catalogDraft: CatalogDraftState }) {
	const { messages } = useApp()
	const toast = useToast()
	return (
		<div className="screen" data-testid="screen-settings">
			<ScreenHeader title={messages.settings.title} />
			<div className="card prefs-card">
				<div className="pref-row">
					<div className="pref-head">
						<h2 className="pref-title">
							<span className="pref-icon" aria-hidden="true">
								<ContrastIcon size={14} />
							</span>
							<span>{messages.settings.appearanceSection}</span>
						</h2>
						<ThemeSwitch />
					</div>
					<p className="pref-desc">{messages.settings.appearanceDescription}</p>
				</div>
				<div className="pref-row">
					<div className="pref-head">
						<h2 className="pref-title">
							<span className="pref-icon" aria-hidden="true">
								<GlobeIcon size={14} />
							</span>
							<span>{messages.common.language}</span>
						</h2>
						<LanguageSwitch />
					</div>
					<p className="pref-desc">{messages.common.languageDescription}</p>
				</div>
			</div>
			<Section title={messages.settings.thisDeviceSection}>
				<div className="card">
					<DeviceNameForm submitLabel={messages.nameDevice.rename} onSaved={() => toast({ message: messages.nameDevice.renamedToast })} />
					<p className="fine">{messages.settings.deviceHint}</p>
				</div>
			</Section>
			<Routines />
			<CatalogEditor draftState={catalogDraft} />
		</div>
	)
}

// ---- Small labelled inputs ----

function TextField({
	label,
	value,
	onChange,
	testId,
	placeholder,
	action,
}: {
	label: string
	value: string
	onChange: (v: string) => void
	testId?: string
	placeholder?: string
	action?: ReactNode
}) {
	const id = useId()
	return (
		<div className="field">
			<div className="field-label-row">
				<label htmlFor={id} className="field-label">
					{label}
				</label>
				{action}
			</div>
			<input id={id} className="text-input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.currentTarget.value)} data-testid={testId} />
		</div>
	)
}

function NumberField({
	label,
	value,
	onChange,
	onValidityChange,
	min = 0,
	integerOnly = true,
	testId,
}: {
	label: string
	value: number
	onChange: (v: number) => void
	onValidityChange?: (valid: boolean) => void
	min?: number
	integerOnly?: boolean
	testId?: string
}) {
	const id = useId()
	const [text, setText] = useState(String(value))
	// Follow the value when it changes from outside, such as Discard or a Config import.
	const [seen, setSeen] = useState(value)
	if (seen !== value) {
		setSeen(value)
		setText(String(value))
	}
	const parsed = Number(text)
	const valid = text !== '' && Number.isFinite(parsed) && parsed >= min && (!integerOnly || Number.isInteger(parsed))
	const validityCb = useRef(onValidityChange)
	useEffect(() => {
		validityCb.current = onValidityChange
	})
	useEffect(() => {
		validityCb.current?.(valid)
	}, [valid])
	useEffect(() => {
		return () => validityCb.current?.(true)
	}, [])
	return (
		<div className="field field-number">
			<label htmlFor={id} className="field-label">
				{label}
			</label>
			<input
				id={id}
				className="text-input"
				type="number"
				inputMode={integerOnly ? 'numeric' : 'decimal'}
				step={integerOnly ? 1 : 'any'}
				min={min}
				value={text}
				aria-invalid={!valid || undefined}
				data-testid={testId}
				onChange={(e) => {
					const t = e.currentTarget.value
					setText(t)
					const n = Number(t)
					const ok = t !== '' && Number.isFinite(n) && n >= min && (!integerOnly || Number.isInteger(n))
					if (ok) onChange(n)
				}}
			/>
		</div>
	)
}

function DateField({ label, value, onChange, testId, max }: { label: string; value: string; onChange: (v: LocalDate) => void; testId?: string; max?: LocalDate }) {
	const id = useId()
	return (
		<div className="field">
			<label htmlFor={id} className="field-label">
				{label}
			</label>
			<input id={id} className="text-input" type="date" value={value} max={max} required onChange={(e) => e.currentTarget.value && onChange(e.currentTarget.value as LocalDate)} data-testid={testId} />
		</div>
	)
}

function CheckField({ label, checked, onChange, testId }: { label: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
	return (
		<label className="check-field">
			<input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} data-testid={testId} />
			<span>{label}</span>
		</label>
	)
}

function SelectField({ label, value, onChange, children, testId }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode; testId?: string }) {
	const id = useId()
	return (
		<div className="field">
			<label htmlFor={id} className="field-label">
				{label}
			</label>
			<select id={id} className="select" value={value} onChange={(e) => onChange(e.currentTarget.value)} data-testid={testId}>
				{children}
			</select>
		</div>
	)
}

// ---- Routines ----

interface RoutineDraft {
	practiceId: PracticeId | ''
	timesPerDay: number
	since: LocalDate
	mandala: boolean
	mandalaStart: LocalDate
	mandalaDays: number
}

function toDraft(r: Routine | null, now: LocalDate): RoutineDraft {
	return {
		practiceId: r?.practiceId ?? '',
		timesPerDay: r?.timesPerDay ?? 1,
		since: r?.since ?? now,
		mandala: Boolean(r?.mandala),
		mandalaStart: r?.mandala?.startDate ?? now,
		mandalaDays: r?.mandala?.days ?? 40,
	}
}

function Routines() {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const { routines, catalog } = app.config
	const [editing, setEditing] = useState<string | 'new' | null>(null)
	const [saving, setSaving] = useState(false)
	const day = today(useNow())
	// Running Routines first, then ended ones, which stay listed so they can be turned back on.
	const running = routines.filter((r) => r.until === undefined)
	const ended = routines.filter((r) => r.until !== undefined)

	const save = async (next: readonly Routine[], done: string, detail?: string) => {
		if (saving) return
		setSaving(true)
		try {
			await app.saveConfig({ ...app.config, routines: next })
			toast({ message: done, ...(detail ? { detail } : {}) })
			setEditing(null)
		} catch (error: unknown) {
			toast({ message: messages.common.couldNotSave, detail: error instanceof Error ? error.message : String(error) })
		} finally {
			setSaving(false)
		}
	}
	const upsert = (draft: RoutineDraft, existing: Routine | null) => {
		if (!draft.practiceId) return
		if (existing?.until !== undefined && draft.since > existing.until) return
		const routine: Routine = {
			id: existing?.id ?? newRoutineId(),
			practiceId: draft.practiceId,
			timesPerDay: draft.timesPerDay,
			since: draft.since,
			...(existing?.until !== undefined ? { until: existing.until } : {}),
			...(draft.mandala ? { mandala: { startDate: draft.mandalaStart, days: draft.mandalaDays } } : {}),
		}
		void save(
			existing ? routines.map((r) => (r.id === existing.id ? routine : r)) : [...routines, routine],
			existing ? messages.settings.routineSavedToast : messages.settings.routineAddedToast,
		)
	}

	return (
		<Section
			title={messages.settings.routinesSection}
			aside={
				editing !== 'new' && (
					<button type="button" className="btn btn-small" disabled={saving} onClick={() => setEditing('new')} data-testid="routine-add">
						{messages.settings.addRoutine}
					</button>
				)
			}
		>
			{editing === 'new' && <RoutineForm routine={null} catalog={catalog} day={day} saving={saving} onSave={(d) => upsert(d, null)} onCancel={() => setEditing(null)} />}
			{routines.length === 0 && editing !== 'new' && <p className="empty">{messages.settings.routinesEmpty}</p>}
			<ul className="settings-list">
				{[...running, ...ended].map((r) => {
					if (editing === r.id)
						return (
							<li key={r.id}>
								<RoutineForm routine={r} catalog={catalog} day={day} saving={saving} onSave={(d) => upsert(d, r)} onCancel={() => setEditing(null)} />
							</li>
						)
					const notStarted = r.since > day
					return (
						<li key={r.id} className={r.until === undefined ? 'settings-row' : 'settings-row inactive'} data-testid={r.until === undefined ? `routine-${r.practiceId}` : `routine-ended-${r.practiceId}`}>
							<div className="settings-row-text">
								<div className="settings-row-head">
									<span className="settings-row-name">{displayPracticeNameById(catalog, r.practiceId, locale)}</span>
									<span className={r.until === undefined ? 'tag' : 'tag tag-muted'}>
										{r.until === undefined ? messages.settings.activeTag : messages.settings.endedTag}
									</span>
								</div>
								<span className="settings-row-sub">
									{messages.settings.routineSummary({
										timesPerDay: r.timesPerDay,
										since: formatDate(r.since, locale),
										...(r.mandala ? { mandala: { days: r.mandala.days, startDate: formatDate(r.mandala.startDate, locale) } } : {}),
										...(r.until !== undefined ? { until: { date: formatDate(r.until, locale), future: r.until > day } } : {}),
									})}
								</span>
							</div>
							<div className="settings-row-actions">
								<button type="button" className="btn btn-small" disabled={saving} onClick={() => setEditing(r.id)} data-testid={`routine-edit-${r.practiceId}`}>
									{messages.common.edit}
								</button>
								{r.until === undefined ? (
									<button
										type="button"
										className="btn btn-small"
										disabled={saving}
										onClick={() =>
											void save(
												endRoutine(routines, r.id, day),
												notStarted ? messages.settings.routineRemovedToast : messages.settings.routineDeactivatedToast,
												notStarted ? undefined : messages.settings.routineDeactivatedDetail,
											)
										}
										data-testid={`routine-deactivate-${r.practiceId}`}
									>
										{notStarted ? messages.common.remove : messages.settings.deactivate}
									</button>
								) : canTurnBackOn(routines, r.id, day) ? (
									<button
										type="button"
										className="btn btn-small"
										disabled={saving}
										onClick={() => void save(turnRoutineBackOn(routines, r.id, day), messages.settings.routineBackOnToast)}
										data-testid={`routine-turn-on-${r.practiceId}`}
									>
										{messages.settings.turnBackOn}
									</button>
								) : null}
							</div>
						</li>
					)
				})}
			</ul>
		</Section>
	)
}

function RoutineForm({
	routine,
	catalog,
	day,
	saving,
	onSave,
	onCancel,
}: {
	routine: Routine | null
	catalog: Catalog
	day: LocalDate
	saving: boolean
	onSave: (d: RoutineDraft) => void
	onCancel: () => void
}) {
	const { locale, messages } = useApp()
	const [d, setD] = useState<RoutineDraft>(() => toDraft(routine, day))
	const [timesValid, setTimesValid] = useState(true)
	const [daysValid, setDaysValid] = useState(true)
	const set = (patch: Partial<RoutineDraft>) => setD((x) => ({ ...x, ...patch }))
	const canSubmit = Boolean(d.practiceId) && timesValid && (!d.mandala || daysValid) && !saving
	const submit = (e: FormEvent) => {
		e.preventDefault()
		if (!canSubmit) return
		onSave(d)
	}
	return (
		<form className="sub-form" onSubmit={submit} data-testid="routine-form">
			<SelectField label={messages.entryForm.practiceLabel} value={d.practiceId} onChange={(v) => set({ practiceId: v as PracticeId })} testId="routine-practice">
				<option value="" disabled>
					{messages.settings.choosePractice}
				</option>
				{pickablePractices(catalog, d.practiceId || undefined).map((p) => (
					<option key={p.id} value={p.id}>
						{displayPracticeName(p, locale)}
					</option>
				))}
			</SelectField>
			<div className="field-pair">
				<NumberField label={messages.settings.timesPerDayLabel} value={d.timesPerDay} min={1} onChange={(v) => set({ timesPerDay: v })} onValidityChange={setTimesValid} testId="routine-times" />
				<DateField label={messages.settings.sinceLabel} value={d.since} max={routine?.until} onChange={(v) => set({ since: v })} testId="routine-since" />
			</div>
			<CheckField
				label={messages.settings.keepMandalaLabel}
				checked={d.mandala}
				onChange={(v) => {
					set({ mandala: v })
					if (!v) setDaysValid(true)
				}}
				testId="routine-mandala"
			/>
			{d.mandala && (
				<div className="field-pair">
					<DateField label={messages.settings.mandalaStartsLabel} value={d.mandalaStart} onChange={(v) => set({ mandalaStart: v })} testId="routine-mandala-start" />
					<NumberField label={messages.settings.daysLabel} value={d.mandalaDays} min={1} onChange={(v) => set({ mandalaDays: v })} onValidityChange={setDaysValid} testId="routine-mandala-days" />
				</div>
			)}
			<div className="preview-actions">
				<button type="button" className="btn" disabled={saving} onClick={onCancel}>
					{messages.common.cancel}
				</button>
				<button type="submit" className="btn btn-primary" disabled={!canSubmit} data-testid="routine-save">
					{routine ? messages.settings.saveRoutine : messages.settings.addRoutine}
				</button>
			</div>
		</form>
	)
}

// ---- Catalog ----

function CatalogEditor({ draftState: [draft, setDraft] }: { draftState: CatalogDraftState }) {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const [invalidFields, setInvalidFields] = useState<ReadonlySet<string>>(() => new Set())
	const [discardSeq, setDiscardSeq] = useState(0)
	const dirty = draft !== null && draft.edited !== draft.base
	const catalog = dirty ? draft.edited : app.config.catalog
	// The Catalog changed under the draft, such as by a Config import on the Sync screen.
	const stale = dirty && draft.base !== app.config.catalog
	const problems = dirty ? catalogProblems(catalog, locale) : []
	const saving = draft?.saving === true
	const edit = (fn: (c: Catalog) => Catalog) => setDraft((d) => ({ ...d, base: d?.base ?? app.config.catalog, edited: fn(d?.edited ?? app.config.catalog) }))
	const markFieldValid = (fieldKey: string, valid: boolean) => {
		setInvalidFields((prev) => {
			if (valid) {
				if (!prev.has(fieldKey)) return prev
				const next = new Set(prev)
				next.delete(fieldKey)
				return next
			}
			if (prev.has(fieldKey)) return prev
			const next = new Set(prev)
			next.add(fieldKey)
			return next
		})
	}

	const save = async () => {
		if (draft === null || invalidFields.size > 0) return
		const submitted = { ...draft, saving: true }
		setDraft(submitted)
		try {
			await app.saveConfig({ ...app.config, catalog })
		} catch (error: unknown) {
			// Nothing was saved. Keep the draft, so Save Catalog can try again.
			setDraft((d) => d && { base: d.base, edited: d.edited })
			toast({ message: messages.common.couldNotSave, detail: error instanceof Error ? error.message : String(error) })
			return
		}
		setDraft((d) => {
			if (d === submitted) return null
			// An edit made while the save was pending is a newer draft. Keep it, now based on the saved Catalog.
			return d && d.base === submitted.base ? { base: catalog, edited: d.edited } : d
		})
		toast({ message: messages.settings.catalogSavedToast })
	}

	return (
		<Section title={messages.settings.catalogSection}>
			<p className="fine">{messages.settings.catalogHint}</p>
			{catalog.groups.map((g) => (
				<GroupEditor key={`${g.id}:${discardSeq}`} group={g} catalog={catalog} edit={edit} markFieldValid={markFieldValid} />
			))}
			<AddPracticeForm catalog={catalog} edit={edit} />
			{dirty && (
				<div className="save-bar" role="region" aria-label={messages.settings.unsavedChangesRegion}>
					{stale && (
						<p className="form-error" data-testid="catalog-stale">
							{messages.settings.catalogStaleWarning}
						</p>
					)}
					{problems.length > 0 && (
						<ul className="line-list error-list">
							{problems.map((p) => (
								<li key={p}>{p}</li>
							))}
						</ul>
					)}
					<div className="save-bar-row">
						<span className="save-bar-text">{messages.settings.unsavedChanges}</span>
						<button
							type="button"
							className="btn"
							disabled={saving}
							onClick={() => {
								setInvalidFields(new Set())
								setDiscardSeq((n) => n + 1)
								setDraft(null)
							}}
							data-testid="catalog-discard"
						>
							{messages.settings.discard}
						</button>
						<button type="button" className="btn btn-primary" disabled={saving || problems.length > 0 || invalidFields.size > 0} onClick={() => void save()} data-testid="catalog-save">
							{messages.settings.saveCatalog}
						</button>
					</div>
				</div>
			)}
		</Section>
	)
}

type Edit = (fn: (c: Catalog) => Catalog) => void
type MarkFieldValid = (fieldKey: string, valid: boolean) => void

function GroupEditor({ group, catalog, edit, markFieldValid }: { group: GroupDef; catalog: Catalog; edit: Edit; markFieldValid: MarkFieldValid }) {
	const { locale, messages } = useApp()
	const practices = catalog.practices.filter((p) => p.groupId === group.id)
	const defaultName = seedGroupDefaultName(group.id, 'en')
	return (
		<div className={group.hidden ? 'cat-group is-hidden' : 'cat-group'} data-testid={`group-${group.id}`}>
			<div className="cat-row">
				<TextField
					label={messages.settings.groupNameLabel}
					value={displayGroupName(group, locale)}
					onChange={(name) => edit((c) => updateGroup(c, group.id, { name }))}
					action={
						isCustomizedSeedGroup(group) && defaultName ? (
							<button
								type="button"
								className="text-action"
								onClick={() => edit((c) => updateGroup(c, group.id, { name: defaultName }))}
								data-testid={`group-reset-${group.id}`}
							>
								{messages.settings.resetDefaultName}
							</button>
						) : undefined
					}
				/>
				<CheckField label={messages.settings.hideLabel} checked={Boolean(group.hidden)} onChange={(hidden) => edit((c) => updateGroup(c, group.id, { hidden }))} />
			</div>
			<ul className="cat-practices">
				{practices.map((p) => (
					<li key={p.id}>
						<PracticeEditor practice={p} edit={edit} markFieldValid={markFieldValid} />
					</li>
				))}
			</ul>
		</div>
	)
}

function PracticeEditor({ practice, edit, markFieldValid }: { practice: PracticeDef; edit: Edit; markFieldValid: MarkFieldValid }) {
	const { locale, messages } = useApp()
	const shownName = displayPracticeName(practice, locale)
	const defaultName = seedPracticeDefaultName(practice.id, 'en')
	return (
		<details className={practice.hidden ? 'cat-practice is-hidden' : 'cat-practice'} data-testid={`edit-practice-${practice.id}`}>
			<summary>
				<span>{shownName || practice.id}</span>
				{practice.hidden && <span className="tag tag-muted">{messages.common.hiddenTag}</span>}
				<span className="cat-practice-meta">{practiceDefaultSummary(practice, locale)}</span>
			</summary>
			<div className="cat-practice-body">
				<div className="cat-row">
					<TextField
						label={messages.settings.practiceNameLabel}
						value={shownName}
						onChange={(name) => edit((c) => updatePractice(c, practice.id, { name }))}
						testId={`practice-name-${practice.id}`}
						action={
							isCustomizedSeedPractice(practice) && defaultName ? (
								<button
									type="button"
									className="text-action"
									onClick={() => edit((c) => updatePractice(c, practice.id, { name: defaultName }))}
									data-testid={`practice-reset-${practice.id}`}
								>
									{messages.settings.resetDefaultName}
								</button>
							) : undefined
						}
					/>
					<CheckField label={messages.settings.hideLabel} checked={Boolean(practice.hidden)} onChange={(hidden) => edit((c) => updatePractice(c, practice.id, { hidden }))} />
				</div>
				{practice.measures.map((m) => (
					<MeasureEditor key={m.id} measure={m} practiceId={practice.id} stepId={undefined} edit={edit} markFieldValid={markFieldValid} />
				))}
				{practice.steps.length > 0 && (
					<ol className="cat-steps">
						{practice.steps.map((s) => (
							<li key={s.id}>
								<StepEditor step={s} practiceId={practice.id} edit={edit} markFieldValid={markFieldValid} />
							</li>
						))}
					</ol>
				)}
				{canAddStep(practice) && <AddStepForm practiceId={practice.id} edit={edit} />}
			</div>
		</details>
	)
}

function StepEditor({ step, practiceId, edit, markFieldValid }: { step: StepDef; practiceId: PracticeId; edit: Edit; markFieldValid: MarkFieldValid }) {
	const { locale, messages } = useApp()
	const defaultName = seedStepDefaultName(practiceId, step.id, 'en')
	return (
		<div className={step.hidden ? 'cat-step is-hidden' : 'cat-step'}>
			<div className="cat-row">
				<TextField
					label={messages.settings.stepNameLabel}
					value={displayStepName(practiceId, step, locale)}
					onChange={(name) => edit((c) => updateStep(c, practiceId, step.id, { name }))}
					action={
						isCustomizedSeedStep(practiceId, step) && defaultName ? (
							<button
								type="button"
								className="text-action"
								onClick={() => edit((c) => updateStep(c, practiceId, step.id, { name: defaultName }))}
								data-testid={`step-reset-${practiceId}-${step.id}`}
							>
								{messages.settings.resetDefaultName}
							</button>
						) : undefined
					}
				/>
				<CheckField label={messages.settings.hideLabel} checked={Boolean(step.hidden)} onChange={(hidden) => edit((c) => updateStep(c, practiceId, step.id, { hidden }))} />
			</div>
			{step.measures.map((m) => (
				<MeasureEditor key={m.id} measure={m} practiceId={practiceId} stepId={step.id} edit={edit} markFieldValid={markFieldValid} />
			))}
		</div>
	)
}

function MeasureEditor({
	measure,
	practiceId,
	stepId,
	edit,
	markFieldValid,
}: {
	measure: MeasureDef
	practiceId: PracticeId
	stepId: StepId | undefined
	edit: Edit
	markFieldValid: MarkFieldValid
}) {
	const { locale, messages } = useApp()
	const fieldPrefix = `${practiceId}/${stepId ?? ''}/${measure.id}`
	const allowed = measure.kind === 'count' ? (measure.allowed ?? []).join(', ') : ''
	const [allowedText, setAllowedText] = useState(allowed)
	const [allowedError, setAllowedError] = useState<string | null>(null)
	// Follow the allowed values when they change from outside, such as Discard or a Config import.
	const [seenAllowed, setSeenAllowed] = useState(allowed)
	if (seenAllowed !== allowed) {
		setSeenAllowed(allowed)
		if (normalizeAllowed(allowedText) !== allowed) {
			setAllowedText(allowed)
			setAllowedError(null)
		}
	}
	const allowedFieldKey = `${fieldPrefix}:allowed`
	const allowedValid = allowedError === null
	const markCb = useRef(markFieldValid)
	useEffect(() => {
		markCb.current = markFieldValid
	})
	useEffect(() => {
		markCb.current(allowedFieldKey, allowedValid)
	}, [allowedFieldKey, allowedValid])
	useEffect(() => {
		return () => markCb.current(allowedFieldKey, true)
	}, [allowedFieldKey])
	if (measure.kind === 'done')
		return (
			<div className="cat-measure">
				<CheckField
					label={messages.settings.doneByDefaultLabel}
					checked={measure.default === 1}
					onChange={(v) => edit((c) => updateMeasure(c, practiceId, stepId, measure.id, { default: v ? 1 : 0 }))}
				/>
			</div>
		)
	return (
		<div className="cat-measure">
			<p className="cat-measure-unit">{unitLabel(measure.unit, locale)}</p>
			<div className="field-pair">
				<NumberField
					label={messages.settings.defaultLabel}
					value={measure.default}
					integerOnly={false}
					onChange={(v) => edit((c) => updateMeasure(c, practiceId, stepId, measure.id, { default: v }))}
					onValidityChange={(valid) => markFieldValid(`${fieldPrefix}:default`, valid)}
				/>
				<div className="field">
					<AllowedInput
						text={allowedText}
						invalid={allowedError !== null}
						onChange={(text) => {
							setAllowedText(text)
							const parsed = parseAllowed(text, locale)
							if (!parsed.ok) {
								setAllowedError(parsed.message)
								return
							}
							setAllowedError(null)
							edit((c) => updateMeasure(c, practiceId, stepId, measure.id, { allowed: parsed.allowed }))
						}}
					/>
					{allowedError && <p className="form-error">{allowedError}</p>}
				</div>
			</div>
		</div>
	)
}

/** The allowed values as the Catalog would store them, or null when the text does not parse. */
function normalizeAllowed(text: string): string | null {
	const parsed = parseAllowed(text)
	return parsed.ok ? (parsed.allowed ?? []).join(', ') : null
}

function AllowedInput({ text, invalid, onChange }: { text: string; invalid?: boolean; onChange: (t: string) => void }) {
	const id = useId()
	const { messages } = useApp()
	return (
		<>
			<label htmlFor={id} className="field-label">
				{messages.settings.allowedValuesLabel}
			</label>
			<input
				id={id}
				className="text-input"
				value={text}
				placeholder={messages.common.anyPlaceholder}
				inputMode="text"
				aria-invalid={invalid || undefined}
				onChange={(e) => onChange(e.currentTarget.value)}
			/>
		</>
	)
}

/** "Records" choice: a unit, done, or (for a new Practice) Steps. */
function MeasurePicker({ kind, setKind, allowSteps }: { kind: string; setKind: (k: string) => void; allowSteps: boolean }) {
	const { locale, messages } = useApp()
	return (
		<SelectField label={messages.settings.recordsLabel} value={kind} onChange={setKind}>
			{ALL_UNITS.map((u) => (
				<option key={u} value={u}>
					{unitLabel(u, locale)}
				</option>
			))}
			<option value="done">{messages.settings.doneOrNotOption}</option>
			{allowSteps && <option value="steps">{messages.settings.stepsOption}</option>}
		</SelectField>
	)
}

const toMeasure = (kind: string, def: number): NewMeasure => (kind === 'done' ? { kind: 'done' } : { kind: 'count', unit: kind as Unit, default: def })

function AddStepForm({ practiceId, edit }: { practiceId: PracticeId; edit: Edit }) {
	const { messages } = useApp()
	const [name, setName] = useState('')
	const [kind, setKind] = useState<string>('cycles')
	const [def, setDef] = useState(1)
	const [defValid, setDefValid] = useState(true)
	const [open, setOpen] = useState(false)
	if (!open)
		return (
			<button type="button" className="btn btn-small" onClick={() => setOpen(true)} data-testid={`add-step-${practiceId}`}>
				{messages.settings.addAStep}
			</button>
		)
	return (
		<div className="sub-form">
			<TextField label={messages.settings.stepNameLabel} value={name} onChange={setName} testId="new-step-name" />
			<div className="field-pair">
				<MeasurePicker kind={kind} setKind={setKind} allowSteps={false} />
				{kind !== 'done' && <NumberField label={messages.settings.defaultLabel} value={def} integerOnly={false} onChange={setDef} onValidityChange={setDefValid} />}
			</div>
			<div className="preview-actions">
				<button type="button" className="btn" onClick={() => setOpen(false)}>
					{messages.common.cancel}
				</button>
				<button
					type="button"
					className="btn btn-primary"
					disabled={!name.trim() || (kind !== 'done' && !defValid)}
					onClick={() => {
						edit((c) => addStep(c, practiceId, name, toMeasure(kind, def)))
						setName('')
						setDefValid(true)
						setOpen(false)
					}}
					data-testid="new-step-add"
				>
					{messages.settings.addStep}
				</button>
			</div>
		</div>
	)
}

function AddPracticeForm({ catalog, edit }: { catalog: Catalog; edit: Edit }) {
	const { locale, messages } = useApp()
	const [open, setOpen] = useState(false)
	const [groupId, setGroupId] = useState<GroupId | ''>(catalog.groups[0]?.id ?? '')
	const [name, setName] = useState('')
	const [kind, setKind] = useState<string>('minutes')
	const [def, setDef] = useState(1)
	const [defValid, setDefValid] = useState(true)
	const [stepName, setStepName] = useState('')
	const [stepKind, setStepKind] = useState<string>('cycles')
	const [stepDef, setStepDef] = useState(1)
	const [stepDefValid, setStepDefValid] = useState(true)
	const ready =
		groupId !== '' &&
		name.trim() !== '' &&
		(kind === 'done' || kind === 'steps' || defValid) &&
		(kind !== 'steps' || (stepName.trim() !== '' && (stepKind === 'done' || stepDefValid)))

	if (!open)
		return (
			<button type="button" className="btn" onClick={() => setOpen(true)} data-testid="catalog-practice-add">
				{messages.settings.addAPractice}
			</button>
		)
	const add = () => {
		if (!ready || groupId === '') return
		edit(
			(c) =>
				addPractice(
					c,
					kind === 'steps'
						? { groupId, name, firstStep: { name: stepName, measure: toMeasure(stepKind, stepDef) } }
						: { groupId, name, measure: toMeasure(kind, def) },
				).catalog,
		)
		setName('')
		setStepName('')
		setOpen(false)
	}
	return (
		<div className="sub-form" data-testid="catalog-practice-add-form">
			<SelectField label={messages.settings.groupLabel} value={groupId} onChange={(v) => setGroupId(v as GroupId)}>
				{catalog.groups.map((g) => (
					<option key={g.id} value={g.id}>
						{displayGroupName(g, locale)}
					</option>
				))}
			</SelectField>
			<TextField label={messages.settings.practiceNameLabel} value={name} onChange={setName} testId="new-practice-name" />
			<div className="field-pair">
				<MeasurePicker kind={kind} setKind={setKind} allowSteps />
				{kind !== 'done' && kind !== 'steps' && <NumberField label={messages.settings.defaultLabel} value={def} integerOnly={false} onChange={setDef} onValidityChange={setDefValid} />}
			</div>
			{kind === 'steps' && (
				<>
					<TextField label={messages.settings.firstStepNameLabel} value={stepName} onChange={setStepName} />
					<div className="field-pair">
						<MeasurePicker kind={stepKind} setKind={setStepKind} allowSteps={false} />
						{stepKind !== 'done' && <NumberField label={messages.settings.defaultLabel} value={stepDef} integerOnly={false} onChange={setStepDef} onValidityChange={setStepDefValid} />}
					</div>
				</>
			)}
			<div className="preview-actions">
				<button type="button" className="btn" onClick={() => setOpen(false)}>
					{messages.common.cancel}
				</button>
				<button type="button" className="btn btn-primary" disabled={!ready} onClick={add} data-testid="new-practice-add">
					{messages.settings.addPractice}
				</button>
			</div>
		</div>
	)
}
