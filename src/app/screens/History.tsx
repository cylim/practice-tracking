import { findPractice } from '../../domain/catalog'
import { entriesByDay, today } from '../../domain/entries'
import type { LocalDate } from '../../domain/types'
import { Empty, ScreenHeader } from '../components'
import { addDays, formatDay, formatTime, plural, summarizeEntry } from '../format'
import { navigate } from '../route'
import { useApp } from '../state'
import { useNow } from '../clock'

function dayLabel(day: LocalDate, now: LocalDate): string {
	if (day === now) return 'Today'
	if (day === addDays(now, -1)) return 'Yesterday'
	return formatDay(day)
}

export function History() {
	const { config, currentEntries } = useApp()
	const now = today(useNow())
	const days = entriesByDay(currentEntries)

	return (
		<div className="screen" data-testid="screen-history">
			<ScreenHeader title="History">
				<p className="screen-sub">{plural(currentEntries.length, 'Entry', 'Entries')}</p>
			</ScreenHeader>
			{days.length === 0 && <Empty>Entries you log appear here, newest first.</Empty>}
			{days.map(({ day, entries }) => (
				<section key={day} className="history-day" aria-label={formatDay(day)}>
					<h2 className="history-date">
						{dayLabel(day, now)}
						<span className="history-date-count">{entries.length}</span>
					</h2>
					<ul className="entry-list">
						{entries.map((entry) => {
							const practice = findPractice(config.catalog, entry.practiceId)
							return (
								<li key={entry.entryId}>
									<button type="button" className="entry-row" onClick={() => navigate({ screen: 'edit-entry', entryId: entry.entryId })} data-testid={`entry-${entry.entryId}`}>
										<span className="entry-time">{formatTime(entry.performedAt)}</span>
										<span className="entry-body">
											<span className="entry-practice">{practice?.name ?? entry.practiceId}</span>
											<span className="entry-summary">{summarizeEntry(config.catalog, entry.practiceId, entry.values)}</span>
											{entry.note && <span className="entry-note">{entry.note}</span>}
										</span>
										<svg className="chevron" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
											<path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
										</svg>
									</button>
								</li>
							)
						})}
					</ul>
				</section>
			))}
		</div>
	)
}
