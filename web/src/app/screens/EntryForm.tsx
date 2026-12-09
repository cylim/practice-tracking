import { Fragment, useId, useState, type FormEvent } from 'react'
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
	fromInputValue,
	measureKey,
	pickablePractices,
	summarizeEntry,
	toInputValue,
	toLocalDateTime,
	unitLabel,
	warmupWarning,
	type Entry,
	type EntryDraft,
	type LocalDateTime,
	type MeasureDef,
	type MeasureKey,
	type PracticeDef,
	type PracticeId,
	type StepId,
} from '@practice-tracking/core'
import { Choice, DoneCheck, Stepper, WarningNote } from '../components'
import { goBack, type Route } from '../route'
import { useApp } from '../state'
import { useToast } from '../toast'

type FormRoute = Extract<Route, { screen: 'new-entry' | 'edit-entry' }>

export function EntryForm({ route }: { route: FormRoute }) {
	const { config, currentEntries, messages } = useApp()
	const entry = route.screen === 'edit-entry' ? currentEntries.find((e) => e.entryId === route.entryId) : undefined
	const practiceId = route.screen === 'edit-entry' ? entry?.practiceId : route.practiceId
	const practice = practiceId ? findPractice(config.catalog, practiceId) : undefined

	if (route.screen === 'edit-entry' && !entry) return <Missing text={messages.entryForm.missingEntry} />
	if (!practice && entry) return <UnknownPracticeEntry entry={entry} />
	if (!practice) return <Missing text={messages.entryForm.missingPractice} />
	return <EntryFormBody key={route.screen === 'edit-entry' ? route.entryId : route.practiceId} entry={entry} initialPractice={practice} />
}

function Missing({ text }: { text: string }) {
	const { messages } = useApp()
	return (
		<div className="screen form-screen">
			<FormTop title={messages.entryForm.entryTitle} />
			<p className="empty">{text}</p>
		</div>
	)
}

/**
 * An Entry whose Practice this device's Catalog lacks, such as one logged on a device that
 * added the Practice before its Config came here. The Entry can be read and deleted, not edited.
 */
function UnknownPracticeEntry({ entry }: { entry: Entry }) {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const [saving, setSaving] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const remove = async () => {
		setSaving(true)
		try {
			await app.deleteEntry(entry.entryId)
			toast({
				message: messages.entryForm.deletedToast(entry.practiceId),
				action: { label: messages.common.undo, run: () => app.restoreRevision(entry.entryId, entry.revisionId) },
			})
			goBack()
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err))
			setSaving(false)
		}
	}
	return (
		<div className="screen form-screen" data-testid="screen-entry">
			<FormTop title={messages.entryForm.entryTitle} />
			<div className="form-fields">
				<p className="empty" data-testid="unknown-practice">
					{messages.entryForm.unknownPracticeNotice(entry.practiceId)}
				</p>
				<p className="entry-summary">{formatDateTime(entry.performedAt, locale)}</p>
				<p className="entry-summary" data-testid="unknown-practice-values">
					{summarizeEntry(app.config.catalog, entry.practiceId, entry.values, locale)}
				</p>
				{entry.note && <p className="entry-note">{entry.note}</p>}
				{error && (
					<p className="form-error" role="alert">
						{error}
					</p>
				)}
			</div>
			<div className="action-bar">
				<button type="button" className="btn btn-danger" disabled={saving} onClick={() => void remove()} data-testid="form-delete">
					{messages.common.delete}
				</button>
			</div>
		</div>
	)
}

function FormTop({ title }: { title: string }) {
	const { messages } = useApp()
	return (
		<header className="form-top">
			<button type="button" className="back-btn" onClick={goBack} data-testid="form-back">
				<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
					<path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
				</svg>
				{messages.common.back}
			</button>
			<h1 className="form-title">{title}</h1>
		</header>
	)
}

