import { useRef, useState, type TouchEvent } from 'react'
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
	type PracticeDef,
	type PracticeId,
} from '@practice-tracking/core'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, Flames, LeafIcon, LotusIcon, Section, SunriseIcon } from '../components'
import { navigate, replaceRoute, type Route } from '../route'
import { useApp } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'

type TodayRoute = Extract<Route, { screen: 'today' }>

export function Today({ route }: { route: TodayRoute }) {
	const app = useApp()
	const { config, currentEntries, device, openConflicts, duplicates, locale, messages } = app
	const toast = useToast()
	const [busy, setBusy] = useState<PracticeId | null>(null)
	const [showAllDayEntries, setShowAllDayEntries] = useState(false)
	const dateInputRef = useRef<HTMLInputElement>(null)

	const now = useNow()
	const todayDay = today(now)
	const selectedDay = route.day && route.day <= todayDay ? route.day : todayDay
	const isPast = selectedDay < todayDay
	const heading = formatLongDay(selectedDay, locale)
	const relLabel = relativeDayLabel(selectedDay, todayDay, locale)

	const routineDays = routinesOnDay(currentEntries, config.routines, selectedDay)
	const dayEntries = currentEntries
		.filter((e) => localDate(e.performedAt) === selectedDay)
		.sort((a, b) => instant(b.performedAt) - instant(a.performedAt))
	const dayMinutes = dayTotalMinutes(dayEntries, config.catalog)
	const metRoutines = routineDays.filter((r) => r.done >= r.target).length
	const loggedPracticeIds = new Set(dayEntries.map((e) => e.practiceId))

	const status = exportStatus(device?.lastExportedAt ?? null, currentEntries.length, now, locale)
	const visibleGroups = config.catalog.groups.filter((g) => !g.hidden)

	const selectDay = (day: LocalDate) => {
		setShowAllDayEntries(false)
		replaceRoute(day >= todayDay ? { screen: 'today' } : { screen: 'today', day })
	}

	const quickLog = async (practice: PracticeDef) => {
		const name = displayPracticeName(practice, locale)
		const performedAt = isPast ? suggestedTimeForDay(selectedDay, currentEntries, now) : toLocalDateTime(new Date())
		if (isPast && localDate(performedAt) !== selectedDay) {
			toast({ message: messages.today.couldNotLogToast(name), detail: messages.entryForm.invalidDateError })
			return
		}
		const draft: EntryDraft = { practiceId: practice.id, performedAt, values: defaultValues(practice), note: '' }
		const warning = warmupWarning(draft, currentEntries, locale)
		setBusy(practice.id)
		try {
			const revision = await app.logEntry(draft)
			toast({
				message: isPast ? messages.today.loggedOnDayToast(name, formatDay(selectedDay, locale)) : messages.today.loggedToast(name),
				...(warning ? { detail: warning } : {}),
				action: { label: messages.common.undo, run: () => app.deleteEntry(revision.entryId) },
			})
		} catch (error) {
			toast({ message: messages.today.couldNotLogToast(name), detail: error instanceof Error ? error.message : String(error) })
		} finally {
			setBusy(null)
		}
	}

	const shownDayEntries = showAllDayEntries ? dayEntries : dayEntries.slice(0, 4)
	const swipeStart = useRef<{ x: number; y: number } | null>(null)

	const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
		const t = e.touches[0]
		swipeStart.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null
	}

	const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
		const start = swipeStart.current
		swipeStart.current = null
		const t = e.changedTouches[0]
		if (!start || !t) return
		const dx = t.clientX - start.x
		const dy = t.clientY - start.y
		if (Math.abs(dx) < 56 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
		if (dx > 0) selectDay(addDays(selectedDay, -1))
		else if (isPast) selectDay(addDays(selectedDay, 1))
	}

	return (
		<div className="screen today" data-testid="screen-today" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
			<header className="today-head">
				<div className="today-head-row">
					<p className="today-weekday">
						<span>{heading.weekday}</span>
						{relLabel && (
							<span className="rel-pill" data-testid="today-rel-label">
								{relLabel}
							</span>
						)}
					</p>
					<div className="day-switcher" role="group" aria-label={messages.today.pickDateAria}>
						<button
							type="button"
							className="icon-btn"
							onClick={() => selectDay(addDays(selectedDay, -1))}
							aria-label={messages.today.prevDayAria}
							data-testid="today-prev-day"
						>
							<ChevronLeftIcon size={18} />
						</button>
						<label
							className="icon-btn day-picker-btn"
							onClick={() => {
								try {
									dateInputRef.current?.showPicker?.()
								} catch {
									// Browsers without showPicker fall back to native label focus.
								}
							}}
						>
							<CalendarIcon size={18} />
							<input
								ref={dateInputRef}
								type="date"
								className="day-picker-input"
								value={selectedDay}
								max={todayDay}
								aria-label={messages.today.pickDateAria}
								data-testid="today-pick-date"
								onChange={(e) => {
									const val = e.currentTarget.value
									if (isValidLocalDate(val) && val <= todayDay) selectDay(val)
								}}
							/>
						</label>
						<button
							type="button"
							className="icon-btn"
							disabled={!isPast}
							onClick={() => selectDay(addDays(selectedDay, 1))}
							aria-label={messages.today.nextDayAria}
							data-testid="today-next-day"
						>
							<ChevronRightIcon size={18} />
						</button>
					</div>
				</div>
				<h1 className="display today-date" data-testid="today-date-title">
					{heading.date}
				</h1>

				{isPast && (
					<div className="past-banner" data-testid="past-day-banner">
						<span className="past-banner-text">{messages.today.viewingPastBanner(formatDay(selectedDay, locale))}</span>
						<button type="button" className="btn btn-pill" onClick={() => selectDay(todayDay)} data-testid="today-back-to-today">
							{messages.today.backToToday}
						</button>
					</div>
				)}

				{(dayEntries.length > 0 || routineDays.length > 0) && (
					<div className="today-meta" data-testid="today-summary">
						<span>{messages.today.summaryEntries(dayEntries.length)}</span>
						{dayMinutes !== null && dayMinutes > 0 && (
							<>
								<span className="meta-dot" aria-hidden="true">
									·
								</span>
								<span>{messages.format.formatDurationShort(dayMinutes)}</span>
							</>
						)}
						{routineDays.length > 0 && (
							<>
								<span className="meta-dot" aria-hidden="true">
									·
								</span>
								<span className={metRoutines === routineDays.length ? 'today-meta-met' : undefined}>
									{messages.today.summaryRoutines(metRoutines, routineDays.length)}
								</span>
							</>
						)}
					</div>
				)}

				{(openConflicts.length > 0 || duplicates.length > 0) && (
					<div className="badges">
						{openConflicts.length > 0 && (
							<a className="badge badge-alert" href="#/sync" data-testid="badge-conflicts">
								{messages.today.conflictBadge(openConflicts.length)}
							</a>
						)}
						{duplicates.length > 0 && (
							<a className="badge badge-alert" href="#/sync" data-testid="badge-duplicates">
								{messages.today.duplicateBadge(duplicates.length)}
							</a>
						)}
					</div>
				)}
			</header>

			{status.due && (
				<div className="export-prompt" data-testid="export-prompt">
					<div>
						<p className="export-prompt-title" data-testid="export-status">
							{status.text}
						</p>
						<p className="export-prompt-body">{messages.today.exportPromptBodyWeb}</p>
					</div>
					<button
						type="button"
						className="btn btn-primary"
						data-testid="export-prompt-button"
						onClick={() =>
							app.exportLog().catch((error: unknown) => toast({ message: messages.common.exportFailed, detail: error instanceof Error ? error.message : String(error) }))
						}
					>
						{messages.today.exportLogCsv}
					</button>
				</div>
			)}

			<Section title={messages.today.routinesSection}>
				{routineDays.length === 0 ? (
					config.routines.length === 0 ? (
						<p className="empty">
							{messages.today.noRoutinesBefore}
							<a href="#/settings">{messages.today.addRoutineLink}</a>
							{messages.today.noRoutinesAfter}
						</p>
					) : (
						<p className="empty" data-testid="routines-none-today">
							{messages.today.noRoutineTodayBefore}
							<a href="#/settings">{messages.today.turnBackOnOrAddLink}</a>
							{messages.today.noRoutineTodayAfter}
						</p>
					)
				) : (
					<>
						<ul className="routine-list">
							{routineDays.map(({ routine, done, target }) => {
								const practice = findPractice(config.catalog, routine.practiceId)
								if (!practice) return null
								const name = displayPracticeName(practice, locale)
								const met = done >= target
								return (
									<li key={routine.id} className={met ? 'routine met' : 'routine'}>
										<button
											type="button"
											className="routine-main"
											onClick={() => navigate({ screen: 'new-entry', practiceId: practice.id, ...(isPast ? { day: selectedDay } : {}) })}
											data-testid={`routine-form-${practice.id}`}
											aria-label={messages.today.routineOpenFormAria(name, done, target)}
										>
											<span className="routine-name">{name}</span>
											<span className="routine-progress">
												<Flames key={selectedDay} done={done} target={target} />
												<span className="routine-count" data-testid={`routine-count-${practice.id}`}>
													{messages.today.routineProgress(done, target)}
												</span>
											</span>
										</button>
										<button
											type="button"
											className={met ? 'btn btn-log btn-log-quiet' : 'btn btn-log'}
											disabled={busy === practice.id}
											onClick={() => void quickLog(practice)}
											data-testid={`routine-log-${practice.id}`}
											aria-label={messages.today.routineQuickLogAria(name)}
										>
											{messages.today.logAction}
										</button>
									</li>
								)
							})}
						</ul>
					</>
				)}
			</Section>

			{dayEntries.length > 0 && (
				<Section
					title={isPast ? messages.today.loggedOnDaySection(formatDay(selectedDay, locale)) : messages.today.loggedTodaySection}
					aside={
						<a href="#/history" className="text-action">
							{messages.today.viewHistoryLink}
						</a>
					}
				>
					<ul className="entry-list" data-testid="today-entries">
						{shownDayEntries.map((entry) => (
							<li key={entry.entryId}>
								<button
									type="button"
									className="entry-row"
									onClick={() => navigate({ screen: 'edit-entry', entryId: entry.entryId })}
									data-testid={`today-entry-${entry.entryId}`}
								>
									<span className="entry-time">{formatTime(entry.performedAt)}</span>
									<span className="entry-body">
										<span className="entry-practice">{displayPracticeNameById(config.catalog, entry.practiceId, locale)}</span>
										<span className="entry-summary">{summarizeEntry(config.catalog, entry.practiceId, entry.values, locale)}</span>
										{entry.note && <span className="entry-note">{entry.note}</span>}
									</span>
									<ChevronRightIcon size={18} />
								</button>
							</li>
						))}
					</ul>
					{dayEntries.length > 4 && (
						<button
							type="button"
							className="text-action section-more"
							onClick={() => setShowAllDayEntries((v) => !v)}
							data-testid="today-entries-toggle"
						>
							{showAllDayEntries ? messages.common.showLess : messages.common.showAllCount(dayEntries.length)}
						</button>
					)}
				</Section>
			)}

			<Section
				title={messages.today.logAPracticeSection}
				aside={
					<button
						type="button"
						className="btn btn-pill btn-tonal"
						onClick={() => navigate({ screen: 'new-entry', mode: 'batch', ...(isPast ? { day: selectedDay } : {}) })}
						data-testid="today-log-past"
					>
						<CalendarIcon size={14} />
						<span>{messages.today.logPastEntriesLink}</span>
					</button>
				}
			>
				{visibleGroups.map((group) => {
					const practices = config.catalog.practices.filter((p) => p.groupId === group.id && !p.hidden)
					if (practices.length === 0) return null
					return (
						<div key={group.id} className="group">
							<h3 className="group-name">
								<span className="group-icon" aria-hidden="true">
									{group.id === 'hatha-yoga' ? <SunriseIcon size={14} /> : group.id === 'kriyas-and-meditations' ? <LotusIcon size={14} /> : <LeafIcon size={14} />}
								</span>
								<span>{displayGroupName(group, locale)}</span>
							</h3>
							<ul className="practice-grid">
								{practices.map((p) => (
									<li key={p.id}>
										<button
											type="button"
											className={loggedPracticeIds.has(p.id) ? 'practice-btn is-logged' : 'practice-btn'}
											onClick={() => navigate({ screen: 'new-entry', practiceId: p.id, ...(isPast ? { day: selectedDay } : {}) })}
											data-testid={`practice-${p.id}`}
										>
											{displayPracticeName(p, locale)}
										</button>
									</li>
								))}
							</ul>
						</div>
					)
				})}
			</Section>

			{!status.due && (
				<p className="export-line" data-testid="export-status">
					{status.text}. <a href="#/sync">{messages.today.syncLink}</a>
				</p>
			)}
		</div>
	)
}
