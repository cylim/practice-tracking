import { useState } from 'react'
import {
	addDays,
	buildHeatmapMonthLabels,
	dayTotalMinutes,
	describeHeatmapCell,
	displayPracticeName,
	displayPracticeNameById,
	findPractice,
	formatDate,
	formatDay,
	formatPeriod,
	heatmap,
	HEATMAP_WEEKS,
	heatmapLevel,
	isCurrentOn,
	isoWeek,
	localDate,
	mandalaProgress,
	mandalaText,
	measureTotalAmount,
	measureTotalName,
	practiceMeasureKeys,
	streak,
	today,
	totals,
	weekStart,
	type Catalog,
	type HeatmapCell,
	type LocalDate,
	type MeasureKey,
	type PeriodTotal,
	type PracticeId,
} from '@practice-tracking/core'
import { ChevronLeftIcon, ChevronRightIcon, Empty, FlameIcon, LotusIcon, PlusIcon, ScreenHeader, Section } from '../components'
import { navigate } from '../route'
import { useApp } from '../state'
import { useNow } from '../clock'

export function Stats() {
	const { config, currentEntries, locale, messages } = useApp()
	const day = today(useNow())
	const practicesWithEntries = config.catalog.practices.filter((p) => currentEntries.some((e) => e.practiceId === p.id))
	const streaks = practicesWithEntries
		.map((p) => ({ practice: p, days: streak(currentEntries, p.id, day) }))
		.sort((a, b) => b.days - a.days)
	const mandalas = config.routines.filter((r) => isCurrentOn(r, day) && r.mandala)

	const activeDayCount = new Set(currentEntries.map((e) => localDate(e.performedAt))).size
	const totalMinutesAll = dayTotalMinutes(currentEntries, config.catalog)

	return (
		<div className="screen" data-testid="screen-stats">
			<ScreenHeader title={messages.stats.title} />

			{currentEntries.length > 0 && (
				<div className="kpi-grid" data-testid="stats-kpis">
					<div className="kpi-card">
						<span className="kpi-val">{currentEntries.length}</span>
						<span className="kpi-label">{messages.stats.overviewEntries}</span>
					</div>
					<div className="kpi-card">
						<span className="kpi-val">{activeDayCount}</span>
						<span className="kpi-label">{messages.stats.overviewActiveDays}</span>
					</div>
					<div className="kpi-card">
						{totalMinutesAll !== null && totalMinutesAll > 0 ? (
							<>
								<span className="kpi-val">{messages.format.formatDurationShort(totalMinutesAll)}</span>
								<span className="kpi-label">{messages.stats.overviewTime}</span>
							</>
						) : (
							<>
								<span className="kpi-val">{practicesWithEntries.length}</span>
								<span className="kpi-label">{messages.stats.overviewPractices}</span>
							</>
						)}
					</div>
				</div>
			)}

			{mandalas.length > 0 && (
				<Section title={messages.stats.mandalasSection}>
					<ul className="mandala-list">
						{mandalas.map((routine) => {
							const progress = mandalaProgress(currentEntries, routine, day)
							if (!progress) return null
							const name = displayPracticeNameById(config.catalog, routine.practiceId, locale)
							const text = mandalaText(progress, locale)
							return (
								<li key={routine.id} className="mandala" data-testid={`mandala-${routine.practiceId}`}>
									<div className="mandala-head">
										<span className="mandala-name">
											<span className="mandala-icon" aria-hidden="true">
												<LotusIcon size={16} />
											</span>
											<span>{name}</span>
										</span>
										<span className="mandala-text">{text}</span>
									</div>
									<div
										className="mandala-bar"
										role="progressbar"
										aria-label={messages.stats.mandalaProgressAria(name)}
										aria-valuemin={0}
										aria-valuemax={progress.days}
										aria-valuenow={progress.met}
									>
										<span className="mandala-elapsed" style={{ width: `${Math.min(100, (progress.day / progress.days) * 100)}%` }} />
										<span className="mandala-met" style={{ width: `${Math.min(100, (progress.met / progress.days) * 100)}%` }} />
									</div>
									<p className="mandala-sub">
										{messages.stats.mandalaSub(progress.met, formatDate(progress.attemptStart, locale), routine.timesPerDay)}
									</p>
								</li>
							)
						})}
					</ul>
				</Section>
			)}

			<Section title={messages.stats.streaksSection}>
				{streaks.length === 0 ? (
					<Empty>{messages.stats.streaksEmpty}</Empty>
				) : (
					<ul className="streak-list">
						{streaks.map(({ practice, days }) => (
							<li key={practice.id} className={days > 0 ? 'streak' : 'streak streak-zero'} data-testid={`streak-${practice.id}`}>
								<span className="streak-num">{days}</span>
								<span className="streak-unit">{messages.stats.streakDayUnit(days)}</span>
								{days > 0 && <FlameIcon size={14} className="streak-flame" />}
								<span className="streak-name">{displayPracticeName(practice, locale)}</span>
							</li>
						))}
					</ul>
				)}
			</Section>

			<Section title={messages.stats.lastWeeksSection(HEATMAP_WEEKS)}>
				<Heatmap cells={heatmap(currentEntries, config.routines, addDays(weekStart(day), -7 * (HEATMAP_WEEKS - 1)), day)} today={day} />
			</Section>

			<Totals
				catalog={config.catalog}
				entriesExist={currentEntries.length > 0}
				weekly={totals(currentEntries, config.catalog, 'week')}
				monthly={totals(currentEntries, config.catalog, 'month')}
				day={day}
			/>
		</div>
	)
}

