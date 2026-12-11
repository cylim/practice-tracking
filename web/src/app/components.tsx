// Small controls shared by the screens.
import { useId, useState, type ReactNode } from 'react'
import { stepBy, SUPPORTED_LOCALES, type Locale } from '@practice-tracking/core'
import type { Tab } from './route'
import { useApp } from './state'
import { setThemePreference, useTheme, type ThemePreference } from './theme'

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
					onClick={() =>
						void setLocale(loc).catch((error: unknown) => {
							console.error(error)
						})
					}
					data-testid={`lang-${loc}`}
				>
					{labelFor(loc)}
				</button>
			))}
		</div>
	)
}

const THEME_OPTIONS: readonly ThemePreference[] = ['system', 'light', 'dark']

export function ThemeSwitch() {
	const { messages } = useApp()
	const theme = useTheme()
	const labelFor = (pref: ThemePreference) =>
		pref === 'system' ? messages.common.themeSystem : pref === 'light' ? messages.common.themeLight : messages.common.themeDark
	return (
		<div className="segmented segmented-small theme-switch" role="group" aria-label={messages.common.theme}>
			{THEME_OPTIONS.map((pref) => (
				<button
					key={pref}
					type="button"
					className="segment-btn"
					aria-pressed={theme === pref}
					onClick={() => setThemePreference(pref)}
					data-testid={`theme-${pref}`}
				>
					{labelFor(pref)}
				</button>
			))}
		</div>
	)
}

export function FlameIcon({ size = 16, className = 'flame-mark' }: { size?: number; className?: string }) {
	return (
		<svg className={className} viewBox="0 0 16 22" width={size} height={Math.round((size * 22) / 16)} aria-hidden="true">
			<path className="flame-body" d="M8 1.2C10.6 5.6 14.6 9.4 14.6 14.3a6.6 6.6 0 0 1-13.2 0C1.4 9.4 5.4 5.6 8 1.2Z" />
			<path className="flame-core" d="M8 9.5c1.1 1.9 2.7 3.3 2.7 5.2a2.7 2.7 0 0 1-5.4 0c0-1.9 1.6-3.3 2.7-5.2Z" />
		</svg>
	)
}

export function CalendarIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<rect x="3" y="4.5" width="14" height="12.5" rx="2.5" />
			<path d="M6.5 2.5v3M13.5 2.5v3M3 8.5h14" />
		</svg>
	)
}

export function PlusIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
			<path d="M10 4.5v11M4.5 10h11" />
		</svg>
	)
}

export function SearchIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
			<circle cx="9" cy="9" r="5.5" />
			<path d="m13.2 13.2 3.8 3.8" />
		</svg>
	)
}

export function DownloadIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M10 3.5v9M6.5 9.5 10 13l3.5-3.5M4 15.5h12" />
		</svg>
	)
}

export function UploadIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M10 13V4M6.5 7.5 10 4l3.5 3.5M4 15.5h12" />
		</svg>
	)
}

export function ChevronLeftIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M12.5 4.5 7 10l5.5 5.5" />
		</svg>
	)
}

export function ChevronRightIcon({ size = 18 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M7.5 4.5 13 10l-5.5 5.5" />
		</svg>
	)
}

export function SunriseIcon({ size = 14 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M3 14.5h14M6 14.5a4 4 0 0 1 8 0M10 5v2.2M4.8 8.3l1.5 1.5M15.2 8.3l-1.5 1.5" />
		</svg>
	)
}

export function SunIcon({ size = 14 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<circle cx="10" cy="10" r="3.4" />
			<path d="M10 2.8v1.6M10 15.6v1.6M2.8 10h1.6M15.6 10h1.6M4.9 4.9l1.1 1.1M14 14l1.1 1.1M15.1 4.9 14 6M6 14l-1.1 1.1" />
		</svg>
	)
}

export function MoonIcon({ size = 14 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M15.8 12.2A6.2 6.2 0 0 1 7.8 4.2a6.2 6.2 0 1 0 8 8Z" />
		</svg>
	)
}

export function ClockIcon({ size = 14 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<circle cx="10" cy="10" r="6.8" />
			<path d="M10 6.2v4l2.6 1.6" />
		</svg>
	)
}

export function CalendarGridIcon({ size = 14 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<rect x="3" y="4.5" width="14" height="12.5" rx="2.5" />
			<path d="M6.5 2.5v3M13.5 2.5v3M3 8.5h14" />
			<circle cx="7" cy="12" r="0.8" fill="currentColor" stroke="none" />
			<circle cx="10" cy="12" r="0.8" fill="currentColor" stroke="none" />
			<circle cx="13" cy="12" r="0.8" fill="currentColor" stroke="none" />
			<circle cx="7" cy="14.6" r="0.8" fill="currentColor" stroke="none" />
			<circle cx="10" cy="14.6" r="0.8" fill="currentColor" stroke="none" />
		</svg>
	)
}

export function LotusIcon({ size = 15 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M10 3.5c2.2 2.4 3.2 5 3.2 7.5 0 2-1.4 3.8-3.2 4.5-1.8-.7-3.2-2.5-3.2-4.5 0-2.5 1-5.1 3.2-7.5Z" />
			<path d="M6.8 11.4C4.9 9.8 3.6 8.3 3 6.5c-.2 3.3 1.1 6.7 3.8 8.3 1 .6 2.1.8 3.2.7" />
			<path d="M13.2 11.4c1.9-1.6 3.2-3.1 3.8-4.9.2 3.3-1.1 6.7-3.8 8.3-1 .6-2.1.8-3.2.7" />
		</svg>
	)
}

export function LeafIcon({ size = 15 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M16 4c-5.5.4-9.8 3.2-11 9.5-.2 1.2.8 2.2 2 2 6.3-1.2 9.1-5.5 9-11.5Z" />
			<path d="M5.5 14.5 11.5 8.5" />
		</svg>
	)
}

export function ContrastIcon({ size = 16 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<circle cx="10" cy="10" r="6.8" />
			<path d="M10 3.2a6.8 6.8 0 0 1 0 13.6Z" fill="currentColor" stroke="none" opacity="0.22" />
			<path d="M10 3.2v13.6" />
		</svg>
	)
}

export function GlobeIcon({ size = 16 }: { size?: number }) {
	return (
		<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<circle cx="10" cy="10" r="6.8" />
			<path d="M3.4 10h13.2M10 3.2c2 1.9 3 4.3 3 6.8s-1 4.9-3 6.8c-2-1.9-3-4.3-3-6.8s1-4.9 3-6.8Z" />
		</svg>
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

export function ScreenHeader({ title, aside, children }: { title: string; aside?: ReactNode; children?: ReactNode }) {
	return (
		<header className="screen-header">
			<div className="screen-head-top">
				<h1 className="screen-title">{title}</h1>
				{aside}
			</div>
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
		<svg className="tab-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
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
