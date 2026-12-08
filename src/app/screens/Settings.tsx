import { useId, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react'
import { findPractice, pickablePractices } from '../../domain/catalog'
import { today } from '../../domain/entries'
import { newRoutineId } from '../../domain/ids'
import { canTurnBackOn, endRoutine, turnRoutineBackOn } from '../../domain/routines'
import type { Catalog, GroupDef, GroupId, LocalDate, MeasureDef, PracticeDef, PracticeId, Routine, StepDef, StepId, Unit } from '../../domain/types'
import {
	addPractice,
	addStep,
	canAddStep,
	catalogProblems,
	parseAllowed,
	updateGroup,
	updateMeasure,
	updatePractice,
	updateStep,
	type NewMeasure,
} from '../catalog-edit'
import { ScreenHeader, Section } from '../components'
import { formatDate, plural, UNIT_LABELS } from '../format'
import { useApp } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'
import { DeviceNameForm } from './NameDevice'

const UNITS = Object.keys(UNIT_LABELS) as Unit[]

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
	const toast = useToast()
	return (
		<div className="screen" data-testid="screen-settings">
			<ScreenHeader title="Settings" />
			<Section title="This device">
				<DeviceNameForm submitLabel="Rename" onSaved={() => toast({ message: 'Device renamed' })} />
				<p className="fine">The name labels every Revision this device writes. A rename keeps the device's id, so its earlier Entries stay its own. Neither travels in the Config.</p>
			</Section>
			<Routines />
			<CatalogEditor draftState={catalogDraft} />
		</div>
	)
}

// ---- Small labelled inputs ----

function TextField({ label, value, onChange, testId, placeholder }: { label: string; value: string; onChange: (v: string) => void; testId?: string; placeholder?: string }) {
	const id = useId()
	return (
		<div className="field">
			<label htmlFor={id} className="field-label">
				{label}
			</label>
			<input id={id} className="text-input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.currentTarget.value)} data-testid={testId} />
		</div>
	)
}

