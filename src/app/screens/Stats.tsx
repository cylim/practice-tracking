import { useState } from 'react'
import { findPractice, practiceMeasureKeys } from '../../domain/catalog'
import { isoWeek, today } from '../../domain/entries'
import { isCurrentOn } from '../../domain/routines'
import { heatmap, mandalaProgress, streak, totals, type HeatmapCell, type PeriodTotal } from '../../domain/stats'
import type { Catalog, LocalDate, MeasureKey } from '../../domain/types'
import { Empty, ScreenHeader, Section } from '../components'
import { addDays, formatDate, formatDay, formatPeriod, mandalaText, plural, resolveMeasure, UNIT_LABELS, unitAmount, weekStart } from '../format'
import { useApp } from '../state'
import { useNow } from '../clock'

const WEEKS = 26

export function Stats() {
	const { config, currentEntries } = useApp()
	const day = today(useNow())
	const practicesWithEntries = config.catalog.practices.filter((p) => currentEntries.some((e) => e.practiceId === p.id))
	const streaks = practicesWithEntries
		.map((p) => ({ practice: p, days: streak(currentEntries, p.id, day) }))
		.sort((a, b) => b.days - a.days)
	const mandalas = config.routines.filter((r) => isCurrentOn(r, day) && r.mandala)

	return (
		<div className="screen" data-testid="screen-stats">
			<ScreenHeader title="Stats" />

			{mandalas.length > 0 && (
				<Section title="Mandalas">
					<ul className="mandala-list">
						{mandalas.map((routine) => {
							const progress = mandalaProgress(currentEntries, routine, day)
							const practice = findPractice(config.catalog, routine.practiceId)
							if (!progress) return null
							const text = mandalaText(progress)
							return (
								<li key={routine.id} className="mandala" data-testid={`mandala-${routine.practiceId}`}>
									<div className="mandala-head">
										<span className="mandala-name">{practice?.name ?? routine.practiceId}</span>
										<span className="mandala-text">{text}</span>
									</div>
									<div
										className="mandala-bar"
										role="progressbar"
										aria-label={`${practice?.name ?? routine.practiceId} Mandala, days met`}
										aria-valuemin={0}
										aria-valuemax={progress.days}
										aria-valuenow={progress.met}
									>
										<span className="mandala-elapsed" style={{ width: `${Math.min(100, (progress.day / progress.days) * 100)}%` }} />
										<span className="mandala-met" style={{ width: `${Math.min(100, (progress.met / progress.days) * 100)}%` }} />
									</div>
									<p className="mandala-sub">
										{plural(progress.met, 'day')} met since {formatDate(progress.attemptStart)}, {routine.timesPerDay} a day
									</p>
								</li>
							)
						})}
					</ul>
				</Section>
			)}

			<Section title="Streaks">
				{streaks.length === 0 ? (
					<Empty>A Streak counts the days in a row, ending today, with at least one Entry of a Practice.</Empty>
				) : (
					<ul className="streak-list">
						{streaks.map(({ practice, days }) => (
							<li key={practice.id} className={days > 0 ? 'streak' : 'streak streak-zero'} data-testid={`streak-${practice.id}`}>
								<span className="streak-num">{days}</span>
								<span className="streak-unit">{days === 1 ? 'day' : 'days'}</span>
								<span className="streak-name">{practice.name}</span>
							</li>
						))}
					</ul>
				)}
			</Section>

			<Section title="Last 26 weeks">
				<Heatmap cells={heatmap(currentEntries, config.routines, addDays(weekStart(day), -7 * (WEEKS - 1)), day)} today={day} />
			</Section>

			<Totals catalog={config.catalog} entriesExist={currentEntries.length > 0} weekly={totals(currentEntries, config.catalog, 'week')} monthly={totals(currentEntries, config.catalog, 'month')} day={day} />
		</div>
	)
}

// ---- Heatmap ----

const CELL = 12
const GAP = 3
const PITCH = CELL + GAP
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** 0 for nothing, then 1 to 4. A full day of Routines is always the darkest step. */
function level(cell: HeatmapCell, maxEntries: number): number {
	const share = cell.routineShare ?? (cell.entryCount > 0 ? Math.min(1, cell.entryCount / Math.max(1, maxEntries)) : 0)
	if (share <= 0) return 0
	if (share >= 1) return 4
	return Math.min(3, Math.ceil(share * 3))
}