// ---- Heatmap ----

const CELL = 12
const GAP = 3
const PITCH = CELL + GAP

/** How far each arrow key moves the selected day. Columns are weeks and rows are weekdays. */
const ARROW_DAYS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

function Heatmap({ cells, today: now }: { cells: readonly HeatmapCell[]; today: LocalDate }) {
	const { locale, messages } = useApp()
	// Only days on which a Routine was current are colored by Routines.
	const hasRoutines = cells.some((c) => c.routineShare !== null)
	const [selected, setSelected] = useState<LocalDate>(now)
	const [hovered, setHovered] = useState<LocalDate | null>(null)
	const first = cells[0]
	if (!first) return null
	const start = first.day
	const maxEntries = Math.max(1, ...cells.map((c) => c.entryCount))
	const columns = Math.ceil(cells.length / 7)
	const width = columns * PITCH - GAP
	const height = 7 * PITCH - GAP
	const selectedCell = cells.find((c) => c.day === selected) ?? cells.at(-1)
	const previewCell = (hovered ? cells.find((c) => c.day === hovered) : undefined) ?? selectedCell
	const fullDays = cells.filter((c) => c.routineShare !== null && c.routineShare >= 1).length
	const activeDays = cells.filter((c) => c.entryCount > 0).length
	const monthLabels = buildHeatmapMonthLabels(start, columns, locale)

	return (
		<div className="heatmap">
			<div className="heatmap-grid">
				<div className="heatmap-months" aria-hidden="true">
					{monthLabels.map((m) => (
						<span
							key={m.col}
							style={m.col >= columns - 2 ? { right: 0 } : { left: `${((m.col * PITCH) / width) * 100}%` }}
						>
							{m.text}
						</span>
					))}
				</div>
				<div className="heatmap-days" aria-hidden="true">
					{messages.stats.heatmapWeekdays.map((d, i) => (
						<span key={i}>{d}</span>
					))}
				</div>
				<svg
					className="heatmap-svg"
					viewBox={`0 0 ${width} ${height}`}
					role="radiogroup"
					aria-label={messages.stats.heatmapAria(HEATMAP_WEEKS, activeDays, hasRoutines, fullDays)}
					onPointerLeave={() => setHovered(null)}
				>
					{cells.map((cell, i) => {
						const col = Math.floor(i / 7)
						const row = i % 7
						const label = describeHeatmapCell(cell, locale)
						return (
							<rect
								key={cell.day}
								x={col * PITCH}
								y={row * PITCH}
								width={CELL}
								height={CELL}
								rx={2.5}
								className={`hm hm-${heatmapLevel(cell, maxEntries)}${cell.day === now ? ' hm-today' : ''}${cell.day === selected ? ' hm-selected' : ''}`}
								role="radio"
								aria-checked={cell === selectedCell}
								aria-label={label}
								// The selected day is the one Tab stop. Arrow keys move among the others.
								tabIndex={cell === selectedCell ? 0 : -1}
								onPointerEnter={() => setHovered(cell.day)}
								onPointerDown={() => {
									setHovered(null)
									setSelected(cell.day)
								}}
								onKeyDown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault()
										setHovered(null)
										setSelected(cell.day)
										return
									}
									const move = ARROW_DAYS[e.key]
									if (move === undefined) return
									e.preventDefault()
									const next = cells[i + move]
									if (!next) return
									setHovered(null)
									setSelected(next.day)
									const target = e.currentTarget.parentElement?.children.item(i + move)
									if (target instanceof SVGElement) target.focus()
								}}
							>
								<title>{label}</title>
							</rect>
						)
					})}
				</svg>
			</div>
			<div className="heatmap-bar">
				<p className="heatmap-readout" aria-live="polite">
					{previewCell ? describeHeatmapCell(previewCell, locale) : ''}
				</p>
				{selectedCell && (
					<button
						type="button"
						className="btn btn-pill btn-tonal heatmap-log-btn"
						onClick={() => navigate({ screen: 'new-entry', day: selectedCell.day })}
						data-testid="heatmap-log-day"
					>
						<PlusIcon size={13} />
						<span>{messages.stats.heatmapLogForDay(formatDay(selectedCell.day, locale))}</span>
					</button>
				)}
			</div>
			<div className="heatmap-legend">
				<span>{messages.stats.heatmapLess}</span>
				{[0, 1, 2, 3, 4].map((n) => (
					<svg key={n} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
						<rect width="12" height="12" rx="2.5" className={`hm hm-${n}`} />
					</svg>
				))}
				<span>{messages.stats.heatmapMore}</span>
			</div>
			<p className="fine">{hasRoutines ? messages.stats.heatmapFootnoteWithRoutines : messages.stats.heatmapFootnoteWithoutRoutines}</p>
		</div>
	)
}

