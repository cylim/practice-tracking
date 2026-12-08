import { useRef, useState, type ChangeEvent } from 'react'
import { findPractice } from '../../domain/catalog'
import type { Catalog, EntryId, MeasureKey, Revision } from '../../domain/types'
import type { Conflict, DuplicatePair, FieldChange, ImportPlan } from '../../log/merge'
import { Empty, ScreenHeader, Section, WarningNote } from '../components'
import { describeChange, exportStatus, formatDateTime, formatRecordedAt, plural, summarizeEntry } from '../format'
import { useApp, type ConfigImportPreview, type LogImportPreview } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function Sync() {
	const app = useApp()
	const toast = useToast()
	const now = useNow()
	const status = exportStatus(app.device?.lastExportedAt ?? null, app.currentEntries.length, now)
	const resolved = app.conflicts.filter((c) => !app.openConflicts.includes(c))

	return (
		<div className="screen" data-testid="screen-sync">
			<ScreenHeader title="Sync">
				<p className="screen-sub">Move your Log and Config between devices as files.</p>
			</ScreenHeader>

			<Section title="Export">
				<p className={status.due ? 'export-line export-line-due' : 'export-line'} data-testid="export-status">
					{status.text}
				</p>
				<div className="button-stack">
					<button
						type="button"
						className="btn btn-primary"
						data-testid="export-log"
						onClick={() =>
							app
								.exportLog()
								.then(() => toast({ message: 'Exported Log CSV' }))
								.catch((e: unknown) => toast({ message: 'Export failed', detail: message(e) }))
						}
					>
						Export Log CSV
					</button>
					<button
						type="button"
						className="btn"
						data-testid="export-config"
						onClick={() => {
							try {
								app.exportConfig()
								toast({ message: 'Exported Config JSON' })
							} catch (e) {
								toast({ message: 'Export failed', detail: message(e) })
							}
						}}
					>
						Export Config JSON
					</button>
				</div>
				<p className="fine">Open the files on your other device and import them there. Config holds your Catalog, Defaults, and Routines. The device name stays here.</p>
			</Section>

			<Section title="Import">
				<LogImport />
				<ConfigImport />
			</Section>

			<Section title="Conflicts" aside={app.openConflicts.length > 0 ? <span className="count-pill">{app.openConflicts.length}</span> : undefined}>
				{app.openConflicts.length === 0 ? (
					<Empty>No open Conflicts. A Conflict appears when two devices change one Entry without seeing each other's change.</Empty>
				) : (
					<ul className="card-list">
						{app.openConflicts.map((c) => (
							<ConflictCard key={`${c.entryId}-${c.parentRevisionId}`} conflict={c} open />
						))}
					</ul>
				)}
				{resolved.length > 0 && (
					<details className="resolved">
						<summary>Resolved Conflicts ({resolved.length})</summary>
						<ul className="card-list">
							{resolved.map((c) => (
								<ConflictCard key={`${c.entryId}-${c.parentRevisionId}`} conflict={c} open={false} />
							))}
						</ul>
					</details>
				)}
			</Section>

			<Section title="Likely duplicates" aside={app.duplicates.length > 0 ? <span className="count-pill">{app.duplicates.length}</span> : undefined}>
				{app.duplicates.length === 0 ? (
					<Empty>No likely duplicates. Two Entries of one Practice within 30 minutes, first logged on different devices, show up here.</Empty>
				) : (
					<ul className="card-list">
						{app.duplicates.map((pair) => (
							<DuplicateCard key={`${pair.a.entryId}-${pair.b.entryId}`} pair={pair} />
						))}
					</ul>
				)}
			</Section>
		</div>
	)
}

// ---- Log import ----

function FilePicker({ label, accept, testId, onFile }: { label: string; accept: string; testId: string; onFile: (file: File) => void }) {
	const input = useRef<HTMLInputElement>(null)
	const pick = (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.currentTarget.files?.[0]
		e.currentTarget.value = ''
		if (file) onFile(file)
	}
	return (
		<>
			<button type="button" className="btn" onClick={() => input.current?.click()} data-testid={testId}>
				{label}
			</button>
			<input ref={input} type="file" accept={accept} className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={pick} data-testid={`${testId}-input`} />
		</>
	)
}

