import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { TabIcon } from './app/components'
import { useRoute, TABS, type Route, type Tab } from './app/route'
import { EntryForm } from './app/screens/EntryForm'
import { History } from './app/screens/History'
import { NameDevice } from './app/screens/NameDevice'
import { Settings, type CatalogDraft, type CatalogDraftState } from './app/screens/Settings'
import { Stats } from './app/screens/Stats'
import { Sync } from './app/screens/Sync'
import { Today } from './app/screens/Today'
import { AppProvider, useApp } from './app/state'
import { ToastProvider } from './app/toast'

const TAB_LABELS: Readonly<Record<Tab, string>> = {
	today: 'Today',
	history: 'History',
	stats: 'Stats',
	sync: 'Sync',
	settings: 'Settings',
}

export default function App() {
	return (
		<ErrorBoundary>
			<AppProvider
				loading={<div className="splash" aria-busy="true" aria-label="Opening your Log" />}
				failed={(message) => (
					<Problem title="Could not open your Log">
						<p>{message}</p>
						<p>This app keeps your Log in this browser's storage. Private browsing or blocked site data can stop it from opening.</p>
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
	const { device, openConflicts, duplicates } = useApp()
	const route = useRoute()
	// Unsaved Catalog edits outlive the Settings screen, so a tab switch never discards them.
	const [catalogDraft, setCatalogDraft] = useState<CatalogDraft | null>(null)
	const onForm = route.screen === 'new-entry' || route.screen === 'edit-entry'

	useEffect(() => {
		document.title = onForm ? 'Log a Practice' : `${TAB_LABELS[route.screen as Tab]} · Practice tracking`
		window.scrollTo(0, 0)
	}, [route.screen, onForm])

	if (!device) return <NameDevice />

	const alerts = openConflicts.length + duplicates.length
	return (
		<div className={onForm ? 'shell shell-form' : 'shell'}>
			{!onForm && (
				<nav className="tabbar" aria-label="Screens">
					<span className="rail-mark" aria-hidden="true">
						Practice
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
							<span className="tab-label">{TAB_LABELS[tab]}</span>
							{tab === 'sync' && alerts > 0 && (
								<span className="tab-badge" aria-label={`${alerts} to review`}>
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
		return (
			<Problem title="Something went wrong">
				<p>{this.state.error.message}</p>
				<p>Your Log is safe in this browser. Reload to try again.</p>
				<button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
					Reload
				</button>
			</Problem>
		)
	}
}
