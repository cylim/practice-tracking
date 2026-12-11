import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { addDays, getMessages, today } from '@practice-tracking/core'
import { CalendarIcon, FlameIcon, TabIcon } from './app/components'
import { navigate, useRoute, TABS, type Route, type Tab } from './app/route'
import { EntryForm } from './app/screens/EntryForm'
import { History } from './app/screens/History'
import { NameDevice } from './app/screens/NameDevice'
import { Settings, type CatalogDraft, type CatalogDraftState } from './app/screens/Settings'
import { Stats } from './app/screens/Stats'
import { Sync } from './app/screens/Sync'
import { Today } from './app/screens/Today'
import { AppProvider, cachedWebLocale, useApp } from './app/state'
import { ToastProvider } from './app/toast'

const DESKTOP_MEDIA = '(min-width: 900px)'

function useIsDesktop(): boolean {
	const [desktop, setDesktop] = useState(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_MEDIA).matches : false))
	useEffect(() => {
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
		const mq = window.matchMedia(DESKTOP_MEDIA)
		const update = () => setDesktop(mq.matches)
		update()
		mq.addEventListener('change', update)
		return () => mq.removeEventListener('change', update)
	}, [])
	return desktop
}

const bootMessages = () => getMessages(cachedWebLocale())

export default function App() {
	const boot = bootMessages()
	return (
		<ErrorBoundary>
			<AppProvider
				loading={<div className="splash" aria-busy="true" aria-label={boot.boot.openingLog} />}
				failed={(message) => (
					<Problem title={boot.boot.couldNotOpenTitle}>
						<p>{message}</p>
						<p>{boot.boot.couldNotOpenHint}</p>
					</Problem>
				)}
			>
				<ToastProvider>
					<Shell />
				</ToastProvider>
			</AppProvider>
		</ErrorBoundary>
	)
}

function Shell() {
	const { device, openConflicts, duplicates, messages } = useApp()
	const route = useRoute()
	const isDesktop = useIsDesktop()
	// Unsaved Catalog edits outlive the Settings screen, so a tab switch never discards them.
	const [catalogDraft, setCatalogDraft] = useState<CatalogDraft | null>(null)
	const onForm = route.screen === 'new-entry' || route.screen === 'edit-entry'

	const routeKey = route.screen === 'edit-entry' ? `${route.screen}:${route.entryId}` : route.screen

	useEffect(() => {
		document.title = onForm ? messages.nav.logAPracticeTitle : messages.nav.pageTitle(route.screen as Tab)
	}, [route.screen, onForm, messages])

	useEffect(() => {
		window.scrollTo(0, 0)
	}, [routeKey])

	if (!device) return <NameDevice />

	const alerts = openConflicts.length + duplicates.length
	return (
		<div className={onForm ? 'shell shell-form' : 'shell'}>
			{!onForm && (
				<nav className="tabbar" aria-label={messages.nav.screensLabel}>
					<span className="rail-mark" aria-hidden="true">
						<FlameIcon size={16} className="rail-flame" />
						<span>{messages.appShortName}</span>
					</span>
					{TABS.map((tab) => (
						<a
							key={tab}
							href={`#/${tab}`}
							className="tab"
							aria-current={route.screen === tab ? 'page' : undefined}
							data-testid={`tab-${tab}`}
						>
							<span className="tab-icon-wrap">
								<TabIcon tab={tab} />
							</span>
							<span className="tab-label">{messages.tabs[tab]}</span>
							{tab === 'sync' && alerts > 0 && (
								<span className="tab-badge" aria-label={messages.nav.alertsToReview(alerts)}>
									{alerts}
								</span>
							)}
						</a>
					))}
					{isDesktop && (
						<button
							type="button"
							className="rail-cta"
							onClick={() => navigate({ screen: 'new-entry', day: addDays(today(), -1) })}
							data-testid="rail-log-past"
						>
							<CalendarIcon size={16} />
							<span>{messages.history.logPastButton}</span>
						</button>
					)}
				</nav>
			)}
			<main className="content">
				<Screen route={route} catalogDraft={[catalogDraft, setCatalogDraft]} />
			</main>
		</div>
	)
}

function Screen({ route, catalogDraft }: { route: Route; catalogDraft: CatalogDraftState }) {
	switch (route.screen) {
		case 'today':
			return <Today route={route} />
		case 'history':
			return <History />
		case 'stats':
			return <Stats />
		case 'sync':
			return <Sync />
		case 'settings':
			return <Settings catalogDraft={catalogDraft} />
		case 'new-entry':
		case 'edit-entry':
			return <EntryForm route={route} />
	}
}

function Problem({ title, children }: { title: string; children: ReactNode }) {
	return (
		<main className="problem" role="alert">
			<h1 className="display">{title}</h1>
			{children}
		</main>
	)
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
	state: { error: Error | null } = { error: null }

	static getDerivedStateFromError(error: Error) {
		return { error }
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error(error, info.componentStack)
	}

	render() {
		if (!this.state.error) return this.props.children
		const boot = bootMessages()
		return (
			<Problem title={boot.boot.somethingWrongTitle}>
				<p>{this.state.error.message}</p>
				<p>{boot.boot.somethingWrongHint}</p>
				<button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
					{boot.common.reload}
				</button>
			</Problem>
		)
	}
}