function LogImport() {
	const app = useApp()
	const toast = useToast()
	const [preview, setPreview] = useState<LogImportPreview | null>(null)
	const [replanned, setReplanned] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [saving, setSaving] = useState(false)

	const show = (p: LogImportPreview | null, again = false) => {
		setPreview(p)
		setReplanned(again)
	}
	const plan = (file: File) => {
		setError(null)
		show(null)
		app.planLogImport(file).then(show, (e: unknown) => setError(`Could not read ${file.name}: ${message(e)}`))
	}
	const confirm = async (p: LogImportPreview) => {
		setSaving(true)
		try {
			const result = await app.applyLogImport(p)
			if ('replanned' in result) show(result.replanned, true)
			else {
				toast({ message: `Imported ${plural(result.saved, 'Revision')}` })
				show(null)
			}
		} catch (e) {
			setError(message(e))
		} finally {
			setSaving(false)
		}
	}

	const rowErrors = preview ? [...preview.errors, ...preview.plan.errors].sort((x, y) => x.line - y.line) : []

	return (
		<div className="import-block">
			{!preview && <FilePicker label="Import Log CSV" accept=".csv,text/csv" testId="import-log" onFile={plan} />}
			{error && (
				<p className="form-error" role="alert">
					{error}
				</p>
			)}
			{preview && (
				<div className="preview" data-testid="import-log-preview">
					<h3 className="preview-title">{preview.fileName}</h3>
					{replanned && <WarningNote testId="import-log-replanned">Your Log changed while this preview was open. Check the changes again, then import.</WarningNote>}
					{preview.windows1252Lines.length > 0 && (
						<WarningNote>
							{plural(preview.windows1252Lines.length, 'line')} of this file {preview.windows1252Lines.length === 1 ? 'is' : 'are'} not UTF-8 and {preview.windows1252Lines.length === 1 ? 'was' : 'were'} read as Windows-1252
							{preview.windows1252Lines.length <= 10 ? ` (${preview.windows1252Lines.join(', ')})` : ''}. Check names and notes on those lines for letters turned into "?" or into other letters.
						</WarningNote>
					)}
					<PlanCounts plan={preview.plan} errorCount={rowErrors.length} />
					<ChangeList changes={preview.plan.changes} catalog={app.config.catalog} />
					{preview.plan.warnings.length > 0 && (
						<div className="preview-group">
							<h4 className="preview-heading">Check these</h4>
							<ul className="line-list warn-list" data-testid="import-warnings">
								{preview.plan.warnings.map((w, i) => (
									<li key={i}>
										<span className="line-no">Line {w.line}</span> {w.message}
									</li>
								))}
							</ul>
						</div>
					)}
					{rowErrors.length > 0 && (
						<div className="preview-group">
							<h4 className="preview-heading">Rows that will be skipped</h4>
							<ul className="line-list error-list" data-testid="import-errors">
								{rowErrors.map((e, i) => (
									<li key={i}>
										<span className="line-no">Line {e.line}</span> {e.message}
									</li>
								))}
							</ul>
						</div>
					)}
					<PreviewActions
						confirmLabel={importTotal(preview.plan) === 0 ? 'Nothing to import' : `Import ${plural(importTotal(preview.plan), 'Revision')}`}
						disabled={saving}
						onConfirm={() => (importTotal(preview.plan) === 0 ? show(null) : void confirm(preview))}
						onCancel={() => show(null)}
						testId="import-log"
					/>
				</div>
			)}
		</div>
	)
}

const importTotal = (plan: ImportPlan) => plan.incoming.length + plan.spreadsheetEdits.length

function PlanCounts({ plan, errorCount }: { plan: ImportPlan; errorCount: number }) {
	const rows: [string, number][] = [
		['New Revisions from other devices', plan.incoming.length],
		['Spreadsheet edits to save', plan.spreadsheetEdits.length],
		['Rows already on this device', plan.alreadyPresent],
		['Edited rows that match this device', plan.unchangedEditedRows],
		['Edited rows skipped, original missing', plan.skippedEditedRows],
		['Rows with errors', errorCount],
	]
	return (
		<dl className="counts" data-testid="import-counts">
			{rows.map(([label, n]) => (
				<div key={label} className={n === 0 ? 'count count-zero' : 'count'}>
					<dt>{label}</dt>
					<dd>{n}</dd>
				</div>
			))}
		</dl>
	)
}

function ChangeList({ changes, catalog }: { changes: readonly FieldChange[]; catalog: Catalog }) {
	const { winners } = useApp()
	if (changes.length === 0) return <p className="fine">No Entry on this device changes.</p>
	const groups = new Map<EntryId, FieldChange[]>()
	for (const c of changes) groups.set(c.entryId, [...(groups.get(c.entryId) ?? []), c])
	return (
		<div className="preview-group">
			<h4 className="preview-heading">{plural(groups.size, 'Entry', 'Entries')} change</h4>
			<ul className="change-list" data-testid="import-changes">
				{[...groups].map(([entryId, list]) => {
					const first = list[0]
					if (!first) return null
					// An Entry this device holds, even deleted, is not new: its changes list "Restored" and each field.
					const existing = winners.get(entryId)
					const isNew = !existing
					const time = list.find((c) => c.field === 'performedAt')?.after ?? existing?.performedAt
					return (
						<li key={entryId} className="change">
							<p className="change-head">
								<span className="change-practice">{findPractice(catalog, first.practiceId)?.name ?? first.practiceId}</span>
								{typeof time === 'string' && <span className="change-time">{formatDateTime(time as Revision['performedAt'])}</span>}
								{isNew && <span className="tag">New</span>}
							</p>
							{isNew ? (
								<NewEntrySummary changes={list} catalog={catalog} />
							) : (
								<ul className="change-fields">
									{list.map((c, i) => (
										<li key={i}>{describeChange(c, catalog)}</li>
									))}
								</ul>
							)}
						</li>
					)
				})}
			</ul>
		</div>
	)
}