/** How far each arrow key moves the selected day. Columns are weeks and rows are weekdays. */
const ARROW_DAYS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

function describeCell(cell: HeatmapCell): string {
	const entries = plural(cell.entryCount, 'Entry', 'Entries')
	if (cell.routineShare === null) return `${formatDay(cell.day)}: ${entries}, no Routines`
	const share = cell.routineShare >= 1 ? 'all Routines met' : `${Math.round(cell.routineShare * 100)}% of Routines met`
	return `${formatDay(cell.day)}: ${share}, ${entries}`
}

function Heatmap({ cells, today: now }: { cells: readonly HeatmapCell[]; today: LocalDate }) {
	// Only days on which a Routine was current are colored by Routines.
	const hasRoutines = cells.some((c) => c.routineShare !== null)
	const [selected, setSelected] = useState<LocalDate>(now)
	const first = cells[0]
	if (!first) return null
	const start = first.day
	const maxEntries = Math.max(1, ...cells.map((c) => c.entryCount))
	const columns = Math.ceil(cells.length / 7)
	const width = columns * PITCH - GAP
	const height = 7 * PITCH - GAP
	const selectedCell = cells.find((c) => c.day === selected) ?? cells.at(-1)
	const fullDays = cells.filter((c) => c.routineShare !== null && c.routineShare >= 1).length
	const activeDays = cells.filter((c) => c.entryCount > 0).length

	const monthLabels: { x: number; text: string }[] = []
	for (let col = 0; col < columns; col++) {
		const monday = addDays(start, col * 7)
		const month = Number(monday.slice(5, 7))
		const prev = col === 0 ? null : Number(addDays(monday, -7).slice(5, 7))
		if (prev !== month && (col > 0 || Number(monday.slice(8, 10)) <= 7)) monthLabels.push({ x: col * PITCH, text: MONTHS[month - 1] ?? '' })
	}

	return (
		<div className="heatmap">
			<div className="heatmap-grid">
			<div className="heatmap-months" aria-hidden="true">
				{monthLabels.map((m) => (
					<span key={m.x} style={{ left: `${(m.x / width) * 100}%` }}>
						{m.text}
					</span>
				))}
			</div>
			<div className="heatmap-days" aria-hidden="true">
				{['Mon', '', 'Wed', '', 'Fri', '', ''].map((d, i) => (
					<span key={i}>{d}</span>
				))}
			</div>
			<svg
				className="heatmap-svg"
				viewBox={`0 0 ${width} ${height}`}
				role="radiogroup"
				aria-label={`Last ${WEEKS} weeks: ${plural(activeDays, 'day')} with Entries${hasRoutines ? `, ${plural(fullDays, 'day')} with every Routine met` : ''}.`}
				onPointerLeave={() => setSelected(now)}
			>
				{cells.map((cell, i) => {
					const col = Math.floor(i / 7)
					const row = i % 7
					return (
						<rect
							key={cell.day}
							x={col * PITCH}
							y={row * PITCH}
							width={CELL}
							height={CELL}
							rx={2.5}
							className={`hm hm-${level(cell, maxEntries)}${cell.day === now ? ' hm-today' : ''}${cell.day === selected ? ' hm-selected' : ''}`}
							role="radio"
							aria-checked={cell === selectedCell}
							aria-label={describeCell(cell)}
							// The selected day is the one Tab stop. Arrow keys move among the others.
							tabIndex={cell === selectedCell ? 0 : -1}
							onPointerEnter={() => setSelected(cell.day)}
							onPointerDown={() => setSelected(cell.day)}
							onKeyDown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.preventDefault()
									setSelected(cell.day)
									return
								}
								const move = ARROW_DAYS[e.key]
								if (move === undefined) return
								e.preventDefault()
								const next = cells[i + move]
								if (!next) return
								setSelected(next.day)
								const target = e.currentTarget.parentElement?.children.item(i + move)
								if (target instanceof SVGElement) target.focus()
							}}
						>
							<title>{describeCell(cell)}</title>
						</rect>
					)
				})}
			</svg>
			</div>
			<p className="heatmap-readout" aria-live="polite">
				{selectedCell ? describeCell(selectedCell) : ''}
			</p>
			<div className="heatmap-legend">
				<span>Less</span>
				{[0, 1, 2, 3, 4].map((n) => (
					<svg key={n} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
						<rect width="12" height="12" rx="2.5" className={`hm hm-${n}`} />
					</svg>
				))}
				<span>More</span>
			</div>
			<p className="fine">
				{hasRoutines
					? 'Color shows the share of Routines met each day. Days without a Routine show how many Entries you logged.'
					: 'Color shows how many Entries you logged each day. Add a Routine to see the share met instead.'}
			</p>
		</div>
	)
}