// ---- Totals ----

function Totals({
	catalog,
	weekly,
	monthly,
	day,
	entriesExist,
}: {
	catalog: Catalog
	weekly: readonly PeriodTotal[]
	monthly: readonly PeriodTotal[]
	day: LocalDate
	entriesExist: boolean
}) {
	const { locale, messages } = useApp()
	const [by, setBy] = useState<'week' | 'month'>('week')
	const current = by === 'week' ? isoWeek(day) : day.slice(0, 7)
	const rows = by === 'week' ? weekly : monthly
	const periods = [...new Set([...rows.map((r) => r.period), current])].sort()
	const [picked, setPicked] = useState<{ week: string; month: string }>({ week: isoWeek(day), month: day.slice(0, 7) })
	const period = periods.includes(picked[by]) ? picked[by] : current
	const index = periods.indexOf(period)
	const go = (delta: number) => {
		const next = periods[index + delta]
		if (next) setPicked((p) => ({ ...p, [by]: next }))
	}
	const rank = (id: PracticeId) => {
		const idx = catalog.practices.findIndex((p) => p.id === id)
		return idx === -1 ? Number.MAX_SAFE_INTEGER : idx
	}
	const inPeriod = rows
		.filter((r) => r.period === period)
		.sort((a, b) => rank(a.practiceId) - rank(b.practiceId) || (a.practiceId < b.practiceId ? -1 : a.practiceId > b.practiceId ? 1 : 0))
	const maxEntries = Math.max(1, ...inPeriod.map((r) => r.entries))

	return (
		<Section
			title={messages.stats.totalsSection}
			aside={
				<div className="segmented segmented-small" role="group" aria-label={messages.stats.totalsByAria}>
					{(['week', 'month'] as const).map((b) => (
						<button key={b} type="button" className="segment-btn" aria-pressed={by === b} onClick={() => setBy(b)} data-testid={`totals-${b}`}>
							{b === 'week' ? messages.stats.week : messages.stats.month}
						</button>
					))}
				</div>
			}
		>
			<div className="period-nav">
				<button type="button" className="icon-btn" onClick={() => go(-1)} disabled={index <= 0} aria-label={messages.stats.prevPeriod(by)}>
					<ChevronLeftIcon size={20} />
				</button>
				<span className="period-name" data-testid="totals-period">
					{formatPeriod(period, locale)}
				</span>
				<button type="button" className="icon-btn" onClick={() => go(1)} disabled={index >= periods.length - 1} aria-label={messages.stats.nextPeriod(by)}>
					<ChevronRightIcon size={20} />
				</button>
			</div>
			{inPeriod.length === 0 ? (
				<Empty>{entriesExist ? messages.stats.totalsEmptyPeriod(formatPeriod(period, locale)) : messages.stats.totalsEmptyAll}</Empty>
			) : (
				<ul className="totals-list">
					{inPeriod.map((row) => {
						const practice = findPractice(catalog, row.practiceId)
						const order = practice ? practiceMeasureKeys(practice) : []
						const keys = [...order.filter((k) => k in row.sums), ...Object.keys(row.sums).filter((k) => !order.includes(k as MeasureKey))] as MeasureKey[]
						return (
							<li key={row.practiceId} className="total" data-testid={`total-${row.practiceId}`}>
								<div className="total-head">
									<span className="total-name">{displayPracticeNameById(catalog, row.practiceId, locale)}</span>
									<span className="total-figure">
										{messages.stats.totalEntries(row.entries)}
										{row.minutes !== null && <span className="total-minutes"> · {messages.stats.totalMinutesShort(row.minutes)}</span>}
									</span>
								</div>
								<div className="total-bar" aria-hidden="true">
									<span style={{ width: `${(row.entries / maxEntries) * 100}%` }} />
								</div>
								{keys.length > 0 && (
									<dl className="total-sums">
										{keys.map((k) => (
											<div key={k} className="total-sum">
												<dt>{measureTotalName(catalog, k, locale)}</dt>
												<dd>{measureTotalAmount(catalog, k, row.sums[k] ?? 0, locale)}</dd>
											</div>
										))}
									</dl>
								)}
							</li>
						)
					})}
				</ul>
			)}
		</Section>
	)
}
