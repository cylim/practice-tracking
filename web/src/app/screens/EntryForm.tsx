import { Fragment, useId, useState, type FormEvent } from 'react'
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
	formatDay,
	formatMinutes,
	formatMonthYear,
	formatRecordedAt,
	fromInputValue,
	isCurrentOn,
	localDate,
	measureKey,
	missedDaysInRange,
	monthShift,
	pickablePractices,
	planBackfillDrafts,
	relativeDayLabel,
	suggestedTimeForDay,
	summarizeEntry,
	today,
	toInputValue,
	toLocalDateTime,
	unitLabel,
	warmupWarning,
	type Entry,
	type EntryDraft,
	type LocalDate,
	type LocalDateTime,
	type MeasureDef,
	type MeasureKey,
	type PracticeDef,
	type PracticeId,
	type StepId,
} from '@practice-tracking/core'
import {
	CalendarGridIcon,
	CalendarIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	Choice,
	ClockIcon,
	DoneCheck,
	MoonIcon,
	Stepper,
	SunIcon,
	SunriseIcon,
	WarningNote,
} from '../components'
import { goBack, type NewEntryMode, type Route } from '../route'
import { useApp } from '../state'
import { useToast } from '../toast'

type FormRoute = Extract<Route, { screen: 'new-entry' | 'edit-entry' }>

export function EntryForm({ route }: { route: FormRoute }) {
	const { config, currentEntries, messages } = useApp()
	const entry = route.screen === 'edit-entry' ? currentEntries.find((e) => e.entryId === route.entryId) : undefined
	const todayDay = today()
	const defaultPracticeId =
		config.routines.find((r) => isCurrentOn(r, todayDay) && pickablePractices(config.catalog).some((p) => p.id === r.practiceId))?.practiceId ??
		pickablePractices(config.catalog)[0]?.id
	const practiceId = route.screen === 'edit-entry' ? entry?.practiceId : (route.practiceId ?? defaultPracticeId)
	const practice = practiceId ? findPractice(config.catalog, practiceId) : undefined

	if (route.screen === 'edit-entry' && !entry) return <Missing text={messages.entryForm.missingEntry} />
	if (!practice && entry) return <UnknownPracticeEntry entry={entry} />
	if (!practice) return <Missing text={messages.entryForm.missingPractice} />

	const formKey = route.screen === 'edit-entry' ? route.entryId : `${practice.id}-${route.day ?? ''}-${route.mode ?? 'single'}`
	return (
		<EntryFormBody
			key={formKey}
			entry={entry}
			initialPractice={practice}
			initialDay={route.screen === 'new-entry' ? route.day : undefined}
			initialMode={route.screen === 'new-entry' ? (route.mode ?? 'single') : 'single'}
		/>
	)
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
				<ChevronLeftIcon size={20} />
				{messages.common.back}
			</button>
			<h1 className="form-title">{title}</h1>
		</header>
	)
}

function initialMonth(day: LocalDate | undefined, todayDay: LocalDate): { readonly year: number; readonly monthIndex0: number } {
	const ref = day && day <= todayDay ? day : todayDay
	return { year: Number(ref.slice(0, 4)), monthIndex0: Number(ref.slice(5, 7)) - 1 }
}

