import {
	describeChange,
	displayPracticeNameById,
	encodeUtf8,
	exportStatus,
	formatDateTime,
	formatRecordedAt,
	StaleDuplicateError,
	summarizeEntry,
	type ConfigImportPreview,
	type Conflict,
	type DuplicateAnswer,
	type EntryId,
	type FieldChange,
	type LogImportPreview,
	type MeasureKey,
	type Revision,
	type RevisionId,
} from '../../core/index'
import { appStore } from '../../services/app-store'
import { pickFileFromWeChatChat } from '../../services/wx-file-io'

interface LogPreviewVM {
	kind: 'sync' | 'csv'
	fileName: string
	deltaBadge: string
	windows1252Warning: string
	counts: { label: string; n: number }[]
	changesHeading: string
	changes: { entryId: string; practiceName: string; time: string; isNew: boolean; lines: string[] }[]
	showMoreChangesLabel: string
	hasConfigDiff: boolean
	applyConfig: boolean
	configLines: readonly string[]
	configErrors: readonly string[]
	warnings: { lineLabel: string; message: string }[]
	errors: { lineLabel: string; message: string }[]
	confirmLabel: string
	nothingToDo: boolean
}

interface ConflictSideVM {
	entryId: EntryId
	revisionId: RevisionId
	device: string
	isCurrent: boolean
	savedAt: string
	deleted: boolean
	practiceLine: string
	summary: string
	note: string
}

interface ConflictVM {
	key: string
	practiceName: string
	hint: string
	sides: ConflictSideVM[]
}

interface DuplicateVM {
	key: string
	practiceName: string
	entries: { entryId: string; device: string; time: string; summary: string; note: string }[]
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err))