/** A new Entry in one line: its values and note, since every field is new. */
function NewEntrySummary({ changes, catalog }: { changes: readonly FieldChange[]; catalog: Catalog }) {
	const first = changes[0]
	const values: Record<MeasureKey, number> = {}
	let note = ''
	for (const c of changes) {
		if (c.field === 'note') note = typeof c.after === 'string' ? c.after : ''
		// The other named fields never carry a number, so a number belongs to a MeasureKey.
		else if (typeof c.after === 'number') values[c.field as MeasureKey] = c.after
	}
	return (
		<p className="change-new">
			{first ? summarizeEntry(catalog, first.practiceId, values) : ''}
			{note && <span className="rev-note"> "{note}"</span>}
		</p>
	)
}

function PreviewActions({
	confirmLabel,
	disabled,
	onConfirm,
	onCancel,
	testId,
}: {
	confirmLabel: string
	disabled: boolean
	onConfirm: () => void
	onCancel: () => void
	testId: string
}) {
	return (
		<div className="preview-actions">
			<button type="button" className="btn" onClick={onCancel} data-testid={`${testId}-cancel`}>
				Cancel
			</button>
			<button type="button" className="btn btn-primary" onClick={onConfirm} disabled={disabled} data-testid={`${testId}-confirm`}>
				{confirmLabel}
			</button>
		</div>
	)
}

// ---- Config import ----

function ConfigImport() {
	const app = useApp()
	const toast = useToast()
	const [preview, setPreview] = useState<ConfigImportPreview | null>(null)
	const [error, setError] = useState<string | null>(null)

	const plan = (file: File) => {
		setError(null)
		setPreview(null)
		app.planConfigImport(file).then(setPreview, (e: unknown) => setError(`Could not read ${file.name}: ${message(e)}`))
	}

	return (
		<div className="import-block">
			{!preview && <FilePicker label="Import Config JSON" accept=".json,application/json" testId="import-config" onFile={plan} />}
			{error && (
				<p className="form-error" role="alert">
					{error}
				</p>
			)}
			{preview && (
				<div className="preview" data-testid="import-config-preview">
					<h3 className="preview-title">{preview.fileName}</h3>
					{preview.ok ? (
						<>
							<p className="fine">Importing replaces this device's Catalog, Defaults, and Routines. Your Log and device name stay as they are.</p>
							{preview.lines.length === 0 ? (
								<p className="fine">This Config matches the one on this device.</p>
							) : (
								<ul className="line-list" data-testid="import-config-lines">
									{preview.lines.map((line, i) => (
										<li key={i}>{line}</li>
									))}
								</ul>
							)}
							<PreviewActions
								confirmLabel="Replace Config"
								disabled={false}
								onConfirm={() =>
									app.applyConfigImport(preview.config).then(
										() => {
											toast({ message: 'Config replaced' })
											setPreview(null)
										},
										(e: unknown) => setError(message(e)),
									)
								}
								onCancel={() => setPreview(null)}
								testId="import-config"
							/>
						</>
					) : (
						<>
							<p className="form-error">This file cannot be imported:</p>
							<ul className="line-list error-list" data-testid="import-config-errors">
								{preview.errors.map((e, i) => (
									<li key={i}>{e}</li>
								))}
							</ul>
							<div className="preview-actions">
								<button type="button" className="btn" onClick={() => setPreview(null)} data-testid="import-config-cancel">
									Close
								</button>
							</div>
						</>
					)}
				</div>
			)}
		</div>
	)
}

// ---- Conflicts and duplicates ----

function RevisionCard({ revision, catalog, label, children }: { revision: Revision; catalog: Catalog; label?: string; children?: React.ReactNode }) {
	const practice = findPractice(catalog, revision.practiceId)
	return (
		<div className="rev-card">
			<p className="rev-meta">
				<span className="rev-device">{revision.device}</span>
				{label && <span className="tag">{label}</span>}
			</p>
			<p className="rev-time">Saved {formatRecordedAt(revision.recordedAt)}</p>
			{revision.deleted ? (
				<p className="rev-summary rev-deleted">Deleted</p>
			) : (
				<>
					<p className="rev-practice">
						{practice?.name ?? revision.practiceId}, {formatDateTime(revision.performedAt)}
					</p>
					<p className="rev-summary">{summarizeEntry(catalog, revision.practiceId, revision.values)}</p>
					{revision.note && <p className="rev-note">{revision.note}</p>}
				</>
			)}
			{children}
		</div>
	)
}

