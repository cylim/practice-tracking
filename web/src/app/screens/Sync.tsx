import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type MutableRefObject } from 'react'
import {
	describeChange,
	displayPracticeNameById,
	exportStatus,
	formatDateTime,
	formatRecordedAt,
	StaleDuplicateError,
	summarizeEntry,
	type Catalog,
	type Conflict,
	type DuplicatePair,
	type EntryId,
	type FieldChange,
	type ImportPlan,
	type MeasureKey,
	type Revision,
} from '@practice-tracking/core'
import { DownloadIcon, Empty, ScreenHeader, Section, UploadIcon, WarningNote } from '../components'
import { useApp, type ConfigImportPreview, type LogImportPreview, type UnifiedImportPreview } from '../state'
import { useToast } from '../toast'
import { useNow } from '../clock'

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function Sync() {
	const app = useApp()
	const { index, locale, messages } = app
	const toast = useToast()
	const now = useNow()
	const status = exportStatus(app.device?.lastExportedAt ?? null, index.liveCount, now, locale)
	const resolved = app.conflicts.filter((c) => !app.openConflicts.includes(c))
	const hasAlerts = app.openConflicts.length > 0 || app.duplicates.length > 0
	const showDelta = Boolean(app.device?.lastSyncAt && app.pendingDeltaCount > 0)
	const importPlanRef = useRef<((file: File) => void) | null>(null)
	const [dragging, setDragging] = useState(false)

	const handleDrop = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault()
		setDragging(false)
		const file = e.dataTransfer.files[0]
		if (file) importPlanRef.current?.(file)
	}

	const conflictsSection = (
		<Section title={messages.sync.conflictsSection} aside={app.openConflicts.length > 0 ? <span className="count-pill">{app.openConflicts.length}</span> : undefined}>
			{app.openConflicts.length === 0 ? (
				<Empty>{messages.sync.noOpenConflicts}</Empty>
			) : (
				<ul className="card-list">
					{app.openConflicts.map((c) => (
						<ConflictCard key={`${c.entryId}-${c.parentRevisionId}`} conflict={c} open />
					))}
				</ul>
			)}
			{resolved.length > 0 && (
				<details className="resolved">
					<summary>{messages.sync.resolvedConflictsSummary(resolved.length)}</summary>
					<ul className="card-list">
						{resolved.map((c) => (
							<ConflictCard key={`${c.entryId}-${c.parentRevisionId}`} conflict={c} open={false} />
						))}
					</ul>
				</details>
			)}
		</Section>
	)

	const duplicatesSection = (
		<Section title={messages.sync.duplicatesSection} aside={app.duplicates.length > 0 ? <span className="count-pill">{app.duplicates.length}</span> : undefined}>
			{app.duplicates.length === 0 ? (
				<Empty>{messages.sync.noDuplicates}</Empty>
			) : (
				<ul className="card-list">
					{app.duplicates.map((pair) => (
						<DuplicateCard key={`${pair.a.entryId}-${pair.b.entryId}`} pair={pair} />
					))}
				</ul>
			)}
		</Section>
	)

	return (
		<div className="screen" data-testid="screen-sync">
			<ScreenHeader title={messages.sync.title}>
				<p className="screen-sub">{hasAlerts ? messages.sync.needsReviewHint : messages.sync.subtitle}</p>
			</ScreenHeader>

			{app.openConflicts.length > 0 && conflictsSection}
			{app.duplicates.length > 0 && duplicatesSection}

			<Section title={messages.sync.exportSection}>
				<div className="card">
					<p className={status.due ? 'export-line export-line-due' : 'export-line'} data-testid="export-status">
						<span className={status.due ? 'status-dot status-dot-warn' : 'status-dot status-dot-ok'} aria-hidden="true" />
						<span>{status.text}</span>
					</p>
					<div className="button-stack">
						{showDelta && (
							<button
								type="button"
								className="btn btn-primary"
								data-testid="export-sync-delta"
								onClick={() =>
									app
										.exportSync({ mode: 'delta' })
										.then((res) => toast({ message: messages.sync.exportedDeltaToast(res.revisionCount) }))
										.catch((e: unknown) => toast({ message: messages.common.exportFailed, detail: message(e) }))
								}
							>
								<DownloadIcon size={17} />
								<span>{messages.sync.exportSyncDelta(app.pendingDeltaCount)}</span>
							</button>
						)}
						<button
							type="button"
							className={showDelta ? 'btn' : 'btn btn-primary'}
							data-testid="export-sync"
							onClick={() =>
								app
									.exportSync({ mode: 'full' })
									.then(() => toast({ message: messages.sync.exportedSyncToast }))
									.catch((e: unknown) => toast({ message: messages.common.exportFailed, detail: message(e) }))
							}
						>
							<DownloadIcon size={17} />
							<span>{messages.sync.exportSyncFull}</span>
						</button>
						<button
							type="button"
							className="btn"
							data-testid="export-log"
							onClick={() =>
								app
									.exportLog()
									.then(() => toast({ message: messages.sync.exportedLogToast }))
									.catch((e: unknown) => toast({ message: messages.common.exportFailed, detail: message(e) }))
							}
						>
							<DownloadIcon size={17} />
							<span>{messages.sync.exportLogCsv}</span>
						</button>
						<button
							type="button"
							className="btn"
							data-testid="export-config"
							onClick={() =>
								app
									.exportConfig()
									.then(() => toast({ message: messages.sync.exportedConfigToast }))
									.catch((e: unknown) => toast({ message: messages.common.exportFailed, detail: message(e) }))
							}
						>
							<DownloadIcon size={17} />
							<span>{messages.sync.exportConfigJson}</span>
						</button>
					</div>
					<p className="fine">{messages.sync.exportHintWeb}</p>
				</div>
			</Section>

			<Section title={messages.sync.importSection}>
				<div
					className={dragging ? 'card import-card import-card-drag' : 'card import-card'}
					onDragOver={(e) => {
						e.preventDefault()
						setDragging(true)
					}}
					onDragLeave={(e) => {
						if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
					}}
					onDrop={handleDrop}
				>
					<UnifiedImport planRef={importPlanRef} />
				</div>
			</Section>

			{app.openConflicts.length === 0 && conflictsSection}
			{app.duplicates.length === 0 && duplicatesSection}
		</div>
	)
}

