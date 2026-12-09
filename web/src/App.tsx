import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { getMessages } from '@practice-tracking/core'
import { TabIcon } from './app/components'
import { useRoute, TABS, type Route, type Tab } from './app/route'
import { EntryForm } from './app/screens/EntryForm'
import { History } from './app/screens/History'
import { NameDevice } from './app/screens/NameDevice'
import { Settings, type CatalogDraft, type CatalogDraftState } from './app/screens/Settings'
import { Stats } from './app/screens/Stats'
import { Sync } from './app/screens/Sync'
import { Today } from './app/screens/Today'
import { AppProvider, cachedWebLocale, useApp } from './app/state'
import { ToastProvider } from './app/toast'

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
	// Unsaved Catalog edits outlive the Settings screen, so a tab switch never discards them.
	const [catalogDraft, setCatalogDraft] = useState<CatalogDraft | null>(null)
	const onForm = route.screen === 'new-entry' || route.screen === 'edit-entry'

	useEffect(() => {
		document.title = onForm ? messages.nav.logAPracticeTitle : messages.nav.pageTitle(route.screen as Tab)
		window.scrollTo(0, 0)
	}, [route.screen, onForm, messages])

	if (!device) return <NameDevice />

	const alerts = openConflicts.length + duplicates.length
	return (
		<div className={onForm ? 'shell shell-form' : 'shell'}>
			{!onForm && (
				<nav className="tabbar" aria-label={messages.nav.screensLabel}>
					<span className="rail-mark" aria-hidden="true">
						{messages.appShortName}
					</span>
					{TABS.map((tab) => (
						<a
							key={tab}
							href={`#/${tab}`}
							className="tab"
							aria-current={route.screen === tab ? 'page' : undefined}
							data-testid={`tab-${tab}`}
						>
							<TabIcon tab={tab} />
							<span className="tab-label">{messages.tabs[tab]}</span>
							{tab === 'sync' && alerts > 0 && (
								<span className="tab-badge" aria-label={messages.nav.alertsToReview(alerts)}>
									{alerts}
								</span>
							)}
						</a>
					))}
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
			return <Today />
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
