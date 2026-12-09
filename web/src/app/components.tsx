// Small controls shared by the screens.
import { useId, useState, type ReactNode } from 'react'
import { stepBy, SUPPORTED_LOCALES, type Locale } from '@practice-tracking/core'
import type { Tab } from './route'
import { useApp } from './state'

/** One lamp flame per Routine target slot: lit when that slot is done. */
export function Flames({ done, target }: { done: number; target: number }) {
	// Only a flame lit since the last render kindles, so opening a screen does not replay it.
	const [seen, setSeen] = useState(done)
	const [kindleFrom, setKindleFrom] = useState(done)
	if (seen !== done) {
		setSeen(done)
		setKindleFrom(seen)
	}
	if (target > 8) return null
	const className = (i: number) => (i >= done ? 'flame' : i >= kindleFrom ? 'flame lit kindle' : 'flame lit')
	return (
		<span className="flames" aria-hidden="true">
			{Array.from({ length: target }, (_, i) => (
				<svg key={i} className={className(i)} viewBox="0 0 16 22" width="16" height="22">
					<path className="flame-body" d="M8 1.2C10.6 5.6 14.6 9.4 14.6 14.3a6.6 6.6 0 0 1-13.2 0C1.4 9.4 5.4 5.6 8 1.2Z" />
					<path className="flame-core" d="M8 9.5c1.1 1.9 2.7 3.3 2.7 5.2a2.7 2.7 0 0 1-5.4 0c0-1.9 1.6-3.3 2.7-5.2Z" />
				</svg>
			))}
		</span>
	)
}

export function LanguageSwitch() {
	const { locale, messages, setLocale } = useApp()
	const labelFor = (loc: Locale) => (loc === 'en' ? messages.common.english : messages.common.chinese)
	return (
		<div className="segmented segmented-small lang-switch" role="group" aria-label={messages.common.language}>
			{SUPPORTED_LOCALES.map((loc) => (
				<button
					key={loc}
					type="button"
					className="segment-btn"
					aria-pressed={locale === loc}
					onClick={() => void setLocale(loc)}
					data-testid={`lang-${loc}`}
				>
					{labelFor(loc)}
				</button>
			))}
		</div>
	)
}

export function Stepper({
	label,
	value,
	onChange,
	testId,
	min = 0,
}: {
	label: string
	/** Undefined means not recorded, shown as an empty field. */
	value: number | undefined
	onChange: (value: number | undefined) => void
	testId: string
	min?: number
}) {
	const id = useId()
	const { messages } = useApp()
	const current = value ?? 0
	return (
		<div className="field-row">
			<label htmlFor={id} className="field-label">
				{label}
			</label>
			<div className="stepper">
				<button
					type="button"
					className="stepper-btn"
					aria-label={messages.entryForm.stepperOneLess(label)}
					disabled={current <= min}
					onClick={() => onChange(Math.max(min, stepBy(current, -1)))}
				>
					<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
						<path d="M5 10h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
					</svg>
				</button>
				<input
					id={id}
					className="stepper-input"
					type="number"
					inputMode="decimal"
					min={min}
					// A Log CSV can carry decimals such as 15.5 minutes. step="any" keeps native validation from blocking the save.
					step="any"
					value={value ?? ''}
					data-testid={testId}
					onChange={(e) => {
						const text = e.currentTarget.value
						if (text === '') return onChange(undefined)
						const n = Number(text)
						if (Number.isFinite(n) && n >= min) onChange(n)
					}}
					onFocus={(e) => e.currentTarget.select()}
				/>
				<button
					type="button"
					className="stepper-btn"
					aria-label={messages.entryForm.stepperOneMore(label)}
					onClick={() => onChange(stepBy(current, 1))}
				>
					<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
						<path d="M5 10h10M10 5v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
					</svg>
				</button>
			</div>
		</div>
	)
}

/** A segmented choice among allowed values, such as Naga Kriya's 4, 6, 8. Radio inputs underneath. */
export function Choice({
	label,
	options,
	value,
	onChange,
	testId,
}: {
	label: string
	options: readonly number[]
	value: number | undefined
	onChange: (value: number) => void
	testId: string
}) {
	const name = useId()
	return (
		<fieldset className="field-row choice" data-testid={testId}>
			<legend className="field-label">{label}</legend>
			<div className="segmented">
				{options.map((option) => (
					<label key={option} className="segment">
						<input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} data-testid={`${testId}-${option}`} />
						<span>{option}</span>
					</label>
				))}
			</div>
		</fieldset>
	)
}

export function DoneCheck({ label, value, onChange, testId }: { label: string; value: number | undefined; onChange: (value: 0 | 1) => void; testId: string }) {
	return (
		<label className="field-row done-check">
			<span className="field-label">{label}</span>
			<input type="checkbox" checked={value === 1} onChange={(e) => onChange(e.currentTarget.checked ? 1 : 0)} data-testid={testId} />
			<span className="check-box" aria-hidden="true">
				<svg viewBox="0 0 20 20" width="18" height="18">
					<path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
				</svg>
			</span>
		</label>
	)
}

export function ScreenHeader({ title, children }: { title: string; children?: ReactNode }) {
	return (
		<header className="screen-header">
			<h1 className="screen-title">{title}</h1>
			{children}
		</header>
	)
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
	const id = useId()
	return (
		<section className="section" aria-labelledby={id}>
			<div className="section-head">
				<h2 id={id} className="section-title">
					{title}
				</h2>
				{aside}
			</div>
			{children}
		</section>
	)
}

export function Empty({ children }: { children: ReactNode }) {
	return <p className="empty">{children}</p>
}

const TAB_ICONS: Readonly<Record<Tab, ReactNode>> = {
	today: (
		<>
			<path d="M3 17h18M6.5 17a5.5 5.5 0 0 1 11 0" />
			<path d="M12 5.5v2.5M5.2 9.2l1.7 1.7M18.8 9.2l-1.7 1.7M3 20.5h18" />
		</>
	),
	history: (
		<>
			<path d="M8 6h12M8 12h12M8 18h12" />
			<circle cx="4" cy="6" r="1" />
			<circle cx="4" cy="12" r="1" />
			<circle cx="4" cy="18" r="1" />
		</>
	),
	stats: (
		<>
			<rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
			<rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
			<rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
			<rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
		</>
	),
	sync: (
		<>
			<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5" />
		</>
	),
	settings: (
		<>
			<path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
			<circle cx="15" cy="7" r="2" />
			<circle cx="9" cy="17" r="2" />
		</>
	),
}

export function TabIcon({ tab }: { tab: Tab }) {
	return (
		<svg className="tab-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
			{TAB_ICONS[tab]}
		</svg>
	)
}

export function WarningNote({ children, testId }: { children: ReactNode; testId?: string }) {
	return (
		<p className="note-warn" role="note" data-testid={testId}>
			<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
				<path d="M10 2.5 18.5 17h-17L10 2.5Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
				<path d="M10 8v4M10 14.2v.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
			</svg>
			<span>{children}</span>
		</p>
	)
}
