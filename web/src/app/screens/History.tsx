import { dayLabel, displayPracticeNameById, entriesByDay, formatDay, formatTime, summarizeEntry, today } from '@practice-tracking/core'
import { Empty, ScreenHeader } from '../components'
import { navigate } from '../route'
import { useApp } from '../state'
import { useNow } from '../clock'

export function History() {
	const { config, currentEntries, locale, messages } = useApp()
	const now = today(useNow())
	const days = entriesByDay(currentEntries)

	return (
		<div className="screen" data-testid="screen-history">
			<ScreenHeader title={messages.history.title}>
				<p className="screen-sub">{messages.history.entryCount(currentEntries.length)}</p>
			</ScreenHeader>
			{days.length === 0 && <Empty>{messages.history.empty}</Empty>}
			{days.map(({ day, entries }) => (
				<section key={day} className="history-day" aria-label={formatDay(day, locale)}>
					<h2 className="history-date">
						{dayLabel(day, now, locale)}
						<span className="history-date-count">{entries.length}</span>
					</h2>
					<ul className="entry-list">
						{entries.map((entry) => (
							<li key={entry.entryId}>
								<button type="button" className="entry-row" onClick={() => navigate({ screen: 'edit-entry', entryId: entry.entryId })} data-testid={`entry-${entry.entryId}`}>
									<span className="entry-time">{formatTime(entry.performedAt)}</span>
									<span className="entry-body">
										<span className="entry-practice">{displayPracticeNameById(config.catalog, entry.practiceId, locale)}</span>
										<span className="entry-summary">{summarizeEntry(config.catalog, entry.practiceId, entry.values, locale)}</span>
										{entry.note && <span className="entry-note">{entry.note}</span>}
									</span>
									<svg className="chevron" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
										<path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
									</svg>
								</button>
							</li>
						))}
					</ul>
				</section>
			))}
		</div>
	)
}
