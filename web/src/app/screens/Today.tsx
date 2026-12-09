import { useState } from 'react'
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
	type PracticeDef,
	type PracticeId,
} from '@practice-tracking/core'
import { Flames, Section } from '../components'
import { navigate } from '../route'
import { useApp } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'

export function Today() {
	const app = useApp()
	const { config, currentEntries, device, openConflicts, duplicates, locale, messages } = app
	const toast = useToast()
	const [busy, setBusy] = useState<PracticeId | null>(null)
	const now = useNow()
	const day = today(now)
	const heading = formatLongDay(day, locale)
	const routineDays = routinesOnDay(currentEntries, config.routines, day)
	const status = exportStatus(device?.lastExportedAt ?? null, currentEntries.length, now, locale)
	const visibleGroups = config.catalog.groups.filter((g) => !g.hidden)

	const quickLog = async (practice: PracticeDef) => {
		const name = displayPracticeName(practice, locale)
		const draft: EntryDraft = { practiceId: practice.id, performedAt: toLocalDateTime(new Date()), values: defaultValues(practice), note: '' }
		const warning = warmupWarning(draft, currentEntries, locale)
		setBusy(practice.id)
		try {
			const revision = await app.logEntry(draft)
			toast({
				message: messages.today.loggedToast(name),
				...(warning ? { detail: warning } : {}),
				action: { label: messages.common.undo, run: () => app.deleteEntry(revision.entryId) },
			})
		} catch (error) {
			toast({ message: messages.today.couldNotLogToast(name), detail: error instanceof Error ? error.message : String(error) })
		} finally {
			setBusy(null)
		}
	}

	return (
		<div className="screen today" data-testid="screen-today">
			<header className="today-head">
				<p className="today-weekday">{heading.weekday}</p>
				<h1 className="display today-date">{heading.date}</h1>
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
										onClick={() => navigate({ screen: 'new-entry', practiceId: practice.id })}
										data-testid={`routine-form-${practice.id}`}
										aria-label={messages.today.routineOpenFormAria(name, done, target)}
									>
										<span className="routine-name">{name}</span>
										<span className="routine-progress">
											<Flames done={done} target={target} />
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
				)}
			</Section>

			<Section title={messages.today.logAPracticeSection}>
				{visibleGroups.map((group) => {
					const practices = config.catalog.practices.filter((p) => p.groupId === group.id && !p.hidden)
					if (practices.length === 0) return null
					return (
						<div key={group.id} className="group">
							<h3 className="group-name">{displayGroupName(group, locale)}</h3>
							<ul className="practice-grid">
								{practices.map((p) => (
									<li key={p.id}>
										<button type="button" className="practice-btn" onClick={() => navigate({ screen: 'new-entry', practiceId: p.id })} data-testid={`practice-${p.id}`}>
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