function NumberField({ label, value, onChange, min = 0, testId }: { label: string; value: number; onChange: (v: number) => void; min?: number; testId?: string }) {
	const id = useId()
	const [text, setText] = useState(String(value))
	// Follow the value when it changes from outside, such as Discard or a Config import.
	const [seen, setSeen] = useState(value)
	if (seen !== value) {
		setSeen(value)
		setText(String(value))
	}
	return (
		<div className="field field-number">
			<label htmlFor={id} className="field-label">
				{label}
			</label>
			<input
				id={id}
				className="text-input"
				type="number"
				inputMode="numeric"
				min={min}
				value={text}
				data-testid={testId}
				onChange={(e) => {
					const t = e.currentTarget.value
					setText(t)
					const n = Number(t)
					if (t !== '' && Number.isInteger(n) && n >= min) onChange(n)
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

function toDraft(r: Routine | null): RoutineDraft {
	const now = today()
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
	const toast = useToast()
	const { routines, catalog } = app.config
	const [editing, setEditing] = useState<string | 'new' | null>(null)
	const day = today(useNow())
	// Running Routines first, then ended ones, which stay listed so they can be turned back on.
	const running = routines.filter((r) => r.until === undefined)
	const ended = routines.filter((r) => r.until !== undefined)

	const save = async (next: readonly Routine[], done: string, detail?: string) => {
		await app.saveConfig({ ...app.config, routines: next })
		toast({ message: done, ...(detail ? { detail } : {}) })
		setEditing(null)
	}
	const upsert = (draft: RoutineDraft, existing: Routine | null) => {
		if (!draft.practiceId) return
		const routine: Routine = {
			id: existing?.id ?? newRoutineId(),
			practiceId: draft.practiceId,
			timesPerDay: draft.timesPerDay,
			since: draft.since,
			...(existing?.until !== undefined ? { until: existing.until } : {}),
			...(draft.mandala ? { mandala: { startDate: draft.mandalaStart, days: draft.mandalaDays } } : {}),
		}
		void save(existing ? routines.map((r) => (r.id === existing.id ? routine : r)) : [...routines, routine], existing ? 'Routine saved' : 'Routine added')
	}

	return (
		<Section
			title="Routines"
			aside={
				editing !== 'new' && (
					<button type="button" className="btn btn-small" onClick={() => setEditing('new')} data-testid="routine-add">
						Add Routine
					</button>
				)
			}
		>
			{editing === 'new' && <RoutineForm routine={null} catalog={catalog} onSave={(d) => upsert(d, null)} onCancel={() => setEditing(null)} />}
			{routines.length === 0 && editing !== 'new' && <p className="empty">A Routine is a commitment to do a Practice a number of times a day, such as Shambhavi twice a day.</p>}
			<ul className="settings-list">
				{[...running, ...ended].map((r) => {
					const practice = findPractice(catalog, r.practiceId)
					if (editing === r.id)
						return (
							<li key={r.id}>
								<RoutineForm routine={r} catalog={catalog} onSave={(d) => upsert(d, r)} onCancel={() => setEditing(null)} />
							</li>
						)
					const notStarted = r.since > day
					return (
						<li key={r.id} className={r.until === undefined ? 'settings-row' : 'settings-row inactive'} data-testid={r.until === undefined ? `routine-${r.practiceId}` : `routine-ended-${r.practiceId}`}>
							<div className="settings-row-text">
								<span className="settings-row-name">{practice?.name ?? r.practiceId}</span>
								<span className="settings-row-sub">
									{r.timesPerDay === 1 ? 'Once' : plural(r.timesPerDay, 'time')} a day since {formatDate(r.since)}
									{r.mandala && `, Mandala of ${r.mandala.days} days from ${formatDate(r.mandala.startDate)}`}
									{r.until !== undefined && (r.until > day ? `, ends ${formatDate(r.until)}` : `, ended ${formatDate(r.until)}`)}
								</span>
							</div>
							<div className="settings-row-actions">
								<button type="button" className="btn btn-small" onClick={() => setEditing(r.id)} data-testid={`routine-edit-${r.practiceId}`}>
									Edit
								</button>
								{r.until === undefined ? (
									<button
										type="button"
										className="btn btn-small"
										onClick={() => void save(endRoutine(routines, r.id, day), notStarted ? 'Routine removed' : 'Routine deactivated', notStarted ? undefined : 'It still counts today and every day before.')}
										data-testid={`routine-deactivate-${r.practiceId}`}
									>
										{notStarted ? 'Remove' : 'Deactivate'}
									</button>
								) : canTurnBackOn(routines, r.id, day) ? (
									<button
										type="button"
										className="btn btn-small"
										onClick={() => void save(turnRoutineBackOn(routines, r.id, day), 'Routine back on')}
										data-testid={`routine-turn-on-${r.practiceId}`}
									>
										Turn back on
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

function RoutineForm({ routine, catalog, onSave, onCancel }: { routine: Routine | null; catalog: Catalog; onSave: (d: RoutineDraft) => void; onCancel: () => void }) {
	const [d, setD] = useState<RoutineDraft>(() => toDraft(routine))
	const set = (patch: Partial<RoutineDraft>) => setD((x) => ({ ...x, ...patch }))
	const submit = (e: FormEvent) => {
		e.preventDefault()
		onSave(d)
	}
	return (
		<form className="sub-form" onSubmit={submit} data-testid="routine-form">
			<SelectField label="Practice" value={d.practiceId} onChange={(v) => set({ practiceId: v as PracticeId })} testId="routine-practice">
				<option value="" disabled>
					Choose a Practice
				</option>
				{pickablePractices(catalog, d.practiceId || undefined).map((p) => (
					<option key={p.id} value={p.id}>
						{p.name}
					</option>
				))}
			</SelectField>
			<div className="field-pair">
				<NumberField label="Times per day" value={d.timesPerDay} min={1} onChange={(v) => set({ timesPerDay: v })} testId="routine-times" />
				<DateField label="Since" value={d.since} max={routine?.until} onChange={(v) => set({ since: v })} testId="routine-since" />
			</div>
			<CheckField label="Keep a Mandala" checked={d.mandala} onChange={(v) => set({ mandala: v })} testId="routine-mandala" />
			{d.mandala && (
				<div className="field-pair">
					<DateField label="Mandala starts" value={d.mandalaStart} onChange={(v) => set({ mandalaStart: v })} testId="routine-mandala-start" />
					<NumberField label="Days" value={d.mandalaDays} min={1} onChange={(v) => set({ mandalaDays: v })} testId="routine-mandala-days" />
				</div>
			)}
			<div className="preview-actions">
				<button type="button" className="btn" onClick={onCancel}>
					Cancel
				</button>
				<button type="submit" className="btn btn-primary" disabled={!d.practiceId} data-testid="routine-save">
					{routine ? 'Save Routine' : 'Add Routine'}
				</button>
			</div>
		</form>
	)
}

// ---- Catalog ----

function CatalogEditor({ draftState: [draft, setDraft] }: { draftState: CatalogDraftState }) {
	const app = useApp()
	const toast = useToast()
	const dirty = draft !== null && draft.edited !== draft.base
	const catalog = dirty ? draft.edited : app.config.catalog
	// The Catalog changed under the draft, such as by a Config import on the Sync screen.
	const stale = dirty && draft.base !== app.config.catalog
	const problems = dirty ? catalogProblems(catalog) : []
	const saving = draft?.saving === true
	const edit = (fn: (c: Catalog) => Catalog) => setDraft((d) => ({ ...d, base: d?.base ?? app.config.catalog, edited: fn(d?.edited ?? app.config.catalog) }))

	const save = async () => {
		if (draft === null) return
		const submitted = { ...draft, saving: true }
		setDraft(submitted)
		try {
			await app.saveConfig({ ...app.config, catalog })
		} catch (error) {
			// Nothing was saved. Keep the draft, so Save Catalog can try again.
			setDraft((d) => d && { base: d.base, edited: d.edited })
			throw error
		}
		setDraft((d) => {
			if (d === submitted) return null
			// An edit made while the save was pending is a newer draft. Keep it, now based on the saved Catalog.
			return d && d.base === submitted.base ? { base: catalog, edited: d.edited } : d
		})
		toast({ message: 'Catalog saved' })
	}

	return (
		<Section title="Catalog">
			<p className="fine">Rename, hide, and set Defaults. Hidden items stay in your Log and come back when you show them.</p>
			{catalog.groups.map((g) => (
				<GroupEditor key={g.id} group={g} catalog={catalog} edit={edit} />
			))}
			<AddPracticeForm catalog={catalog} edit={edit} />
			{dirty && (
				<div className="save-bar" role="region" aria-label="Unsaved Catalog changes">
					{stale && (
						<p className="form-error" data-testid="catalog-stale">
							The Catalog on this device changed after you began these edits. Save Catalog replaces it with what you see here.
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
						<span className="save-bar-text">Unsaved changes</span>
						<button type="button" className="btn" disabled={saving} onClick={() => setDraft(null)} data-testid="catalog-discard">
							Discard
						</button>
						<button type="button" className="btn btn-primary" disabled={saving || problems.length > 0} onClick={() => void save()} data-testid="catalog-save">
							Save Catalog
						</button>
					</div>
				</div>
			)}
		</Section>
	)
}

type Edit = (fn: (c: Catalog) => Catalog) => void

function GroupEditor({ group, catalog, edit }: { group: GroupDef; catalog: Catalog; edit: Edit }) {
	const practices = catalog.practices.filter((p) => p.groupId === group.id)
	return (
		<div className={group.hidden ? 'cat-group is-hidden' : 'cat-group'} data-testid={`group-${group.id}`}>
			<div className="cat-row">
				<TextField label="Group name" value={group.name} onChange={(name) => edit((c) => updateGroup(c, group.id, { name }))} />
				<CheckField label="Hide" checked={Boolean(group.hidden)} onChange={(hidden) => edit((c) => updateGroup(c, group.id, { hidden }))} />
			</div>
			<ul className="cat-practices">
				{practices.map((p) => (
					<li key={p.id}>
						<PracticeEditor practice={p} edit={edit} />
					</li>
				))}
			</ul>
		</div>
	)
}

function PracticeEditor({ practice, edit }: { practice: PracticeDef; edit: Edit }) {
	return (
		<details className={practice.hidden ? 'cat-practice is-hidden' : 'cat-practice'} data-testid={`edit-practice-${practice.id}`}>
			<summary>
				<span>{practice.name || practice.id}</span>
				{practice.hidden && <span className="tag">Hidden</span>}
			</summary>
			<div className="cat-practice-body">
				<div className="cat-row">
					<TextField label="Practice name" value={practice.name} onChange={(name) => edit((c) => updatePractice(c, practice.id, { name }))} testId={`practice-name-${practice.id}`} />
					<CheckField label="Hide" checked={Boolean(practice.hidden)} onChange={(hidden) => edit((c) => updatePractice(c, practice.id, { hidden }))} />
				</div>
				{practice.measures.map((m) => (
					<MeasureEditor key={m.id} measure={m} practiceId={practice.id} stepId={undefined} edit={edit} />
				))}
				{practice.steps.length > 0 && (
					<ol className="cat-steps">
						{practice.steps.map((s) => (
							<li key={s.id}>
								<StepEditor step={s} practiceId={practice.id} edit={edit} />
							</li>
						))}
					</ol>
				)}
				{canAddStep(practice) && <AddStepForm practiceId={practice.id} edit={edit} />}
			</div>
		</details>
	)
}

function StepEditor({ step, practiceId, edit }: { step: StepDef; practiceId: PracticeId; edit: Edit }) {
	return (
		<div className={step.hidden ? 'cat-step is-hidden' : 'cat-step'}>
			<div className="cat-row">
				<TextField label="Step name" value={step.name} onChange={(name) => edit((c) => updateStep(c, practiceId, step.id, { name }))} />
				<CheckField label="Hide" checked={Boolean(step.hidden)} onChange={(hidden) => edit((c) => updateStep(c, practiceId, step.id, { hidden }))} />
			</div>
			{step.measures.map((m) => (
				<MeasureEditor key={m.id} measure={m} practiceId={practiceId} stepId={step.id} edit={edit} />
			))}
		</div>
	)
}

function MeasureEditor({ measure, practiceId, stepId, edit }: { measure: MeasureDef; practiceId: PracticeId; stepId: StepId | undefined; edit: Edit }) {
	const allowed = measure.kind === 'count' ? (measure.allowed ?? []).join(', ') : ''
	const [allowedText, setAllowedText] = useState(allowed)
	const [allowedError, setAllowedError] = useState<string | null>(null)
	// Follow the allowed values when they change from outside, such as Discard or a Config import.
	const [seenAllowed, setSeenAllowed] = useState(allowed)
	if (seenAllowed !== allowed) {
		setSeenAllowed(allowed)
		if (normalizeAllowed(allowedText) !== allowed) setAllowedText(allowed)
	}
	if (measure.kind === 'done')
		return (
			<div className="cat-measure">
				<CheckField label="Done by default" checked={measure.default === 1} onChange={(v) => edit((c) => updateMeasure(c, practiceId, stepId, measure.id, { default: v ? 1 : 0 }))} />
			</div>
		)
	return (
		<div className="cat-measure">
			<p className="cat-measure-unit">{UNIT_LABELS[measure.unit]}</p>
			<div className="field-pair">
				<NumberField label="Default" value={measure.default} onChange={(v) => edit((c) => updateMeasure(c, practiceId, stepId, measure.id, { default: v }))} />
				<div className="field">
					<AllowedInput
						text={allowedText}
						onChange={(text) => {
							setAllowedText(text)
							const parsed = parseAllowed(text)
							if (!parsed.ok) return setAllowedError(parsed.message)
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

function AllowedInput({ text, onChange }: { text: string; onChange: (t: string) => void }) {
	const id = useId()
	return (
		<>
			<label htmlFor={id} className="field-label">
				Allowed values
			</label>
			<input id={id} className="text-input" value={text} placeholder="any" inputMode="numeric" onChange={(e) => onChange(e.currentTarget.value)} />
		</>
	)
}

/** "Records" choice: a unit, done, or (for a new Practice) Steps. */
function MeasurePicker({ kind, setKind, allowSteps }: { kind: string; setKind: (k: string) => void; allowSteps: boolean }) {
	return (
		<SelectField label="Records" value={kind} onChange={setKind}>
			{UNITS.map((u) => (
				<option key={u} value={u}>
					{UNIT_LABELS[u]}
				</option>
			))}
			<option value="done">Done or not</option>
			{allowSteps && <option value="steps">Steps</option>}
		</SelectField>
	)
}

const toMeasure = (kind: string, def: number): NewMeasure => (kind === 'done' ? { kind: 'done' } : { kind: 'count', unit: kind as Unit, default: def })

function AddStepForm({ practiceId, edit }: { practiceId: PracticeId; edit: Edit }) {
	const [name, setName] = useState('')
	const [kind, setKind] = useState<string>('cycles')
	const [def, setDef] = useState(1)
	const [open, setOpen] = useState(false)
	if (!open)
		return (
			<button type="button" className="btn btn-small" onClick={() => setOpen(true)} data-testid={`add-step-${practiceId}`}>
				Add a Step
			</button>
		)
	return (
		<div className="sub-form">
			<TextField label="Step name" value={name} onChange={setName} testId="new-step-name" />
			<div className="field-pair">
				<MeasurePicker kind={kind} setKind={setKind} allowSteps={false} />
				{kind !== 'done' && <NumberField label="Default" value={def} onChange={setDef} />}
			</div>
			<div className="preview-actions">
				<button type="button" className="btn" onClick={() => setOpen(false)}>
					Cancel
				</button>
				<button
					type="button"
					className="btn btn-primary"
					disabled={!name.trim()}
					onClick={() => {
						edit((c) => addStep(c, practiceId, name, toMeasure(kind, def)))
						setName('')
						setOpen(false)
					}}
					data-testid="new-step-add"
				>
					Add Step
				</button>
			</div>
		</div>
	)
}

function AddPracticeForm({ catalog, edit }: { catalog: Catalog; edit: Edit }) {
	const [open, setOpen] = useState(false)
	const [groupId, setGroupId] = useState<GroupId | ''>(catalog.groups[0]?.id ?? '')
	const [name, setName] = useState('')
	const [kind, setKind] = useState<string>('minutes')
	const [def, setDef] = useState(1)
	const [stepName, setStepName] = useState('')
	const [stepKind, setStepKind] = useState<string>('cycles')
	const [stepDef, setStepDef] = useState(1)
	const ready = groupId !== '' && name.trim() !== '' && (kind !== 'steps' || stepName.trim() !== '')

	if (!open)
		return (
			<button type="button" className="btn" onClick={() => setOpen(true)} data-testid="catalog-practice-add">
				Add a Practice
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
			<SelectField label="Group" value={groupId} onChange={(v) => setGroupId(v as GroupId)}>
				{catalog.groups.map((g) => (
					<option key={g.id} value={g.id}>
						{g.name}
					</option>
				))}
			</SelectField>
			<TextField label="Practice name" value={name} onChange={setName} testId="new-practice-name" />
			<div className="field-pair">
				<MeasurePicker kind={kind} setKind={setKind} allowSteps />
				{kind !== 'done' && kind !== 'steps' && <NumberField label="Default" value={def} onChange={setDef} />}
			</div>
			{kind === 'steps' && (
				<>
					<TextField label="First Step name" value={stepName} onChange={setStepName} />
					<div className="field-pair">
						<MeasurePicker kind={stepKind} setKind={setStepKind} allowSteps={false} />
						{stepKind !== 'done' && <NumberField label="Default" value={stepDef} onChange={setStepDef} />}
					</div>
				</>
			)}
			<div className="preview-actions">
				<button type="button" className="btn" onClick={() => setOpen(false)}>
					Cancel
				</button>
				<button type="button" className="btn btn-primary" disabled={!ready} onClick={add} data-testid="new-practice-add">
					Add Practice
				</button>
			</div>
		</div>
	)
}
