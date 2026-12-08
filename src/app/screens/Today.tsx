import { useState } from 'react'
import { defaultValues, findPractice } from '../../domain/catalog'
import { toLocalDateTime, today } from '../../domain/entries'
import { routinesOnDay, warmupWarning } from '../../domain/stats'
import type { EntryDraft, PracticeDef, PracticeId } from '../../domain/types'
import { Flames, Section } from '../components'
import { exportStatus, formatLongDay, plural } from '../format'
import { navigate } from '../route'
import { useApp } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'

export function Today() {
	const app = useApp()
	const { config, currentEntries, device, openConflicts, duplicates } = app
	const toast = useToast()
	const [busy, setBusy] = useState<PracticeId | null>(null)
	const now = useNow()
	const day = today(now)
	const heading = formatLongDay(day)
	const routineDays = routinesOnDay(currentEntries, config.routines, day)
	const status = exportStatus(device?.lastExportedAt ?? null, currentEntries.length, now)
	const visibleGroups = config.catalog.groups.filter((g) => !g.hidden)

	const quickLog = async (practice: PracticeDef) => {
		const draft: EntryDraft = { practiceId: practice.id, performedAt: toLocalDateTime(new Date()), values: defaultValues(practice), note: '' }
		const warning = warmupWarning(draft, currentEntries)
		setBusy(practice.id)
		try {
			const revision = await app.logEntry(draft)
			toast({
				message: `Logged ${practice.name}`,
				...(warning ? { detail: warning } : {}),
				action: { label: 'Undo', run: () => app.deleteEntry(revision.entryId) },
			})
		} catch (error) {
			toast({ message: `Could not log ${practice.name}`, detail: error instanceof Error ? error.message : String(error) })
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
								{plural(openConflicts.length, 'Conflict')}
							</a>
						)}
						{duplicates.length > 0 && (
							<a className="badge badge-alert" href="#/sync" data-testid="badge-duplicates">
								{plural(duplicates.length, 'likely duplicate')}
							</a>
						)}
					</div>
				)}
			</header>

			{status.due && (
				<div className="export-prompt" data-testid="export-prompt">
					<div>
						<p className="export-prompt-title" data-testid="export-status">{status.text}</p>
						<p className="export-prompt-body">Only an exported file protects your Log if this browser's data is cleared.</p>
					</div>
					<button
						type="button"
						className="btn btn-primary"
						data-testid="export-prompt-button"
						onClick={() =>
							app.exportLog().catch((error: unknown) => toast({ message: 'Export failed', detail: error instanceof Error ? error.message : String(error) }))
						}
					>
						Export Log CSV
					</button>
				</div>
			)}

			<Section title="Routines">
				{routineDays.length === 0 ? (
					config.routines.length === 0 ? (
						<p className="empty">
							No Routines yet. <a href="#/settings">Add a Routine</a> to see what is left today.
						</p>
					) : (
						<p className="empty" data-testid="routines-none-today">
							No Routine runs today. <a href="#/settings">Turn one back on or add one</a> in Settings.
						</p>
					)
				) : (
					<ul className="routine-list">
						{routineDays.map(({ routine, done, target }) => {
							const practice = findPractice(config.catalog, routine.practiceId)
							if (!practice) return null
							const met = done >= target
							return (
								<li key={routine.id} className={met ? 'routine met' : 'routine'}>
									<button
										type="button"
										className="routine-main"
										onClick={() => navigate({ screen: 'new-entry', practiceId: practice.id })}
										data-testid={`routine-form-${practice.id}`}
										aria-label={`${practice.name}, ${done} of ${target}. Open the form`}
									>
										<span className="routine-name">{practice.name}</span>
										<span className="routine-progress">
											<Flames done={done} target={target} />
											<span className="routine-count" data-testid={`routine-count-${practice.id}`}>
												{done} of {target}
											</span>
										</span>
									</button>
									<button
										type="button"
										className={met ? 'btn btn-log btn-log-quiet' : 'btn btn-log'}
										disabled={busy === practice.id}
										onClick={() => void quickLog(practice)}
										data-testid={`routine-log-${practice.id}`}
										aria-label={`Log ${practice.name} now with Defaults`}
									>
										Log
									</button>
								</li>
							)
						})}
					</ul>
				)}
			</Section>

			<Section title="Log a Practice">
				{visibleGroups.map((group) => {
					const practices = config.catalog.practices.filter((p) => p.groupId === group.id && !p.hidden)
					if (practices.length === 0) return null
					return (
						<div key={group.id} className="group">
							<h3 className="group-name">{group.name}</h3>
							<ul className="practice-grid">
								{practices.map((p) => (
									<li key={p.id}>
										<button type="button" className="practice-btn" onClick={() => navigate({ screen: 'new-entry', practiceId: p.id })} data-testid={`practice-${p.id}`}>
											{p.name}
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
					{status.text}. <a href="#/sync">Sync</a>
				</p>
			)}
		</div>
	)
}
