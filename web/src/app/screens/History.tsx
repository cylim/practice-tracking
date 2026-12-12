import { useRef, useState, type TouchEvent } from 'react'
import {
	addDays,
	dayLabel,
	dayTotalMinutes,
	displayPracticeName,
	displayPracticeNameById,
	formatDay,
	formatTime,
	summarizeEntry,
	today,
	type Entry,
	type EntryId,
	type PracticeId,
} from '@practice-tracking/core'
import { CalendarIcon, ChevronRightIcon, Empty, PlusIcon, ScreenHeader, SearchIcon } from '../components'
import { navigate } from '../route'
import { useApp } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'

const SWIPE_ACTION_WIDTH = 84
const PAGE_SIZE = 50

export function History() {
	const app = useApp()
	const { config, index, locale, messages } = app
	const toast = useToast()
	const now = today(useNow())
	const [query, setQuery] = useState('')
	const [practiceFilter, setPracticeFilter] = useState<PracticeId | null>(null)
	const [pageLimit, setPageLimit] = useState(PAGE_SIZE)
	const [swipedId, setSwipedId] = useState<EntryId | null>(null)
	const [dragState, setDragState] = useState<{ id: EntryId; dx: number } | null>(null)
	const touchRef = useRef<{ id: EntryId; x: number; y: number; base: number; lock: 'h' | 'v' | null; dx: number } | null>(null)

	const deleteSwiped = async (entry: Entry) => {
		const name = displayPracticeNameById(config.catalog, entry.practiceId, locale)
		setSwipedId(null)
		try {
			const [deleted] = await app.deleteEntries([entry.entryId])
			if (deleted) {
				const restoreId = deleted.parentRevisionId ?? entry.revisionId
				toast({
					message: messages.entryForm.deletedToast(name),
					action: { label: messages.common.undo, run: () => app.restoreRevision(entry.entryId, restoreId) },
				})
			}
		} catch (error) {
			toast({ message: messages.common.couldNotAction(messages.common.delete), detail: error instanceof Error ? error.message : String(error) })
		}
	}

	const onRowTouchStart = (id: EntryId, e: TouchEvent<HTMLButtonElement>) => {
		const t = e.touches[0]
		if (e.touches.length !== 1 || !t) return
		const base = swipedId === id ? -SWIPE_ACTION_WIDTH : 0
		if (swipedId && swipedId !== id) setSwipedId(null)
		touchRef.current = { id, x: t.clientX, y: t.clientY, base, lock: null, dx: base }
	}

	const onRowTouchMove = (e: TouchEvent<HTMLButtonElement>) => {
		const st = touchRef.current
		const t = e.touches[0]
		if (!st || !t) return
		const dx = t.clientX - st.x
		const dy = t.clientY - st.y
		if (!st.lock) {
			if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
			st.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v'
		}
		if (st.lock !== 'h') return
		const next = Math.max(-SWIPE_ACTION_WIDTH - 12, Math.min(0, st.base + dx))
		st.dx = next
		setDragState({ id: st.id, dx: next })
	}

	const onRowTouchEnd = () => {
		const st = touchRef.current
		touchRef.current = null
		if (!st || st.lock !== 'h') {
			setDragState(null)
			return
		}
		setSwipedId(st.dx < -SWIPE_ACTION_WIDTH / 2 ? st.id : null)
		setDragState(null)
	}

	const usedPracticeIds = index.usedPracticeIds()
	const filterPractices = config.catalog.practices.filter((p) => usedPracticeIds.has(p.id))
	const activeFilter = practiceFilter === null || usedPracticeIds.has(practiceFilter) ? practiceFilter : null

	const needle = query.trim()
	const isFiltering = activeFilter !== null || needle !== ''
	const allDaysCount = index.dayCount
	const page = index.historyPage({
		...(activeFilter !== null ? { practiceId: activeFilter } : {}),
		query: needle,
		limit: pageLimit,
		locale,
	})
	const days = page.days

	const updateQuery = (next: string) => {
		setQuery(next)
		setPageLimit(PAGE_SIZE)
	}
	const updateFilter = (next: PracticeId | null) => {
		setPracticeFilter(next)
		setPageLimit(PAGE_SIZE)
	}

	return (
		<div className="screen" data-testid="screen-history">
			<ScreenHeader
				title={messages.history.title}
				aside={
					<button
						type="button"
						className="btn btn-pill btn-tonal"
						onClick={() => navigate({ screen: 'new-entry', day: addDays(now, -1) })}
						data-testid="history-add-past"
					>
						<CalendarIcon size={14} />
						<span>{messages.history.logPastButton}</span>
					</button>
				}
			>
				<p className="screen-sub">
					{messages.history.entryCount(index.liveCount)}
					{allDaysCount > 0 ? ` · ${messages.history.daysCount(allDaysCount)}` : ''}
				</p>
			</ScreenHeader>

			{index.liveCount > 0 && (
				<div className="history-controls">
					<div className="search-box">
						<SearchIcon size={17} />
						<input
							type="text"
							inputMode="search"
							className="search-input"
							value={query}
							placeholder={messages.history.searchPlaceholder}
							aria-label={messages.history.searchPlaceholder}
							onChange={(e) => updateQuery(e.currentTarget.value)}
							data-testid="history-search"
						/>
						{query && (
							<button type="button" className="search-clear" aria-label={messages.common.clear} onClick={() => updateQuery('')}>
								×
							</button>
						)}
					</div>
					{(filterPractices.length > 1 || activeFilter !== null) && (
						<div className="filter-chips" role="group" aria-label={messages.entryForm.practiceLabel}>
							<button
								type="button"
								className={activeFilter === null ? 'chip chip-active' : 'chip'}
								onClick={() => updateFilter(null)}
								data-testid="history-filter-all"
							>
								{messages.history.filterAll}
							</button>
							{filterPractices.map((p) => (
								<button
									key={p.id}
									type="button"
									className={activeFilter === p.id ? 'chip chip-active' : 'chip'}
									onClick={() => updateFilter(p.id)}
									data-testid={`history-filter-${p.id}`}
								>
									{displayPracticeName(p, locale)}
								</button>
							))}
						</div>
					)}
					{isFiltering && (
						<p className="fine filter-status" data-testid="history-filter-status">
							{messages.history.showingFiltered(page.totalMatches, index.liveCount)}
						</p>
					)}
				</div>
			)}

			{index.liveCount === 0 ? (
				<Empty>{messages.history.empty}</Empty>
			) : days.length === 0 ? (
				<div className="empty-box" data-testid="history-no-matches">
					<p>{messages.history.noFilterMatches}</p>
					<button
						type="button"
						className="btn btn-small"
						onClick={() => {
							updateQuery('')
							updateFilter(null)
						}}
					>
						{messages.history.clearFilters}
					</button>
				</div>
			) : (
				<>
					{days.map(({ day, entries }) => {
						const label = dayLabel(day, now, locale)
						const totalMin = dayTotalMinutes(entries, config.catalog)
						return (
							<section key={day} className="history-day" aria-label={formatDay(day, locale)}>
								<div className="history-date-row">
									<h2 className="history-date">
										<span>{label}</span>
										<span className="history-date-count">{entries.length}</span>
										{totalMin !== null && totalMin > 0 && (
											<span className="history-date-min">· {messages.format.formatDurationShort(totalMin)}</span>
										)}
									</h2>
									<button
										type="button"
										className="day-add-btn"
										aria-label={messages.history.addOnDayAria(label)}
										onClick={() => navigate({ screen: 'new-entry', day })}
										data-testid={`history-add-day-${day}`}
									>
										<PlusIcon size={14} />
									</button>
								</div>
								<ul className="entry-list">
									{entries.map((entry) => {
										const isOpen = swipedId === entry.entryId
										const isDragging = dragState?.id === entry.entryId
										const offset = isDragging ? dragState.dx : isOpen ? -SWIPE_ACTION_WIDTH : 0
										return (
											<li key={entry.entryId} className={isOpen ? 'swipe-row is-swiped' : isDragging ? 'swipe-row is-dragging' : 'swipe-row'}>
												<button
													type="button"
													className="swipe-delete-btn"
													tabIndex={isOpen ? 0 : -1}
													aria-hidden={!isOpen}
													onClick={() => void deleteSwiped(entry)}
													data-testid={`history-delete-${entry.entryId}`}
												>
													{messages.common.delete}
												</button>
												<button
													type="button"
													className={isDragging ? 'entry-row swipe-front swipe-dragging' : 'entry-row swipe-front'}
													style={offset !== 0 ? { transform: `translateX(${offset}px)` } : undefined}
													onTouchStart={(e) => onRowTouchStart(entry.entryId, e)}
													onTouchMove={onRowTouchMove}
													onTouchEnd={onRowTouchEnd}
													onTouchCancel={onRowTouchEnd}
													onClick={() => {
														if (isOpen) {
															setSwipedId(null)
															return
														}
														navigate({ screen: 'edit-entry', entryId: entry.entryId })
													}}
													data-testid={`entry-${entry.entryId}`}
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
										)
									})}
								</ul>
							</section>
						)
					})}
					{page.hasMore && (
						<button
							type="button"
							className="btn section-more"
							onClick={() => setPageLimit((n) => n + PAGE_SIZE)}
							data-testid="history-load-more"
						>
							{messages.history.loadMore(page.totalMatches - page.shownCount)}
						</button>
					)}
				</>
			)}
		</div>
	)
}