function EntryFormBody({ entry, initialPractice }: { entry: Entry | undefined; initialPractice: PracticeDef }) {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const { catalog } = app.config
	const ids = { practice: useId(), when: useId(), note: useId() }
	const [originalTime] = useState<LocalDateTime>(() => entry?.performedAt ?? toLocalDateTime(new Date()))
	const [practiceId, setPracticeId] = useState<PracticeId>(initialPractice.id)
	const [when, setWhen] = useState(toInputValue(originalTime))
	const [values, setValues] = useState<Record<MeasureKey, number>>(() => ({ ...(entry?.values ?? defaultValues(initialPractice)) }))
	const [note, setNote] = useState(entry?.note ?? '')
	const [saving, setSaving] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const practice = findPractice(catalog, practiceId) ?? initialPractice
	const practiceName = displayPracticeName(practice, locale)
	const performedAt = when === toInputValue(originalTime) ? originalTime : fromInputValue(when)
	const draft: EntryDraft | null = performedAt ? { practiceId, performedAt, values, note: note.trim() } : null
	const others = entry ? app.currentEntries.filter((e) => e.entryId !== entry.entryId) : app.currentEntries
	const warning = draft ? warmupWarning(draft, others, locale) : null
	const minutes = entryMinutes({ practiceId, values }, catalog)

	const setValue = (key: MeasureKey, value: number | undefined) =>
		setValues((v) => {
			const next = { ...v }
			if (value === undefined) delete next[key]
			else next[key] = value
			return next
		})

	const changePractice = (id: PracticeId) => {
		const next = findPractice(catalog, id)
		if (!next) return
		setPracticeId(id)
		setValues(defaultValues(next))
	}

	const save = async (e: FormEvent) => {
		e.preventDefault()
		if (!draft) return setError(messages.entryForm.invalidDateError)
		setSaving(true)
		setError(null)
		try {
			if (entry) {
				await app.editEntry(entry.entryId, draft)
				toast({ message: messages.entryForm.savedToast(practiceName) })
			} else {
				const revision = await app.logEntry(draft)
				toast({
					message: messages.entryForm.loggedToast(practiceName),
					...(warning ? { detail: warning } : {}),
					action: { label: messages.common.undo, run: () => app.deleteEntry(revision.entryId) },
				})
			}
			goBack()
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err))
			setSaving(false)
		}
	}

	const remove = async () => {
		if (!entry) return
		setSaving(true)
		try {
			await app.deleteEntry(entry.entryId)
			toast({
				message: messages.entryForm.deletedToast(practiceName),
				action: { label: messages.common.undo, run: () => app.restoreRevision(entry.entryId, entry.revisionId) },
			})
			goBack()
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err))
			setSaving(false)
		}
	}

	const control = (m: MeasureDef, stepId: StepId | undefined, label: string) => {
		const key = measureKey(practice.id, m.id, stepId)
		const testId = `measure-${key}`
		if (m.kind === 'done') return <DoneCheck key={key} label={label} value={values[key]} onChange={(v) => setValue(key, v)} testId={testId} />
		if (m.allowed && m.allowed.length > 0) {
			// A value saved before the allowed values changed stays shown and chosen until the Practitioner picks another.
			const value = values[key]
			const outside = value !== undefined && !m.allowed.includes(value)
			const options = outside ? [...m.allowed, value].sort((a, b) => a - b) : m.allowed
			return (
				<Fragment key={key}>
					<Choice label={label} options={options} value={value} onChange={(v) => setValue(key, v)} testId={testId} />
					{outside && (
						<p className="hint" data-testid={`${testId}-outside`}>
							{messages.entryForm.outsideAllowedHint(value, m.allowed)}
						</p>
					)}
				</Fragment>
			)
		}
		return <Stepper key={key} label={label} value={values[key]} onChange={(v) => setValue(key, v)} testId={testId} />
	}
	const measureName = (m: MeasureDef) => (m.kind === 'done' ? messages.common.done : unitLabel(m.unit, locale))
	const visibleSteps = practice.steps.filter((s) => !s.hidden)
	const choosable = pickablePractices(catalog, practiceId)

	return (
		<form className="screen form-screen" onSubmit={save} data-testid="screen-entry">
			<FormTop title={entry ? messages.entryForm.editEntryTitle : messages.entryForm.newEntryTitle} />

			<div className="form-fields">
				<div className="field">
					<label htmlFor={ids.practice} className="field-label">
						{messages.entryForm.practiceLabel}
					</label>
					<select id={ids.practice} className="select" value={practiceId} onChange={(e) => changePractice(e.currentTarget.value as PracticeId)} data-testid="practice-select">
						{catalog.groups.map((g) => {
							const items = choosable.filter((p) => p.groupId === g.id)
							if (items.length === 0) return null
							return (
								<optgroup key={g.id} label={displayGroupName(g, locale)}>
									{items.map((p) => (
										<option key={p.id} value={p.id}>
											{displayPracticeName(p, locale)}
										</option>
									))}
								</optgroup>
							)
						})}
					</select>
				</div>

				<div className="field">
					<label htmlFor={ids.when} className="field-label">
						{messages.entryForm.doneAtLabel}
					</label>
					<input id={ids.when} className="text-input" type="datetime-local" value={when} onChange={(e) => setWhen(e.currentTarget.value)} required data-testid="performed-at" />
				</div>

				{practice.measures.length > 0 && <div className="measures">{practice.measures.map((m) => control(m, undefined, measureName(m)))}</div>}

				{visibleSteps.length > 0 && (
					<ol className="steps">
						{visibleSteps.map((s, i) => {
							const hint = displayStepHint(practice.id, s, locale)
							return (
								<li key={s.id} className="step">
									<fieldset>
										<legend className="step-head">
											<span className="step-num" aria-hidden="true">
												{i + 1}
											</span>
											<span className="step-name">{displayStepName(practice.id, s, locale)}</span>
										</legend>
										{hint && <p className="hint">{hint}</p>}
										{s.measures.map((m) => control(m, s.id, measureName(m)))}
									</fieldset>
								</li>
							)
						})}
					</ol>
				)}

				{minutes !== null && <p className="total-time">{messages.entryForm.totalLabel(formatMinutes(minutes, locale))}</p>}

				{warning && <WarningNote testId="warmup-warning">{warning}</WarningNote>}

				<div className="field">
					<label htmlFor={ids.note} className="field-label">
						{messages.entryForm.noteLabel}
					</label>
					<textarea id={ids.note} className="text-input textarea" rows={2} value={note} onChange={(e) => setNote(e.currentTarget.value)} data-testid="note" />
				</div>

				{error && (
					<p className="form-error" role="alert">
						{error}
					</p>
				)}
			</div>

			<div className="action-bar">
				{entry && (
					<button type="button" className="btn btn-danger" disabled={saving} onClick={() => void remove()} data-testid="form-delete">
						{messages.common.delete}
					</button>
				)}
				<button type="submit" className="btn btn-primary btn-wide" disabled={saving} data-testid="form-save">
					{entry ? messages.entryForm.saveChanges : messages.entryForm.saveEntry}
				</button>
			</div>
		</form>
	)
}