// ---- Totals ----

function measureName(catalog: Catalog, key: MeasureKey): string {
	const ref = resolveMeasure(catalog, key)
	if (!ref) return key
	const unit = ref.measure.kind === 'done' ? 'Done' : UNIT_LABELS[ref.measure.unit]
	if (!ref.step) return unit
	return ref.step.measures.length > 1 ? `${ref.step.name}, ${unit.toLowerCase()}` : ref.step.name
}

function measureAmount(catalog: Catalog, key: MeasureKey, sum: number): string {
	const ref = resolveMeasure(catalog, key)
	if (!ref) return String(sum)
	if (ref.measure.kind === 'done') return `${sum} done`
	return unitAmount(sum, ref.measure.unit)
}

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
	const inPeriod = rows
		.filter((r) => r.period === period)
		.sort((a, b) => catalog.practices.findIndex((p) => p.id === a.practiceId) - catalog.practices.findIndex((p) => p.id === b.practiceId))
	const maxEntries = Math.max(1, ...inPeriod.map((r) => r.entries))

	return (
		<Section
			title="Totals"
			aside={
				<div className="segmented segmented-small" role="group" aria-label="Totals by">
					{(['week', 'month'] as const).map((b) => (
						<button key={b} type="button" className="segment-btn" aria-pressed={by === b} onClick={() => setBy(b)} data-testid={`totals-${b}`}>
							{b === 'week' ? 'Week' : 'Month'}
						</button>
					))}
				</div>
			}
		>
			<div className="period-nav">
				<button type="button" className="icon-btn" onClick={() => go(-1)} disabled={index <= 0} aria-label={`Previous ${by}`}>
					<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
						<path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
					</svg>
				</button>
				<span className="period-name" data-testid="totals-period">
					{formatPeriod(period)}
				</span>
				<button type="button" className="icon-btn" onClick={() => go(1)} disabled={index >= periods.length - 1} aria-label={`Next ${by}`}>
					<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
						<path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
					</svg>
				</button>
			</div>
			{inPeriod.length === 0 ? (
				<Empty>{entriesExist ? `No Entries in ${formatPeriod(period)}.` : 'Totals appear once you log Entries.'}</Empty>
			) : (
				<ul className="totals-list">
					{inPeriod.map((row) => {
						const practice = findPractice(catalog, row.practiceId)
						const order = practice ? practiceMeasureKeys(practice) : []
						const keys = [...order.filter((k) => k in row.sums), ...Object.keys(row.sums).filter((k) => !order.includes(k as MeasureKey))] as MeasureKey[]
						return (
							<li key={row.practiceId} className="total" data-testid={`total-${row.practiceId}`}>
								<div className="total-head">
									<span className="total-name">{practice?.name ?? row.practiceId}</span>
									<span className="total-figure">
										{plural(row.entries, 'Entry', 'Entries')}
										{row.minutes !== null && <span className="total-minutes"> · {Math.round(row.minutes)} min</span>}
									</span>
								</div>
								<div className="total-bar" aria-hidden="true">
									<span style={{ width: `${(row.entries / maxEntries) * 100}%` }} />
								</div>
								{keys.length > 0 && (
									<dl className="total-sums">
										{keys.map((k) => (
											<div key={k} className="total-sum">
												<dt>{measureName(catalog, k)}</dt>
												<dd>{measureAmount(catalog, k, row.sums[k] ?? 0)}</dd>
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