// ---- Unified import (.jsonl sync, .csv spreadsheet, .json config) ----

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
				<UploadIcon size={17} />
				<span>{label}</span>
			</button>
			<input ref={input} type="file" accept={accept} className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={pick} data-testid={`${testId}-input`} />
		</>
	)
}

function UnifiedImport({ planRef }: { planRef: MutableRefObject<((file: File) => void) | null> }) {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const [preview, setPreview] = useState<UnifiedImportPreview | null>(null)
	const [applyConfig, setApplyConfig] = useState(true)
	const [replanned, setReplanned] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [saving, setSaving] = useState(false)
	const savingRef = useRef(false)
	const opRef = useRef(0)

	const show = (p: UnifiedImportPreview | null, again = false) => {
		setPreview(p)
		setReplanned(again)
		if (!again && p && p.kind === 'sync') {
			setApplyConfig(p.config !== null && p.hasConfigDiff)
		}
	}

	const plan = (file: File) => {
		if (savingRef.current) return
		const op = ++opRef.current
		setError(null)
		show(null)
		app.planImport(file).then(
			(next) => {
				if (op === opRef.current) show(next)
			},
			(e: unknown) => {
				if (op === opRef.current) setError(messages.sync.couldNotReadFile(file.name, message(e)))
			},
		)
	}

	useEffect(() => {
		planRef.current = plan
		return () => {
			planRef.current = null
		}
	})

	const confirmLogOrSync = async (p: LogImportPreview) => {
		if (savingRef.current) return
		savingRef.current = true
		setSaving(true)
		const op = ++opRef.current
		try {
			const withConfig = p.kind === 'sync' && applyConfig && p.config !== null && p.hasConfigDiff
			const result = await app.applyLogImport(p, { applyConfig: withConfig })
			if (op !== opRef.current) return
			if ('replanned' in result) show(result.replanned, true)
			else {
				toast({
					message:
						p.kind === 'sync'
							? messages.sync.importedSyncToast(result.saved, result.configUpdated)
							: messages.sync.importedRevisionsToast(result.saved),
				})
				show(null)
			}
		} catch (e) {
			if (op === opRef.current) setError(message(e))
		} finally {
			savingRef.current = false
			setSaving(false)
		}
	}

	const confirmConfig = async (cfg: Extract<ConfigImportPreview, { ok: true }>['config']) => {
		if (savingRef.current) return
		savingRef.current = true
		setSaving(true)
		const op = ++opRef.current
		try {
			await app.applyConfigImport(cfg)
			if (op !== opRef.current) return
			toast({ message: messages.sync.configReplacedToast })
			show(null)
		} catch (e) {
			if (op === opRef.current) setError(message(e))
		} finally {
			savingRef.current = false
			setSaving(false)
		}
	}

	if (!preview) {
		return (
			<div className="import-block">
				<FilePicker
					label={messages.sync.importFile}
					accept=".jsonl,.ndjson,.csv,.json,text/csv,application/json,text/plain"
					testId="import-log"
					onFile={plan}
				/>
				{error && (
					<p className="form-error" role="alert">
						{error}
					</p>
				)}
			</div>
		)
	}

	if (preview.kind === 'config') {
		const cp = preview.preview
		return (
			<div className="import-block">
				{error && (
					<p className="form-error" role="alert">
						{error}
					</p>
				)}
				<div className="preview" data-testid="import-config-preview">
					<h3 className="preview-title">{cp.fileName}</h3>
					{cp.ok ? (
						<>
							<p className="fine">{messages.sync.configImportHint}</p>
							{cp.lines.length === 0 ? (
								<p className="fine">{messages.sync.configMatchesLocal}</p>
							) : (
								<ul className="line-list" data-testid="import-config-lines">
									{cp.lines.map((line, i) => (
										<li key={i}>{line}</li>
									))}
								</ul>
							)}
							<PreviewActions
								confirmLabel={messages.sync.replaceConfigButton}
								disabled={saving}
								onConfirm={() => void confirmConfig(cp.config)}
								onCancel={() => {
									opRef.current++
									show(null)
								}}
								testId="import-config"
							/>
						</>
					) : (
						<>
							<p className="form-error">{messages.sync.configCannotImport}</p>
							<ul className="line-list error-list" data-testid="import-config-errors">
								{cp.errors.map((e, i) => (
									<li key={i}>{e}</li>
								))}
							</ul>
							<div className="preview-actions">
								<button type="button" className="btn" onClick={() => show(null)} data-testid="import-config-cancel">
									{messages.common.close}
								</button>
							</div>
						</>
					)}
				</div>
			</div>
		)
	}

	const rowErrors = [...preview.errors, ...preview.plan.errors].sort((x, y) => x.line - y.line)
	const revTotal = importTotal(preview.plan)
	const hasConfigDiff = preview.kind === 'sync' && preview.config !== null && preview.hasConfigDiff
	const willApplyConfig = hasConfigDiff && applyConfig
	const effectiveCatalog = willApplyConfig && preview.kind === 'sync' && preview.config ? preview.config.catalog : app.config.catalog
	const nothingToDo = revTotal === 0 && !willApplyConfig

	return (
		<div className="import-block">
			{error && (
				<p className="form-error" role="alert">
					{error}
				</p>
			)}
			<div className="preview" data-testid="import-log-preview">
				<h3 className="preview-title">{preview.fileName}</h3>
				{preview.kind === 'sync' && preview.meta?.mode === 'delta' && preview.meta.since && (
					<p className="fine" data-testid="import-delta-badge">
						{messages.sync.deltaBadge(formatRecordedAt(preview.meta.since, locale))}
					</p>
				)}
				{replanned && <WarningNote testId="import-log-replanned">{messages.sync.replannedWarning}</WarningNote>}
				{preview.kind === 'csv' && preview.windows1252Lines.length > 0 && (
					<WarningNote>
						{messages.sync.windows1252Warning(
							preview.windows1252Lines.length,
							preview.windows1252Lines.length <= 10 ? preview.windows1252Lines.join(', ') : '',
						)}
					</WarningNote>
				)}
				<PlanCounts plan={preview.plan} errorCount={rowErrors.length} />
				<ChangeList changes={preview.plan.changes} catalog={effectiveCatalog} />

				{preview.kind === 'sync' && preview.configErrors.length > 0 && (
					<div className="preview-group">
						<p className="form-error">{messages.sync.configCannotImport}</p>
						<ul className="line-list error-list" data-testid="import-config-errors">
							{preview.configErrors.map((e, i) => (
								<li key={i}>{e}</li>
							))}
						</ul>
					</div>
				)}

				{hasConfigDiff && (
					<div className="preview-group" data-testid="import-sync-config">
						<h4 className="preview-heading">{messages.sync.configChangesHeading}</h4>
						<label className="check-row">
							<input
								type="checkbox"
								checked={applyConfig}
								onChange={(e) => setApplyConfig(e.currentTarget.checked)}
								data-testid="import-sync-apply-config"
							/>
							<span>{messages.sync.applyConfigLabel}</span>
						</label>
						<ul className="line-list" data-testid="import-config-lines">
							{preview.configLines.map((line, i) => (
								<li key={i}>{line}</li>
							))}
						</ul>
					</div>
				)}

				{preview.plan.warnings.length > 0 && (
					<div className="preview-group">
						<h4 className="preview-heading">{messages.sync.checkTheseHeading}</h4>
						<ul className="line-list warn-list" data-testid="import-warnings">
							{preview.plan.warnings.map((w, i) => (
								<li key={i}>
									<span className="line-no">{messages.sync.lineNumber(w.line)}</span> {w.message}
								</li>
							))}
						</ul>
					</div>
				)}
				{rowErrors.length > 0 && (
					<div className="preview-group">
						<h4 className="preview-heading">{messages.sync.skippedRowsHeading}</h4>
						<ul className="line-list error-list" data-testid="import-errors">
							{rowErrors.map((e, i) => (
								<li key={i}>
									<span className="line-no">{messages.sync.lineNumber(e.line)}</span> {e.message}
								</li>
							))}
						</ul>
					</div>
				)}
				<PreviewActions
					confirmLabel={
						preview.kind === 'sync'
							? messages.sync.importSyncButton(revTotal, willApplyConfig)
							: revTotal === 0
								? messages.sync.nothingToImport
								: messages.sync.importRevisionsButton(revTotal)
					}
					disabled={saving}
					onConfirm={() => (nothingToDo ? show(null) : void confirmLogOrSync(preview))}
					onCancel={() => show(null)}
					testId="import-log"
				/>
			</div>
		</div>
	)
}