function ConflictCard({ conflict, open }: { conflict: Conflict; open: boolean }) {
	const app = useApp()
	const toast = useToast()
	const [busy, setBusy] = useState(false)
	const winner = app.winners.get(conflict.entryId)
	const head = conflict.revisions[0]
	const practice = head ? findPractice(app.config.catalog, head.practiceId) : undefined

	const run = (work: () => Promise<unknown>, done: string) => {
		setBusy(true)
		work().then(
			() => toast({ message: done }),
			(e: unknown) => {
				toast({ message: 'Could not save', detail: message(e) })
				setBusy(false)
			},
		)
	}
	// An open card shows the current version and each losing branch, which is what the
	// Practitioner chooses between. A settled card shows the sides as they were.
	const shown = open && winner ? [winner, ...conflict.losing] : conflict.revisions
	const restore = (r: Revision, done: string) => run(() => app.restoreRevision(r.entryId, r.revisionId), done)

	return (
		<li className="card" data-testid={open ? `conflict-${conflict.entryId}` : `conflict-resolved-${conflict.entryId}`}>
			<p className="card-title">{practice?.name ?? head?.practiceId}</p>
			<p className="fine">
				{open ? `Changed on ${plural(new Set(conflict.revisions.map((r) => r.deviceId)).size, 'device')} without seeing each other. The current version is the one saved last.` : 'Resolved: the current version settles these.'}
			</p>
			<div className="side-by-side">
				{shown.map((r) => {
					const current = winner?.revisionId === r.revisionId
					return (
						<RevisionCard key={r.revisionId} revision={r} catalog={app.config.catalog} {...(current ? { label: 'Current' } : {})}>
							{current
								? open && (
										<button type="button" className="btn btn-small" disabled={busy} onClick={() => restore(r, `Kept the version from ${r.device}`)} data-testid={`conflict-keep-${r.revisionId}`}>
											Keep this
										</button>
									)
								: open && (
										<button
											type="button"
											className="btn btn-small btn-primary"
											disabled={busy}
											onClick={() => restore(r, `Restored the version from ${r.device}`)}
											data-testid={`conflict-restore-${r.revisionId}`}
										>
											Restore
										</button>
									)}
						</RevisionCard>
					)
				})}
			</div>
		</li>
	)
}

function DuplicateCard({ pair }: { pair: DuplicatePair }) {
	const app = useApp()
	const toast = useToast()
	const [busy, setBusy] = useState(false)
	const practice = findPractice(app.config.catalog, pair.a.practiceId)
	const firstDevice = (r: Revision) => app.history(r.entryId).find((x) => x.parentRevisionId === null)?.device ?? r.device

	const answer = (kind: 'same-session' | 'different-sessions') => {
		setBusy(true)
		app.answerDuplicate(pair, kind).then(
			() => toast({ message: kind === 'same-session' ? 'Kept one Entry' : 'Kept both Entries' }),
			(e: unknown) => {
				toast({ message: 'Could not save', detail: message(e) })
				setBusy(false)
			},
		)
	}

	return (
		<li className="card" data-testid={`duplicate-${pair.a.entryId}`}>
			<p className="card-title">{practice?.name ?? pair.a.practiceId}</p>
			<p className="fine">Logged on two devices within 30 minutes. Is this one session?</p>
			<div className="side-by-side">
				{[pair.a, pair.b].map((r) => (
					<div key={r.entryId} className="rev-card">
						<p className="rev-meta">
							<span className="rev-device">{firstDevice(r)}</span>
						</p>
						<p className="rev-practice">{formatDateTime(r.performedAt)}</p>
						<p className="rev-summary">{summarizeEntry(app.config.catalog, r.practiceId, r.values)}</p>
						{r.note && <p className="rev-note">{r.note}</p>}
					</div>
				))}
			</div>
			<div className="preview-actions">
				<button type="button" className="btn" disabled={busy} onClick={() => answer('different-sessions')} data-testid={`duplicate-different-${pair.a.entryId}`}>
					Different sessions
				</button>
				<button type="button" className="btn btn-primary" disabled={busy} onClick={() => answer('same-session')} data-testid={`duplicate-same-${pair.a.entryId}`}>
					Same session
				</button>
			</div>
			<p className="fine">Same session keeps one of the two Entries and deletes the other on every device.</p>
		</li>
	)
}