function EntryFormBody({
	entry,
	initialPractice,
	initialDay,
	initialMode,
}: {
	entry: Entry | undefined
	initialPractice: PracticeDef
	initialDay: LocalDate | undefined
	initialMode: NewEntryMode
}) {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const { catalog, routines } = app.config
	const ids = { practice: useId(), when: useId(), note: useId(), from: useId(), to: useId(), time1: useId(), time2: useId() }
	const todayDay = today()

	const routineTarget = (id: PracticeId): 1 | 2 => {
		const r = routines.find((x) => x.practiceId === id && isCurrentOn(x, todayDay))
		return r && r.timesPerDay >= 2 ? 2 : 1
	}

	const [mode, setMode] = useState<NewEntryMode>(entry ? 'single' : initialMode)
	const [originalTime] = useState<LocalDateTime>(() => {
		if (entry) return entry.performedAt
		if (initialDay) return suggestedTimeForDay(initialDay, app.currentEntries)
		return toLocalDateTime(new Date())
	})
	const [practiceId, setPracticeId] = useState<PracticeId>(initialPractice.id)
	const [when, setWhen] = useState(toInputValue(originalTime))
	const [values, setValues] = useState<Record<MeasureKey, number>>(() => ({ ...(entry?.values ?? defaultValues(initialPractice)) }))
	const [note, setNote] = useState(entry?.note ?? '')
	const [saving, setSaving] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [openPicker, setOpenPicker] = useState<'date' | 'time' | null>(null)
	const [hourDraft, setHourDraft] = useState<string | null>(null)
	const [minuteDraft, setMinuteDraft] = useState<string | null>(null)
	const [singleCalMonth, setSingleCalMonth] = useState(() => initialMonth(initialDay, todayDay))

	// Multiple-days batch backfill state
	const [calMonth, setCalMonth] = useState(() => initialMonth(initialDay, todayDay))
	const [selectedDays, setSelectedDays] = useState<Set<LocalDate>>(() => (initialDay && initialDay <= todayDay ? new Set([initialDay]) : new Set()))
	const [sessionsPerDay, setSessionsPerDay] = useState<1 | 2>(() => routineTarget(initialPractice.id))
	const [sessionTimes, setSessionTimes] = useState<readonly [string, string]>(['06:30', '18:00'])
	const [rangeFrom, setRangeFrom] = useState<LocalDate>(() => addDays(todayDay, -6))
	const [rangeTo, setRangeTo] = useState<LocalDate>(() => todayDay)

	const practice = findPractice(catalog, practiceId) ?? initialPractice
	const practiceName = displayPracticeName(practice, locale)
	const performedAt = when === toInputValue(originalTime) ? originalTime : fromInputValue(when)
	const whenDate = when.slice(0, 10) as LocalDate
	const whenTime = when.slice(11, 16)
	const relBadge = performedAt ? relativeDayLabel(localDate(performedAt), todayDay, locale) : null
	const isFutureSingle = Boolean(performedAt && localDate(performedAt) > todayDay)

	const activeTimes = sessionsPerDay === 2 ? [sessionTimes[0], sessionTimes[1]] : [sessionTimes[0]]
	const sortedSelectedDays = [...selectedDays].sort()
	const batchPlan =
		mode === 'batch'
			? planBackfillDrafts({
					practiceId,
					days: sortedSelectedDays,
					times: activeTimes,
					values,
					note,
				})
			: { drafts: [], invalid: [] }
	const batchDrafts = batchPlan.drafts
	const batchInvalid = batchPlan.invalid
	const batchInvalidMessage =
		batchInvalid.length > 0
			? messages.entryForm.batchInvalidTimesError(batchInvalid.length, `${formatDate(batchInvalid[0]!.day, locale)} ${batchInvalid[0]!.time}`)
			: null
	const singleDraft: EntryDraft | null = performedAt ? { practiceId, performedAt, values, note: note.trim() } : null
	const others = entry ? app.currentEntries.filter((e) => e.entryId !== entry.entryId) : app.currentEntries
	const warning = mode === 'batch' ? firstWarmupWarning(batchDrafts, others, locale) : singleDraft ? warmupWarning(singleDraft, others, locale) : null
	const minutes = entryMinutes({ practiceId, values }, catalog)

	const practiceEntries = app.currentEntries.filter((e) => e.practiceId === practiceId)
	const existingDaySet = new Set(practiceEntries.map((e) => localDate(e.performedAt)))
	const overlapCount = sortedSelectedDays.filter((d) => existingDaySet.has(d)).length
	const calendarCells = buildMonthCalendar(calMonth.year, calMonth.monthIndex0, todayDay, practiceEntries)
	const singleCalendarCells = openPicker === 'date' ? buildMonthCalendar(singleCalMonth.year, singleCalMonth.monthIndex0, todayDay, practiceEntries) : []
	const currentMonthStart = initialMonth(undefined, todayDay)
	const canNextMonth = calMonth.year < currentMonthStart.year || (calMonth.year === currentMonthStart.year && calMonth.monthIndex0 < currentMonthStart.monthIndex0)
	const canNextSingleMonth =
		singleCalMonth.year < currentMonthStart.year || (singleCalMonth.year === currentMonthStart.year && singleCalMonth.monthIndex0 < currentMonthStart.monthIndex0)

	const pad2 = (n: number) => String(n).padStart(2, '0')
	const whenHour = /^\d{2}:\d{2}$/.test(whenTime) ? Number(whenTime.slice(0, 2)) : 7
	const whenMinute = /^\d{2}:\d{2}$/.test(whenTime) ? Number(whenTime.slice(3, 5)) : 0
	const stepHour = (delta: number) => setTimeOnly(`${pad2((whenHour + delta + 24) % 24)}:${pad2(whenMinute)}`)
	const stepMinute = (delta: number) => setTimeOnly(`${pad2(whenHour)}:${pad2((whenMinute + delta + 60) % 60)}`)
	const toggleDatePicker = () => {
		if (openPicker === 'date') {
			setOpenPicker(null)
			return
		}
		setSingleCalMonth(initialMonth(/^\d{4}-\d{2}-\d{2}$/.test(whenDate) ? whenDate : undefined, todayDay))
		setOpenPicker('date')
	}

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
		setSessionsPerDay(routineTarget(id))
	}

	const setDateOnly = (day: LocalDate) => {
		const timePart = /^\d{2}:\d{2}$/.test(whenTime) ? whenTime : '07:00'
		setWhen(`${day}T${timePart}`)
	}

	const setTimeOnly = (time: string) => {
		const datePart = /^\d{4}-\d{2}-\d{2}$/.test(whenDate) ? whenDate : todayDay
		setHourDraft(null)
		setMinuteDraft(null)
		setWhen(`${datePart}T${time}`)
	}

	const applyBatchSelection = (days: readonly LocalDate[]) => {
		setSelectedDays(new Set(days))
		const anchor = days.at(-1)
		if (anchor) setCalMonth(initialMonth(anchor, todayDay))
	}

	const commitHourDraft = () => {
		if (hourDraft !== null && hourDraft !== '') {
			const parsed = Number(hourDraft)
			if (parsed >= 0 && parsed <= 23) setTimeOnly(`${pad2(parsed)}:${pad2(whenMinute)}`)
		}
		setHourDraft(null)
	}

	const commitMinuteDraft = () => {
		if (minuteDraft !== null && minuteDraft !== '') {
			const parsed = Number(minuteDraft)
			if (parsed >= 0 && parsed <= 59) setTimeOnly(`${pad2(whenHour)}:${pad2(parsed)}`)
		}
		setMinuteDraft(null)
	}

	const toggleDay = (day: LocalDate) => {
		setSelectedDays((prev) => {
			const next = new Set(prev)
			if (next.has(day)) next.delete(day)
			else next.add(day)
			return next
		})
	}

	const resolveSingleWhen = (): string => {
		let nextHour = whenHour
		let nextMinute = whenMinute
		let changed = false
		if (hourDraft !== null && hourDraft !== '') {
			const parsed = Number(hourDraft)
			if (parsed >= 0 && parsed <= 23) {
				nextHour = parsed
				changed = true
			}
		}
		if (minuteDraft !== null && minuteDraft !== '') {
			const parsed = Number(minuteDraft)
			if (parsed >= 0 && parsed <= 59) {
				nextMinute = parsed
				changed = true
			}
		}
		if (!changed) return when
		const datePart = /^\d{4}-\d{2}-\d{2}$/.test(whenDate) ? whenDate : todayDay
		const next = `${datePart}T${pad2(nextHour)}:${pad2(nextMinute)}`
		setHourDraft(null)
		setMinuteDraft(null)
		setWhen(next)
		return next
	}

	const save = async (e: FormEvent) => {
		e.preventDefault()
		if (mode === 'batch' && !entry) {
			if (batchInvalidMessage) return setError(batchInvalidMessage)
			if (batchDrafts.length === 0) return
			setSaving(true)
			setError(null)
			try {
				const created = await app.logEntries(batchDrafts)
				const idsToUndo = created.map((r) => r.entryId)
				toast({
					message: messages.entryForm.batchAddedToast(created.length, practiceName),
					...(warning ? { detail: warning } : {}),
					action: { label: messages.common.undo, run: () => app.deleteEntries(idsToUndo) },
				})
				goBack()
			} catch (err) {
				setError(err instanceof Error ? err.message : String(err))
				setSaving(false)
			}
			return
		}
		const resolvedWhen = resolveSingleWhen()
		const resolvedTime = resolvedWhen === toInputValue(originalTime) ? originalTime : fromInputValue(resolvedWhen)
		const resolvedDraft: EntryDraft | null = resolvedTime ? { practiceId, performedAt: resolvedTime, values, note: note.trim() } : null
		if (!resolvedDraft) return setError(messages.entryForm.invalidDateError)
		const resolvedWarning = warmupWarning(resolvedDraft, others, locale)
		setSaving(true)
		setError(null)
		try {
			if (entry) {
				await app.editEntry(entry.entryId, resolvedDraft)
				toast({ message: messages.entryForm.savedToast(practiceName) })
			} else {
				const revision = await app.logEntry(resolvedDraft)
				toast({
					message: messages.entryForm.loggedToast(practiceName),
					...(resolvedWarning ? { detail: resolvedWarning } : {}),
					action: { label: messages.common.undo, run: () => app.deleteEntry(revision.entryId) },
				})
			}
			goBack()
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err))
			setSaving(false)
		}
	}

	const saveAndAddAnother = async () => {
		if (entry || mode !== 'single') return
		const resolvedWhen = resolveSingleWhen()
		const resolvedTime = resolvedWhen === toInputValue(originalTime) ? originalTime : fromInputValue(resolvedWhen)
		const resolvedDraft: EntryDraft | null = resolvedTime ? { practiceId, performedAt: resolvedTime, values, note: note.trim() } : null
		if (!resolvedDraft) return setError(messages.entryForm.invalidDateError)
		const resolvedWarning = warmupWarning(resolvedDraft, others, locale)
		setSaving(true)
		setError(null)
		try {
			const revision = await app.logEntry(resolvedDraft)
			toast({
				message: messages.entryForm.loggedToast(practiceName),
				...(resolvedWarning ? { detail: resolvedWarning } : {}),
				action: { label: messages.common.undo, run: () => app.deleteEntry(revision.entryId) },
			})
			setWhen((current) => bumpInputTime(current, 5))
			setNote('')
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err))
		} finally {
			setSaving(false)
		}
	}

	const remove = async () => {
		if (!entry) return
		setSaving(true)
		try {
			const [deleted] = await app.deleteEntries([entry.entryId])
			if (deleted) {
				const restoreId = deleted.parentRevisionId ?? entry.revisionId
				toast({
					message: messages.entryForm.deletedToast(practiceName),
					action: { label: messages.common.undo, run: () => app.restoreRevision(entry.entryId, restoreId) },
				})
			}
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
	const screenTitle = entry
		? messages.entryForm.editEntryTitle
		: mode === 'batch' || (performedAt && localDate(performedAt) < todayDay)
			? messages.entryForm.logPastTitle
			: messages.entryForm.newEntryTitle

	const quickDays = [
		{ offset: 0, label: messages.entryForm.quickToday, testId: 'quick-day-0' },
		{ offset: -1, label: messages.entryForm.quickYesterday, testId: 'quick-day-1' },
		{ offset: -2, label: messages.entryForm.quickDaysAgo(2), testId: 'quick-day-2' },
		{ offset: -3, label: messages.entryForm.quickDaysAgo(3), testId: 'quick-day-3' },
	] as const

	const quickTimes = [
		{ time: '06:30', label: messages.entryForm.timeMorning, testId: 'quick-time-morning', icon: <SunriseIcon size={13} /> },
		{ time: '12:00', label: messages.entryForm.timeNoon, testId: 'quick-time-noon', icon: <SunIcon size={13} /> },
		{ time: '18:00', label: messages.entryForm.timeEvening, testId: 'quick-time-evening', icon: <MoonIcon size={13} /> },
	] as const

	return (
		<form className="screen form-screen" onSubmit={save} data-testid="screen-entry">
			<FormTop title={screenTitle} />

			<div className="form-fields">
				{!entry && (
					<div className="segmented segmented-small mode-switch" role="group" aria-label={screenTitle}>
						<button
							type="button"
							className="segment-btn"
							aria-pressed={mode === 'single'}
							onClick={() => setMode('single')}
							data-testid="entry-mode-single"
						>
							<ClockIcon size={14} />
							<span>{messages.entryForm.modeSingle}</span>
						</button>
						<button
							type="button"
							className="segment-btn"
							aria-pressed={mode === 'batch'}
							onClick={() => setMode('batch')}
							data-testid="entry-mode-batch"
						>
							<CalendarGridIcon size={14} />
							<span>{messages.entryForm.modeBatch}</span>
						</button>
					</div>
				)}

				<div className="form-card field">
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

				{mode === 'single' ? (
					<div className="form-card field">
						<div className="field-label-row">
							<span id={ids.when} className="field-label">
								{messages.entryForm.doneAtLabel}
							</span>
							{relBadge && !isFutureSingle && (
								<span className="past-badge" data-testid="past-date-badge">
									{messages.entryForm.pastDateBadge(relBadge)}
								</span>
							)}
						</div>
						<div className="chip-strip" role="group" aria-label={messages.entryForm.dateLabel}>
							{quickDays.map((qd) => {
								const targetDay = addDays(todayDay, qd.offset)
								return (
									<button
										key={qd.offset}
										type="button"
										className={whenDate === targetDay ? 'chip chip-active' : 'chip'}
										onClick={() => setDateOnly(targetDay)}
										data-testid={qd.testId}
									>
										{qd.label}
									</button>
								)
							})}
						</div>
						<div className="when-bar" role="group" aria-labelledby={ids.when}>
							<button
								type="button"
								className={openPicker === 'date' ? 'when-pill when-pill-open' : 'when-pill'}
								aria-expanded={openPicker === 'date'}
								onClick={toggleDatePicker}
								data-testid="when-date-toggle"
							>
								<CalendarIcon size={15} />
								<span>{/^\d{4}-\d{2}-\d{2}$/.test(whenDate) ? formatDay(whenDate, locale) : whenDate}</span>
							</button>
							<button
								type="button"
								className={openPicker === 'time' ? 'when-pill when-pill-open' : 'when-pill'}
								aria-expanded={openPicker === 'time'}
								onClick={() => setOpenPicker((p) => (p === 'time' ? null : 'time'))}
								data-testid="when-time-toggle"
							>
								<ClockIcon size={15} />
								<span>{/^\d{2}:\d{2}$/.test(whenTime) ? whenTime : '--:--'}</span>
							</button>
							<input
								className="when-native-input"
								type="datetime-local"
								value={when}
								onChange={(e) => setWhen(e.currentTarget.value)}
								required
								tabIndex={-1}
								aria-hidden="true"
								data-testid="performed-at"
							/>
						</div>
						{openPicker === 'date' && (
							<div className="when-drawer" data-testid="single-calendar">
								<div className="field-label-row">
									<span className="field-label">{messages.entryForm.dateLabel}</span>
									<div className="calendar-nav">
										<button
											type="button"
											className="icon-btn icon-btn-sm"
											aria-label={messages.entryForm.prevMonthAria}
											onClick={() => setSingleCalMonth((m) => monthShift(m.year, m.monthIndex0, -1))}
											data-testid="single-cal-prev"
										>
											<ChevronLeftIcon size={16} />
										</button>
										<span className="calendar-month">{formatMonthYear(singleCalMonth.year, singleCalMonth.monthIndex0, locale)}</span>
										<button
											type="button"
											className="icon-btn icon-btn-sm"
											disabled={!canNextSingleMonth}
											aria-label={messages.entryForm.nextMonthAria}
											onClick={() => setSingleCalMonth((m) => monthShift(m.year, m.monthIndex0, 1))}
											data-testid="single-cal-next"
										>
											<ChevronRightIcon size={16} />
										</button>
									</div>
								</div>
								<div className="cal-weekdays" aria-hidden="true">
									{messages.entryForm.weekdaysNarrow.map((w, i) => (
										<span key={i}>{w}</span>
									))}
								</div>
								<div className="cal-grid">
									{singleCalendarCells.map((cell) => {
										const selected = whenDate === cell.day
										return (
											<button
												key={cell.day}
												type="button"
												disabled={cell.isFuture}
												aria-pressed={selected}
												aria-label={formatDate(cell.day, locale)}
												onClick={() => {
													setDateOnly(cell.day)
													setOpenPicker(null)
												}}
												data-testid={`single-cal-day-${cell.day}`}
												className={[
													'cal-day',
													cell.inMonth ? '' : 'cal-outside',
													cell.isToday ? 'cal-today' : '',
													selected ? 'cal-selected' : '',
												]
													.filter(Boolean)
													.join(' ')}
											>
												<span>{cell.dayOfMonth}</span>
												{cell.existingCount > 0 && <span className="cal-dot" aria-hidden="true" />}
											</button>
										)
									})}
								</div>
							</div>
						)}
						{openPicker === 'time' && (
							<div className="when-drawer" data-testid="single-time-panel">
								<div className="time-wheel-grid">
									<div className="time-wheel-col">
										<span className="time-wheel-label">{messages.entryForm.hourLabel}</span>
										<div className="stepper time-stepper">
											<button
												type="button"
												className="stepper-btn"
												aria-label={messages.entryForm.stepperOneLess(messages.entryForm.hourLabel)}
												onClick={() => stepHour(-1)}
												data-testid="time-hour-dec"
											>
												<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
													<path d="M5 10h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
												</svg>
											</button>
											<input
												type="text"
												inputMode="numeric"
												maxLength={2}
												className="time-wheel-val"
												aria-label={messages.entryForm.hourLabel}
												value={hourDraft ?? pad2(whenHour)}
												onChange={(e) => {
													const raw = e.currentTarget.value.replace(/\D/g, '').slice(0, 2)
													setHourDraft(raw)
													if (raw.length === 2) {
														const parsed = Number(raw)
														if (parsed >= 0 && parsed <= 23) setWhen(`${/^\d{4}-\d{2}-\d{2}$/.test(whenDate) ? whenDate : todayDay}T${pad2(parsed)}:${pad2(whenMinute)}`)
													}
												}}
												onBlur={commitHourDraft}
												data-testid="time-hour-val"
											/>
											<button
												type="button"
												className="stepper-btn"
												aria-label={messages.entryForm.stepperOneMore(messages.entryForm.hourLabel)}
												onClick={() => stepHour(1)}
												data-testid="time-hour-inc"
											>
												<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
													<path d="M5 10h10M10 5v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
												</svg>
											</button>
										</div>
									</div>
									<div className="time-wheel-col">
										<span className="time-wheel-label">{messages.entryForm.minuteLabel}</span>
										<div className="stepper time-stepper">
											<button
												type="button"
												className="stepper-btn"
												aria-label={messages.entryForm.stepperOneLess(messages.entryForm.minuteLabel)}
												onClick={() => stepMinute(-1)}
												data-testid="time-min-dec"
											>
												<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
													<path d="M5 10h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
												</svg>
											</button>
											<input
												type="text"
												inputMode="numeric"
												maxLength={2}
												className="time-wheel-val"
												aria-label={messages.entryForm.minuteLabel}
												value={minuteDraft ?? pad2(whenMinute)}
												onChange={(e) => {
													const raw = e.currentTarget.value.replace(/\D/g, '').slice(0, 2)
													setMinuteDraft(raw)
													if (raw.length === 2) {
														const parsed = Number(raw)
														if (parsed >= 0 && parsed <= 59) setWhen(`${/^\d{4}-\d{2}-\d{2}$/.test(whenDate) ? whenDate : todayDay}T${pad2(whenHour)}:${pad2(parsed)}`)
													}
												}}
												onBlur={commitMinuteDraft}
												data-testid="time-min-val"
											/>
											<button
												type="button"
												className="stepper-btn"
												aria-label={messages.entryForm.stepperOneMore(messages.entryForm.minuteLabel)}
												onClick={() => stepMinute(1)}
												data-testid="time-min-inc"
											>
												<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
													<path d="M5 10h10M10 5v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
												</svg>
											</button>
										</div>
									</div>
								</div>
								<div className="chip-strip">
									{[0, 15, 30, 45].map((m) => (
										<button
											key={m}
											type="button"
											className={whenMinute === m ? 'chip chip-active' : 'chip'}
											onClick={() => setTimeOnly(`${pad2(whenHour)}:${pad2(m)}`)}
											data-testid={`time-min-q-${m}`}
										>
											:{pad2(m)}
										</button>
									))}
								</div>
							</div>
						)}
						<div className="chip-strip" role="group" aria-label={messages.entryForm.timeLabel}>
							{quickTimes.map((qt) => (
								<button
									key={qt.time}
									type="button"
									className={whenTime === qt.time ? 'chip chip-active' : 'chip'}
									onClick={() => setTimeOnly(qt.time)}
									data-testid={qt.testId}
								>
									{qt.icon}
									<span>{qt.label}</span>
								</button>
							))}
							<button
								type="button"
								className="chip"
								onClick={() => setWhen(toInputValue(toLocalDateTime(new Date())))}
								data-testid="quick-time-now"
							>
								<ClockIcon size={13} />
								<span>{messages.entryForm.timeNow}</span>
							</button>
						</div>
						{isFutureSingle && <p className="hint-inline">{messages.entryForm.futureDateNotice}</p>}
					</div>
				) : (
					<>
						<div className="form-card calendar-card" data-testid="batch-calendar">
							<div className="field-label-row">
								<span className="field-label">{messages.entryForm.selectDatesLabel}</span>
								<div className="calendar-nav">
									<button
										type="button"
										className="icon-btn icon-btn-sm"
										aria-label={messages.entryForm.prevMonthAria}
										onClick={() => setCalMonth((m) => monthShift(m.year, m.monthIndex0, -1))}
										data-testid="batch-cal-prev"
									>
										<ChevronLeftIcon size={16} />
									</button>
									<span className="calendar-month" data-testid="batch-cal-month">
										{formatMonthYear(calMonth.year, calMonth.monthIndex0, locale)}
									</span>
									<button
										type="button"
										className="icon-btn icon-btn-sm"
										disabled={!canNextMonth}
										aria-label={messages.entryForm.nextMonthAria}
										onClick={() => setCalMonth((m) => monthShift(m.year, m.monthIndex0, 1))}
										data-testid="batch-cal-next"
									>
										<ChevronRightIcon size={16} />
									</button>
								</div>
							</div>

							<div className="cal-weekdays" aria-hidden="true">
								{messages.entryForm.weekdaysNarrow.map((w, i) => (
									<span key={i}>{w}</span>
								))}
							</div>
							<div className="cal-grid">
								{calendarCells.map((cell) => {
									const selected = selectedDays.has(cell.day)
									return (
										<button
											key={cell.day}
											type="button"
											disabled={cell.isFuture}
											aria-pressed={selected}
											aria-label={formatDate(cell.day, locale)}
											onClick={() => toggleDay(cell.day)}
											data-testid={`cal-day-${cell.day}`}
											className={[
												'cal-day',
												cell.inMonth ? '' : 'cal-outside',
												cell.isToday ? 'cal-today' : '',
												selected ? 'cal-selected' : '',
												cell.existingCount > 0 ? 'cal-existing' : '',
											]
												.filter(Boolean)
												.join(' ')}
										>
											<span>{cell.dayOfMonth}</span>
											{cell.existingCount > 0 && <span className="cal-dot" aria-hidden="true" />}
										</button>
									)
								})}
							</div>

							<div className="cal-legend">
								<span className="cal-legend-item">
									<span className="cal-dot" aria-hidden="true" />
									{messages.entryForm.calendarLegendExisting}
								</span>
								<span className="cal-legend-item">
									<span className="cal-swatch-selected" aria-hidden="true" />
									{messages.entryForm.calendarLegendSelected}
								</span>
								{selectedDays.size > 0 && (
									<button type="button" className="text-action cal-clear" onClick={() => setSelectedDays(new Set())} data-testid="batch-clear">
										{messages.common.clear}
									</button>
								)}
							</div>

							<div className="chip-strip">
								<button
									type="button"
									className="chip"
									onClick={() => applyBatchSelection(daysInRange(addDays(todayDay, -6), todayDay))}
									data-testid="batch-quick-7"
								>
									{messages.entryForm.quickLast7}
								</button>
								<button
									type="button"
									className="chip"
									onClick={() =>
										applyBatchSelection(missedDaysInRange(addDays(todayDay, -6), todayDay, practiceId, app.currentEntries, routineTarget(practiceId)))
									}
									data-testid="batch-quick-missed-7"
								>
									{messages.entryForm.quickMissed7}
								</button>
								<button
									type="button"
									className="chip"
									onClick={() => applyBatchSelection(daysInRange(addDays(todayDay, -29), todayDay))}
									data-testid="batch-quick-30"
								>
									{messages.entryForm.quickLast30}
								</button>
							</div>

							<div className="range-picker">
								<div className="field">
									<label htmlFor={ids.from} className="field-label">
										{messages.entryForm.rangeFromLabel}
									</label>
									<input
										id={ids.from}
										type="date"
										className="text-input text-input-sm"
										value={rangeFrom}
										max={todayDay}
										onChange={(e) => e.currentTarget.value && setRangeFrom(e.currentTarget.value as LocalDate)}
										data-testid="batch-range-from"
									/>
								</div>
								<div className="field">
									<label htmlFor={ids.to} className="field-label">
										{messages.entryForm.rangeToLabel}
									</label>
									<input
										id={ids.to}
										type="date"
										className="text-input text-input-sm"
										value={rangeTo}
										max={todayDay}
										onChange={(e) => e.currentTarget.value && setRangeTo(e.currentTarget.value as LocalDate)}
										data-testid="batch-range-to"
									/>
								</div>
								<button
									type="button"
									className="btn btn-small btn-tonal"
									disabled={!rangeFrom || !rangeTo || rangeFrom > rangeTo || rangeTo > todayDay || daysBetween(rangeFrom, rangeTo) > 365}
									onClick={() => {
										if (daysBetween(rangeFrom, rangeTo) > 365) return
										const list = daysInRange(rangeFrom, rangeTo)
										if (list.length > 0) applyBatchSelection(list)
									}}
									data-testid="batch-range-apply"
								>
									{messages.entryForm.selectRangeButton}
								</button>
							</div>
						</div>

						<div className="form-card field">
							<div className="field-row">
								<span className="field-label">{messages.entryForm.sessionsPerDayLabel}</span>
								<div className="segmented segmented-small" role="group" aria-label={messages.entryForm.sessionsPerDayLabel}>
									{([1, 2] as const).map((n) => (
										<button
											key={n}
											type="button"
											className="segment-btn"
											aria-pressed={sessionsPerDay === n}
											onClick={() => setSessionsPerDay(n)}
											data-testid={`batch-sessions-${n}`}
										>
											{n}
										</button>
									))}
								</div>
							</div>
							<div className={sessionsPerDay === 2 ? 'field-pair' : 'field'}>
								<div className="field">
									<label htmlFor={ids.time1} className="field-label">
										{messages.entryForm.sessionTimeLabel(1)}
									</label>
									<input
										id={ids.time1}
										type="time"
										className="text-input"
										value={sessionTimes[0]}
										onChange={(e) => e.currentTarget.value && setSessionTimes([e.currentTarget.value, sessionTimes[1]])}
										data-testid="batch-time-1"
									/>
								</div>
								{sessionsPerDay === 2 && (
									<div className="field">
										<label htmlFor={ids.time2} className="field-label">
											{messages.entryForm.sessionTimeLabel(2)}
										</label>
										<input
											id={ids.time2}
											type="time"
											className="text-input"
											value={sessionTimes[1]}
											onChange={(e) => e.currentTarget.value && setSessionTimes([sessionTimes[0], e.currentTarget.value])}
											data-testid="batch-time-2"
										/>
									</div>
								)}
							</div>
						</div>

						<div className={batchDrafts.length > 0 && !batchInvalidMessage ? 'batch-summary batch-summary-ready' : 'batch-summary'} data-testid="batch-summary">
							{batchInvalidMessage ? (
								<p className="form-error" role="alert" data-testid="batch-invalid-error">
									{batchInvalidMessage}
								</p>
							) : batchDrafts.length > 0 && sortedSelectedDays[0] && sortedSelectedDays.at(-1) ? (
								<>
									<p className="batch-summary-main">
										{messages.entryForm.batchSummary(
											batchDrafts.length,
											sortedSelectedDays.length,
											messages.format.dateRange(formatDate(sortedSelectedDays[0], locale), formatDate(sortedSelectedDays.at(-1)!, locale)),
										)}
									</p>
									{overlapCount > 0 && <p className="batch-summary-warn">{messages.entryForm.batchExistingOverlap(overlapCount)}</p>}
								</>
							) : (
								<p className="batch-summary-empty">{messages.entryForm.batchEmptyHint}</p>
							)}
						</div>
					</>
				)}

				{practice.measures.length > 0 && <div className="measures">{practice.measures.map((m) => control(m, undefined, measureName(m)))}</div>}

				{visibleSteps.length > 0 && (
					<ol className="steps">
						{visibleSteps.map((s, i) => {
							const hint = displayStepHint(practice.id, s, locale)
							const compactDone = !hint && s.measures.length === 1 && s.measures[0]?.kind === 'done'
							const doneMeasure = compactDone ? s.measures[0] : undefined
							const doneKey = doneMeasure ? measureKey(practice.id, doneMeasure.id, s.id) : undefined
							return (
								<li key={s.id} className={compactDone ? 'step step-compact' : 'step'}>
									<fieldset>
										{compactDone && doneKey ? (
											<label className="step-compact-row">
												<span className="step-head">
													<span className="step-num" aria-hidden="true">
														{i + 1}
													</span>
													<span className="step-name">{displayStepName(practice.id, s, locale)}</span>
												</span>
												<input
													type="checkbox"
													checked={values[doneKey] === 1}
													onChange={(e) => setValue(doneKey, e.currentTarget.checked ? 1 : 0)}
													data-testid={`measure-${doneKey}`}
												/>
												<span className="check-box" aria-hidden="true">
													<svg viewBox="0 0 20 20" width="18" height="18">
														<path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
													</svg>
												</span>
											</label>
										) : (
											<>
												<legend className="step-head">
													<span className="step-num" aria-hidden="true">
														{i + 1}
													</span>
													<span className="step-name">{displayStepName(practice.id, s, locale)}</span>
												</legend>
												{hint && <p className="hint">{hint}</p>}
												{s.measures.map((m) => control(m, s.id, measureName(m)))}
											</>
										)}
									</fieldset>
								</li>
							)
						})}
					</ol>
				)}

				{minutes !== null && <p className="total-time">{messages.entryForm.totalLabel(formatMinutes(minutes, locale))}</p>}

				{warning && <WarningNote testId="warmup-warning">{warning}</WarningNote>}

				<div className="form-card field">
					<label htmlFor={ids.note} className="field-label">
						{messages.entryForm.noteLabel}
					</label>
					<textarea
						id={ids.note}
						className="text-input textarea"
						rows={2}
						value={note}
						placeholder={messages.entryForm.notePlaceholder}
						onChange={(e) => setNote(e.currentTarget.value)}
						data-testid="note"
					/>
				</div>

				{entry && <p className="entry-meta-foot">{messages.entryForm.loggedMeta(entry.device, formatRecordedAt(entry.recordedAt, locale))}</p>}

				{error && (
					<p className="form-error" role="alert">
						{error}
					</p>
				)}
			</div>

			<div className="action-bar">
				{entry ? (
					<>
						<button type="button" className="btn btn-danger" disabled={saving} onClick={() => void remove()} data-testid="form-delete">
							{messages.common.delete}
						</button>
						<button type="submit" className="btn btn-primary btn-wide" disabled={saving} data-testid="form-save">
							{messages.entryForm.saveChanges}
						</button>
					</>
				) : mode === 'batch' ? (
					<button type="submit" className="btn btn-primary btn-wide" disabled={saving || batchDrafts.length === 0 || Boolean(batchInvalidMessage)} data-testid="form-save">
						{messages.entryForm.batchSubmit(batchDrafts.length)}
					</button>
				) : (
					<>
						<button type="button" className="btn action-bar-secondary" disabled={saving} onClick={() => void saveAndAddAnother()} data-testid="form-save-another">
							{messages.entryForm.saveAndAddAnother}
						</button>
						<button type="submit" className="btn btn-primary btn-wide" disabled={saving} data-testid="form-save">
							{messages.entryForm.saveEntry}
						</button>
					</>
				)}
			</div>
		</form>
	)
}