const importTotal = (plan: ImportPlan) => plan.incoming.length + plan.spreadsheetEdits.length

function PlanCounts({ plan, errorCount }: { plan: ImportPlan; errorCount: number }) {
	const { messages } = useApp()
	const rows: [string, number][] = [
		[messages.sync.countIncoming, plan.incoming.length],
		[messages.sync.countSpreadsheetEdits, plan.spreadsheetEdits.length],
		[messages.sync.countAlreadyPresent, plan.alreadyPresent],
		[messages.sync.countUnchangedEdited, plan.unchangedEditedRows],
		[messages.sync.countSkippedEdited, plan.skippedEditedRows],
		[messages.sync.countRowErrors, errorCount],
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
	const { winners, locale, messages } = useApp()
	const [limit, setLimit] = useState(100)
	if (changes.length === 0) return <p className="fine">{messages.sync.noEntryChanges}</p>
	const groups = new Map<EntryId, FieldChange[]>()
	for (const c of changes) {
		const list = groups.get(c.entryId)
		if (list) list.push(c)
		else groups.set(c.entryId, [c])
	}
	const entries = [...groups]
	const shown = entries.slice(0, limit)
	return (
		<div className="preview-group">
			<h4 className="preview-heading">{messages.sync.entriesChangeHeading(groups.size)}</h4>
			<ul className="change-list" data-testid="import-changes">
				{shown.map(([entryId, list]) => {
					const first = list[0]
					if (!first) return null
					const existing = winners.get(entryId)
					const isNew = !existing
					const time = list.find((c) => c.field === 'performedAt')?.after ?? existing?.performedAt
					return (
						<li key={entryId} className="change">
							<p className="change-head">
								<span className="change-practice">{displayPracticeNameById(catalog, first.practiceId, locale)}</span>
								{typeof time === 'string' && <span className="change-time">{formatDateTime(time as Revision['performedAt'], locale)}</span>}
								{isNew && <span className="tag">{messages.common.newTag}</span>}
							</p>
							{isNew ? (
								<NewEntrySummary changes={list} catalog={catalog} />
							) : (
								<ul className="change-fields">
									{list.map((c, i) => (
										<li key={i}>{describeChange(c, catalog, locale)}</li>
									))}
								</ul>
							)}
						</li>
					)
				})}
			</ul>
			{shown.length < entries.length && (
				<button
					type="button"
					className="btn btn-small section-more"
					onClick={() => setLimit((n) => n + 100)}
					data-testid="import-changes-more"
				>
					{messages.sync.showMoreChanges(shown.length, entries.length)}
				</button>
			)}
		</div>
	)
}

function NewEntrySummary({ changes, catalog }: { changes: readonly FieldChange[]; catalog: Catalog }) {
	const { locale } = useApp()
	const first = changes[0]
	const values: Record<MeasureKey, number> = {}
	let note = ''
	for (const c of changes) {
		if (c.field === 'note') note = typeof c.after === 'string' ? c.after : ''
		else if (typeof c.after === 'number') values[c.field as MeasureKey] = c.after
	}
	return (
		<p className="change-new">
			{first ? summarizeEntry(catalog, first.practiceId, values, locale) : ''}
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
	const { messages } = useApp()
	return (
		<div className="preview-actions">
			<button type="button" className="btn" disabled={disabled} onClick={onCancel} data-testid={`${testId}-cancel`}>
				{messages.common.cancel}
			</button>
			<button type="button" className="btn btn-primary" onClick={onConfirm} disabled={disabled} data-testid={`${testId}-confirm`}>
				{confirmLabel}
			</button>
		</div>
	)
}

// ---- Conflicts and duplicates ----

function RevisionCard({ revision, catalog, label, children }: { revision: Revision; catalog: Catalog; label?: string; children?: React.ReactNode }) {
	const { locale, messages } = useApp()
	return (
		<div className="rev-card">
			<p className="rev-meta">
				<span className="rev-device">{revision.device}</span>
				{label && <span className="tag">{label}</span>}
			</p>
			<p className="rev-time">{messages.sync.savedAt(formatRecordedAt(revision.recordedAt, locale))}</p>
			{revision.deleted ? (
				<p className="rev-summary rev-deleted">{messages.common.deleted}</p>
			) : (
				<>
					<p className="rev-practice">
						{displayPracticeNameById(catalog, revision.practiceId, locale)}, {formatDateTime(revision.performedAt, locale)}
					</p>
					<p className="rev-summary">{summarizeEntry(catalog, revision.practiceId, revision.values, locale)}</p>
					{revision.note && <p className="rev-note">{revision.note}</p>}
				</>
			)}
			{children}
		</div>
	)
}

function ConflictCard({ conflict, open }: { conflict: Conflict; open: boolean }) {
	const app = useApp()
	const { locale, messages } = app
	const toast = useToast()
	const [busy, setBusy] = useState(false)
	const winner = app.winners.get(conflict.entryId)
	const head = conflict.revisions[0]

	const run = (work: () => Promise<unknown>, done: string) => {
		setBusy(true)
		work()
			.then(
				() => toast({ message: done }),
				(e: unknown) => toast({ message: messages.common.couldNotSave, detail: message(e) }),
			)
			.finally(() => setBusy(false))
	}
	const shown = open && winner ? [winner, ...conflict.losing] : conflict.revisions
	const restore = (r: Revision, done: string) => run(() => app.restoreRevision(r.entryId, r.revisionId), done)

	return (
		<li className="card" data-testid={open ? `conflict-${conflict.entryId}` : `conflict-resolved-${conflict.entryId}`}>
			<p className="card-title">{head ? displayPracticeNameById(app.config.catalog, head.practiceId, locale) : ''}</p>
			<p className="fine">
				{open ? messages.sync.conflictOpenHint(new Set(conflict.revisions.map((r) => r.deviceId)).size) : messages.sync.conflictResolvedHint}
			</p>
			<div className="side-by-side">
				{shown.map((r) => {
					const current = winner?.revisionId === r.revisionId
					return (
						<RevisionCard key={r.revisionId} revision={r} catalog={app.config.catalog} {...(current ? { label: messages.common.currentTag } : {})}>
							{current
								? open && (
										<button
											type="button"
											className="btn btn-small"
											disabled={busy}
											onClick={() => restore(r, messages.sync.keptVersionToast(r.device))}
											data-testid={`conflict-keep-${r.revisionId}`}
										>
											{messages.sync.keepThis}
										</button>
									)
								: open && (
										<button
											type="button"
											className="btn btn-small btn-primary"
											disabled={busy}
											onClick={() => restore(r, messages.sync.restoredVersionToast(r.device))}
											data-testid={`conflict-restore-${r.revisionId}`}
										>
											{messages.sync.restore}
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
	const { index, locale, messages } = app
	const toast = useToast()
	const [busy, setBusy] = useState(false)
	const firstDevice = (r: Revision) => index.firstDevice(r.entryId) ?? r.device

	const answer = (kind: 'same-session' | 'different-sessions') => {
		setBusy(true)
		app.answerDuplicate(pair, kind)
			.then(
				() => toast({ message: kind === 'same-session' ? messages.sync.keptOneToast : messages.sync.keptBothToast }),
				(e: unknown) => {
					const detail = e instanceof StaleDuplicateError ? messages.sync.staleDuplicateError : message(e)
					toast({ message: messages.common.couldNotSave, detail })
				},
			)
			.finally(() => setBusy(false))
	}

	return (
		<li className="card" data-testid={`duplicate-${pair.a.entryId}`}>
			<p className="card-title">{displayPracticeNameById(app.config.catalog, pair.a.practiceId, locale)}</p>
			<p className="fine">{messages.sync.duplicateHint}</p>
			<div className="side-by-side">
				{[pair.a, pair.b].map((r) => (
					<div key={r.entryId} className="rev-card">
						<p className="rev-meta">
							<span className="rev-device">{firstDevice(r)}</span>
						</p>
						<p className="rev-practice">{formatDateTime(r.performedAt, locale)}</p>
						<p className="rev-summary">{summarizeEntry(app.config.catalog, r.practiceId, r.values, locale)}</p>
						{r.note && <p className="rev-note">{r.note}</p>}
					</div>
				))}
			</div>
			<div className="preview-actions">
				<button type="button" className="btn" disabled={busy} onClick={() => answer('different-sessions')} data-testid={`duplicate-different-${pair.a.entryId}`}>
					{messages.sync.differentSessions}
				</button>
				<button type="button" className="btn btn-primary" disabled={busy} onClick={() => answer('same-session')} data-testid={`duplicate-same-${pair.a.entryId}`}>
					{messages.sync.sameSession}
				</button>
			</div>
			<p className="fine">{messages.sync.duplicateFootnote}</p>
		</li>
	)
}