Page({
	data: {
		exportDue: false,
		exportStatusText: '',
		showDeltaButton: false,
		deltaButtonLabel: '',
		showPaste: false,
		pasteText: '',
		logError: '',
		logReplanned: false,
		savingLogImport: false,
		logPreview: null as LogPreviewVM | null,
		configPreview: null as
			| { readonly ok: true; readonly fileName: string; readonly lines: readonly string[] }
			| { readonly ok: false; readonly fileName: string; readonly errors: readonly string[] }
			| null,
		openConflicts: [] as ConflictVM[],
		resolvedConflicts: [] as ConflictVM[],
		resolvedToggleLabel: '',
		showResolved: false,
		duplicates: [] as DuplicateVM[],
		busyAction: false,
		toast: null as { message: string; detail?: string; actionLabel?: string } | null,
		t: {} as Record<string, string>,
	},

	unsubscribe: null as (() => void) | null,
	active: false,
	rawLogPreview: null as LogImportPreview | null,
	rawConfigPreview: null as ConfigImportPreview | null,
	applySyncConfig: true,
	changeLimit: 100,

	onLoad() {
		this.rawLogPreview = null
		this.rawConfigPreview = null
		this.applySyncConfig = true
		this.changeLimit = 100
		void appStore.init().then(() => {
			if (this.active) this.refresh()
		})
	},

	onShow() {
		this.active = true
		if (!this.unsubscribe) {
			this.unsubscribe = appStore.subscribe(() => {
				if (this.active) this.refresh()
			})
		}
		appStore.syncTabBar()
		this.refresh()
	},

	onHide() {
		this.active = false
		this.unsubscribe?.()
		this.unsubscribe = null
	},

	onUnload() {
		this.active = false
		this.unsubscribe?.()
		this.unsubscribe = null
		this.rawLogPreview = null
		this.rawConfigPreview = null
	},

	formatLogPreview(preview: LogImportPreview): LogPreviewVM {
		const state = appStore.getState()
		const app = state.controller!
		const m = state.messages
		const locale = app.locale
		const rowErrors = [...preview.errors, ...preview.plan.errors].sort((x, y) => x.line - y.line)
		const revTotal = preview.plan.incoming.length + preview.plan.spreadsheetEdits.length
		const hasConfigDiff = preview.kind === 'sync' && preview.config !== null && preview.hasConfigDiff
		const willApplyConfig = hasConfigDiff && this.applySyncConfig
		const effectiveCatalog = willApplyConfig && preview.kind === 'sync' && preview.config ? preview.config.catalog : app.config.catalog

		const groups = new Map<EntryId, FieldChange[]>()
		for (const c of preview.plan.changes) {
			const list = groups.get(c.entryId)
			if (list) list.push(c)
			else groups.set(c.entryId, [c])
		}
		const changes: LogPreviewVM['changes'] = []
		let count = 0
		for (const [entryId, list] of groups) {
			if (count >= this.changeLimit) break
			const first = list[0]
			if (!first) continue
			count++
			const existing = app.winners.get(entryId)
			const isNew = !existing
			const timeVal = list.find((c) => c.field === 'performedAt')?.after ?? existing?.performedAt
			let lines: string[]
			if (isNew) {
				const vals: Record<MeasureKey, number> = {}
				let note = ''
				for (const c of list) {
					if (c.field === 'note') note = typeof c.after === 'string' ? c.after : ''
					else if (typeof c.after === 'number') vals[c.field as MeasureKey] = c.after
				}
				const summary = summarizeEntry(effectiveCatalog, first.practiceId, vals, locale)
				lines = [note ? `${summary} "${note}"` : summary]
			} else {
				lines = list.map((c) => describeChange(c, effectiveCatalog, locale))
			}
			changes.push({
				entryId,
				practiceName: displayPracticeNameById(effectiveCatalog, first.practiceId, locale),
				time: typeof timeVal === 'string' ? formatDateTime(timeVal as Revision['performedAt'], locale) : '',
				isNew,
				lines,
			})
		}

		const nothingToDo = revTotal === 0 && !willApplyConfig

		return {
			kind: preview.kind,
			fileName: preview.fileName,
			deltaBadge:
				preview.kind === 'sync' && preview.meta?.mode === 'delta' && preview.meta.since
					? m.sync.deltaBadge(formatRecordedAt(preview.meta.since, locale))
					: '',
			windows1252Warning:
				preview.kind === 'csv' && preview.windows1252Lines.length > 0
					? m.sync.windows1252Warning(
							preview.windows1252Lines.length,
							preview.windows1252Lines.length <= 10 ? preview.windows1252Lines.join(', ') : '',
						)
					: '',
			counts: [
				{ label: m.sync.countIncoming, n: preview.plan.incoming.length },
				{ label: m.sync.countSpreadsheetEdits, n: preview.plan.spreadsheetEdits.length },
				{ label: m.sync.countAlreadyPresent, n: preview.plan.alreadyPresent },
				{ label: m.sync.countUnchangedEdited, n: preview.plan.unchangedEditedRows },
				{ label: m.sync.countSkippedEdited, n: preview.plan.skippedEditedRows },
				{ label: m.sync.countRowErrors, n: rowErrors.length },
			],
			changesHeading: m.sync.entriesChangeHeading(groups.size),
			changes,
			showMoreChangesLabel: changes.length < groups.size ? m.sync.showMoreChanges(changes.length, groups.size) : '',
			hasConfigDiff,
			applyConfig: willApplyConfig,
			configLines: preview.kind === 'sync' ? preview.configLines : [],
			configErrors: preview.kind === 'sync' ? preview.configErrors : [],
			warnings: preview.plan.warnings.slice(0, 100).map((w) => ({ lineLabel: m.sync.lineNumber(w.line), message: w.message })),
			errors: rowErrors.slice(0, 100).map((e) => ({ lineLabel: m.sync.lineNumber(e.line), message: e.message })),
			confirmLabel:
				preview.kind === 'sync'
					? m.sync.importSyncButton(revTotal, willApplyConfig)
					: revTotal === 0
						? m.sync.nothingToImport
						: m.sync.importRevisionsButton(revTotal),
			nothingToDo,
		}
	},

	mapConflict(conflict: Conflict, open: boolean): ConflictVM {
		const state = appStore.getState()
		const app = state.controller!
		const m = state.messages
		const locale = app.locale
		const winner = app.winners.get(conflict.entryId)
		const head = conflict.revisions[0]
		const shown = open && winner ? [winner, ...conflict.losing] : conflict.revisions
		return {
			key: `${conflict.entryId}-${conflict.parentRevisionId ?? 'root'}`,
			practiceName: head ? displayPracticeNameById(app.config.catalog, head.practiceId, locale) : '',
			hint: open ? m.sync.conflictOpenHint(new Set(conflict.revisions.map((r) => r.deviceId)).size) : m.sync.conflictResolvedHint,
			sides: shown.map((r) => ({
				entryId: r.entryId,
				revisionId: r.revisionId,
				device: r.device,
				isCurrent: winner?.revisionId === r.revisionId,
				savedAt: m.sync.savedAt(formatRecordedAt(r.recordedAt, locale)),
				deleted: r.deleted,
				practiceLine: `${displayPracticeNameById(app.config.catalog, r.practiceId, locale)}, ${formatDateTime(r.performedAt, locale)}`,
				summary: summarizeEntry(app.config.catalog, r.practiceId, r.values, locale),
				note: r.note,
			})),
		}
	},

	refresh() {
		const state = appStore.getState()
		const m = state.messages
		appStore.setNavTitle(m.tabs.sync)
		const app = state.controller
		if (!app) return

		const status = exportStatus(app.device?.lastExportedAt ?? null, app.index.liveCount, new Date(), app.locale)
		const resolved = app.conflicts.filter((c) => !app.openConflicts.includes(c))
		const showDeltaButton = Boolean(app.device?.lastSyncAt && app.pendingDeltaCount > 0)

		const configPreviewVM = this.rawConfigPreview
			? this.rawConfigPreview.ok
				? { ok: true as const, fileName: this.rawConfigPreview.fileName, lines: this.rawConfigPreview.lines }
				: { ok: false as const, fileName: this.rawConfigPreview.fileName, errors: this.rawConfigPreview.errors }
			: null

		this.setData({
			exportDue: status.due,
			exportStatusText: status.text,
			showDeltaButton,
			deltaButtonLabel: showDeltaButton ? m.sync.exportSyncDelta(app.pendingDeltaCount) : '',
			logPreview: this.rawLogPreview ? this.formatLogPreview(this.rawLogPreview) : null,
			configPreview: configPreviewVM,
			openConflicts: app.openConflicts.map((c) => this.mapConflict(c, true)),
			resolvedConflicts: resolved.map((c) => this.mapConflict(c, false)),
			resolvedToggleLabel: `${this.data.showResolved ? '▾' : '▸'} ${m.sync.resolvedConflictsSummary(resolved.length)}`,
			duplicates: app.duplicates.map((pair) => ({
				key: `${pair.a.entryId}-${pair.b.entryId}`,
				practiceName: displayPracticeNameById(app.config.catalog, pair.a.practiceId, app.locale),
				entries: [pair.a, pair.b].map((r) => ({
					entryId: r.entryId,
					device: app.index.firstDevice(r.entryId) ?? r.device,
					time: formatDateTime(r.performedAt, app.locale),
					summary: summarizeEntry(app.config.catalog, r.practiceId, r.values, app.locale),
					note: r.note,
				})),
			})),
			toast: state.toast
				? {
						message: state.toast.message,
						...(state.toast.detail ? { detail: state.toast.detail } : {}),
						...(state.toast.actionLabel ? { actionLabel: state.toast.actionLabel } : {}),
					}
				: null,
			t: {
				title: m.sync.title,
				subtitle: app.openConflicts.length > 0 || app.duplicates.length > 0 ? m.sync.needsReviewHint : m.sync.subtitle,
				exportSection: m.sync.exportSection,
				exportSyncFull: m.sync.exportSyncFull,
				exportLogCsv: m.sync.exportLogCsv,
				exportConfigJson: m.sync.exportConfigJson,
				exportHint: m.sync.exportHintMini,
				importSection: m.sync.importSection,
				importFile: m.sync.importFile,
				pasteImport: m.sync.pasteImport,
				pastePlaceholderAny: m.sync.pastePlaceholderAny,
				parsePasteButton: m.sync.parsePasteButton,
				replannedWarning: m.sync.replannedWarning,
				noEntryChanges: m.sync.noEntryChanges,
				newTag: m.common.newTag,
				configChangesHeading: m.sync.configChangesHeading,
				applyConfigLabel: m.sync.applyConfigLabel,
				checkTheseHeading: m.sync.checkTheseHeading,
				skippedRowsHeading: m.sync.skippedRowsHeading,
				cancel: m.common.cancel,
				close: m.common.close,
				configImportHint: m.sync.configImportHint,
				configMatchesLocal: m.sync.configMatchesLocal,
				replaceConfigButton: m.sync.replaceConfigButton,
				configCannotImport: m.sync.configCannotImport,
				conflictsSection: m.sync.conflictsSection,
				noOpenConflicts: m.sync.noOpenConflicts,
				currentTag: m.common.currentTag,
				deleted: m.common.deleted,
				keepThis: m.sync.keepThis,
				restore: m.sync.restore,
				duplicatesSection: m.sync.duplicatesSection,
				noDuplicates: m.sync.noDuplicates,
				duplicateHint: m.sync.duplicateHint,
				differentSessions: m.sync.differentSessions,
				sameSession: m.sync.sameSession,
				duplicateFootnote: m.sync.duplicateFootnote,
			},
		})
	},

	async onExportSyncDelta() {
		const state = appStore.getState()
		if (!state.controller) return
		try {
			const res = await state.controller.exportSync({ mode: 'delta' })
			appStore.showToast({
				message:
					appStore.getLastExportOutcome() === 'copied'
						? state.messages.sync.copiedToClipboardToast
						: state.messages.sync.exportedDeltaToast(res.revisionCount),
			})
		} catch (err) {
			const msg = errorMessage(err)
			if (!/cancel/i.test(msg)) appStore.showToast({ message: state.messages.common.exportFailed, detail: msg })
		}
	},

	async onExportSyncFull() {
		const state = appStore.getState()
		if (!state.controller) return
		try {
			await state.controller.exportSync({ mode: 'full' })
			appStore.showToast({
				message: appStore.getLastExportOutcome() === 'copied' ? state.messages.sync.copiedToClipboardToast : state.messages.sync.exportedSyncToast,
			})
		} catch (err) {
			const msg = errorMessage(err)
			if (!/cancel/i.test(msg)) appStore.showToast({ message: state.messages.common.exportFailed, detail: msg })
		}
	},

	async onExportLog() {
		const state = appStore.getState()
		if (!state.controller) return
		try {
			await state.controller.exportLog()
			appStore.showToast({
				message: appStore.getLastExportOutcome() === 'copied' ? state.messages.sync.copiedToClipboardToast : state.messages.sync.exportedLogToast,
			})
		} catch (err) {
			const msg = errorMessage(err)
			if (!/cancel/i.test(msg)) appStore.showToast({ message: state.messages.common.exportFailed, detail: msg })
		}
	},

	async onExportConfig() {
		const state = appStore.getState()
		if (!state.controller) return
		try {
			await state.controller.exportConfig()
			appStore.showToast({
				message: appStore.getLastExportOutcome() === 'copied' ? state.messages.sync.copiedToClipboardToast : state.messages.sync.exportedConfigToast,
			})
		} catch (err) {
			const msg = errorMessage(err)
			if (!/cancel/i.test(msg)) appStore.showToast({ message: state.messages.common.exportFailed, detail: msg })
		}
	},

	async planFromBytes(fileName: string, bytes: Uint8Array) {
		const state = appStore.getState()
		if (!state.controller) return
		this.setData({ logError: '', logReplanned: false })
		const unified = await state.controller.planImportBytes(fileName, bytes)
		if (unified.kind === 'config') {
			this.rawLogPreview = null
			this.rawConfigPreview = unified.preview
		} else {
			this.rawConfigPreview = null
			this.rawLogPreview = unified
			this.changeLimit = 100
			this.applySyncConfig = unified.kind === 'sync' && unified.config !== null && unified.hasConfigDiff
		}
		this.setData({ showPaste: false })
		this.refresh()
	},

	async onPickImportFile() {
		const state = appStore.getState()
		if (!state.controller) return
		this.setData({ logError: '', logReplanned: false })
		try {
			const picked = await pickFileFromWeChatChat(['jsonl', 'json', 'csv', 'txt'], state.locale)
			if (!picked) return
			await this.planFromBytes(picked.name, picked.bytes)
		} catch (err) {
			this.setData({ logError: state.messages.sync.couldNotReadFile('file', errorMessage(err)) })
		}
	},

	onTogglePaste() {
		this.setData({ showPaste: !this.data.showPaste, logError: '' })
	},

	onPasteInput(e: WechatMiniprogram.BaseEvent<{ value: string }>) {
		this.setData({ pasteText: e.detail.value })
	},

	async onParsePaste() {
		const text = this.data.pasteText.trim()
		if (!text) return
		try {
			await this.planFromBytes('pasted.txt', encodeUtf8(text))
			this.setData({ pasteText: '' })
		} catch (err) {
			this.setData({ logError: errorMessage(err) })
		}
	},

	onShowMoreChanges() {
		this.changeLimit += 100
		this.refresh()
	},

	onSwitchApplySyncConfig(e: WechatMiniprogram.BaseEvent<{ value: boolean }>) {
		this.applySyncConfig = Boolean(e.detail.value)
		this.refresh()
	},

	onToggleApplySyncConfig() {
		this.applySyncConfig = !this.applySyncConfig
		this.refresh()
	},

	onCancelLogPreview() {
		this.rawLogPreview = null
		this.setData({ logPreview: null, logReplanned: false, logError: '' })
	},

	async onConfirmLogImport() {
		const state = appStore.getState()
		const preview = this.rawLogPreview
		if (!state.controller || !preview) return
		const revTotal = preview.plan.incoming.length + preview.plan.spreadsheetEdits.length
		const withConfig = preview.kind === 'sync' && this.applySyncConfig && preview.config !== null && preview.hasConfigDiff
		if (revTotal === 0 && !withConfig) {
			this.onCancelLogPreview()
			return
		}
		this.setData({ savingLogImport: true, logError: '' })
		try {
			const result = await state.controller.applyLogImport(preview, { applyConfig: withConfig })
			if ('replanned' in result) {
				this.rawLogPreview = result.replanned
				this.setData({ logReplanned: true })
				this.refresh()
			} else {
				this.rawLogPreview = null
				this.setData({ logPreview: null, logReplanned: false })
				appStore.showToast({
					message:
						preview.kind === 'sync'
							? state.messages.sync.importedSyncToast(result.saved, result.configUpdated)
							: state.messages.sync.importedRevisionsToast(result.saved),
				})
			}
		} catch (err) {
			this.setData({ logError: errorMessage(err) })
		} finally {
			this.setData({ savingLogImport: false })
		}
	},

	onCancelConfigPreview() {
		this.rawConfigPreview = null
		this.setData({ configPreview: null, logError: '' })
	},

	async onConfirmConfigImport() {
		const state = appStore.getState()
		const preview = this.rawConfigPreview
		if (!state.controller || !preview || !preview.ok) return
		try {
			await state.controller.applyConfigImport(preview.config)
			this.rawConfigPreview = null
			this.setData({ configPreview: null })
			appStore.showToast({ message: state.messages.sync.configReplacedToast })
		} catch (err) {
			this.setData({ logError: errorMessage(err) })
		}
	},

	onToggleResolved() {
		this.setData({ showResolved: !this.data.showResolved })
		this.refresh()
	},

	async onResolveConflict(
		e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { entryId: EntryId; revisionId: RevisionId; device: string; isCurrent: boolean }>,
	) {
		const state = appStore.getState()
		if (!state.controller || this.data.busyAction) return
		const { entryId, revisionId, device, isCurrent } = e.currentTarget.dataset
		this.setData({ busyAction: true })
		try {
			await state.controller.restoreRevision(entryId, revisionId)
			appStore.showToast({
				message: isCurrent ? state.messages.sync.keptVersionToast(device) : state.messages.sync.restoredVersionToast(device),
			})
		} catch (err) {
			appStore.showToast({ message: state.messages.common.couldNotSave, detail: errorMessage(err) })
		} finally {
			this.setData({ busyAction: false })
		}
	},

	async onAnswerDuplicate(e: WechatMiniprogram.BaseEvent<Record<string, unknown>, { index: number; answer: DuplicateAnswer }>) {
		const state = appStore.getState()
		if (!state.controller || this.data.busyAction) return
		const pair = state.controller.duplicates[Number(e.currentTarget.dataset.index)]
		const answer = e.currentTarget.dataset.answer
		if (!pair) return
		this.setData({ busyAction: true })
		try {
			await state.controller.answerDuplicate(pair, answer)
			appStore.showToast({
				message: answer === 'same-session' ? state.messages.sync.keptOneToast : state.messages.sync.keptBothToast,
			})
		} catch (err) {
			const detail = err instanceof StaleDuplicateError ? state.messages.sync.staleDuplicateError : errorMessage(err)
			appStore.showToast({ message: state.messages.common.couldNotSave, detail })
		} finally {
			this.setData({ busyAction: false })
		}
	},

	onToastAction() {
		void appStore.runToastAction()
	},

	onDismissToast() {
		appStore.dismissToast()
	},
})
