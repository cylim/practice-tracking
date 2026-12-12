// Import planning and Log health checks.
import { findPractice } from '../domain/catalog'
import { beats, currentEntries, instant, localDate, normalizeNote, sameContent, winningRevisions, type Content } from '../domain/entries'
import { entryIdFromText, measureKey, newRevisionId } from '../domain/ids'
import type { Catalog, Entry, EntryId, LocalDate, MeasureDef, MeasureKey, MeasureValues, PracticeId, Revision, RevisionId } from '../domain/types'
import { getMessages, type Locale, type Messages } from '../i18n/index'
import { decodeWindows1252, encodeUtf8 } from '../platform/encoding'
import type { ParsedLog, RowError } from './csv'
import { createEntry, nextRecordedAt } from './revise'
import type { WriteContext } from './revise'

/** One field change shown in the import preview, such as "Naga Kriya 8 → 6". */
export interface FieldChange {
	readonly entryId: EntryId
	readonly practiceId: PracticeId
	/** `performedAt`, `note`, `deleted`, `practiceId`, or a MeasureKey. */
	readonly field: 'performedAt' | 'note' | 'deleted' | 'practiceId' | MeasureKey
	/** Null when the Entry is new or the field was not recorded before. */
	readonly before: string | number | boolean | null
	readonly after: string | number | boolean | null
}

/** What the import of one Log CSV file would do. Nothing is saved until the Practitioner confirms. */
export interface ImportPlan {
	/** Intact Revisions this device lacks. */
	readonly incoming: readonly Revision[]
	/** New Revisions the app writes for `edited` and `new` rows. */
	readonly spreadsheetEdits: readonly Revision[]
	/** Every field change the import makes to a live Entry, for the preview. */
	readonly changes: readonly FieldChange[]
	/** `edited` rows whose values equal what this device already has. Nothing to do. */
	readonly unchangedEditedRows: number
	/** Edited rows skipped because this device lacks the Revision they were exported from. */
	readonly skippedEditedRows: number
	/**
	 * Rows this device already has: intact rows whose revisionId it holds, and `new` rows
	 * whose practiceId, performedAt, values, and note equal a live Entry's.
	 * The second kind stops a re-import of a spreadsheet file from creating its new Entries again.
	 */
	readonly alreadyPresent: number
	/**
	 * Warnings for the preview: a note that gained "?" where the device has non-ASCII text,
	 * a performedAt that lost its offset, a value outside a measure's allowed set,
	 * or an unknown practiceId.
	 */
	readonly warnings: readonly { readonly line: number; readonly message: string }[]
	/**
	 * Intact rows that cannot be saved: a Revision whose parentRevisionId leads back to itself,
	 * directly or through other Revisions. The preview lists them with the file's row errors.
	 */
	readonly errors: readonly RowError[]
}

type Warning = { readonly line: number; readonly message: string }

/** True when two copies of a Revision are equal. */
function sameRevision(a: Revision, b: Revision): boolean {
	return (
		a.v === b.v &&
		a.revisionId === b.revisionId &&
		a.entryId === b.entryId &&
		a.parentRevisionId === b.parentRevisionId &&
		a.recordedAt === b.recordedAt &&
		a.device === b.device &&
		a.deviceId === b.deviceId &&
		a.deleted === b.deleted &&
		a.pairedWith === b.pairedWith &&
		sameContent({ ...a, deleted: false }, { ...b, deleted: false })
	)
}

/**
 * The id a `new` row's Entry gets, the same on every device that imports the row.
 * It hashes performedAt's clock time without the offset: a cell written without an offset
 * gets the importing device's offset, which differs between devices in different zones.
 */
function newRowEntryId(draft: Content): EntryId {
	const values = Object.entries(draft.values)
		.sort(([a], [b]) => compareStrings(a, b))
		.map(([k, v]) => `${k}=${v}`)
	const clockTime = draft.performedAt.slice(0, 19)
	return entryIdFromText([draft.practiceId, clockTime, normalizeNote(draft.note), ...values].join('\u001f'))
}

/**
 * `start`, its parent, that Revision's parent, and so on. Stops at a parent missing from `byId`
 * or at a Revision already listed, so a parentRevisionId loop in stored data cannot hang a walk.
 */
function* lineage(start: Revision, byId: ReadonlyMap<RevisionId, Revision>): Generator<Revision> {
	const seen = new Set<RevisionId>()
	for (let cur: Revision | undefined = start; cur && !seen.has(cur.revisionId); ) {
		seen.add(cur.revisionId)
		yield cur
		if (cur.parentRevisionId === null) break
		const parent = byId.get(cur.parentRevisionId)
		if (!parent || parent.entryId !== start.entryId) break
		cur = parent
	}
}

/** True when `after` is `before`'s UTF-8 bytes read as Windows-1252, such as "நல்லது" turned into "à®¨à®²à¯...". */
function noteMisdecoded(before: string, after: string): boolean {
	return /[\u0080-\u{10ffff}]/u.test(before) && decodeWindows1252(encodeUtf8(before)) === after
}

/** True when `after` has "?" where `before` had a non-ASCII character, as a lossy spreadsheet save leaves it. */
function noteLostText(before: string, after: string): boolean {
	const b = Array.from(before)
	const a = Array.from(after)
	const nonAscii = (c: string | undefined) => c !== undefined && (c.codePointAt(0) ?? 0) > 0x7f
	if (a.some((c, i) => c === '?' && nonAscii(b[i]))) return true
	const questionMarks = (cs: string[]) => cs.filter((c) => c === '?').length
	return questionMarks(a) > questionMarks(b) && b.some(nonAscii) && !a.some(nonAscii)
}

function measureDef(catalog: Catalog, key: MeasureKey): MeasureDef | undefined {
	for (const p of catalog.practices) {
		for (const m of p.measures) if (measureKey(p.id, m.id) === key) return m
		for (const s of p.steps) for (const m of s.measures) if (measureKey(p.id, m.id, s.id) === key) return m
	}
	return undefined
}

/** Warnings about the content a spreadsheet row asks this device to write. */
function contentWarnings(line: number, content: Content, catalog: Catalog, msg: Messages['logImport']): Warning[] {
	if (content.deleted) return []
	const out: Warning[] = []
	if (!findPractice(catalog, content.practiceId)) out.push({ line, message: msg.unknownPracticeWarning(content.practiceId) })
	for (const [key, value] of Object.entries(content.values) as [MeasureKey, number][]) {
		const def = measureDef(catalog, key)
		if (def?.kind === 'count' && def.allowed && !def.allowed.includes(value)) {
			out.push({ line, message: msg.measureOutsideAllowed(key, value, def.allowed) })
		}
	}
	return out
}

/** Warnings that compare a spreadsheet-edited row with the Revision it was exported from. */
function damageWarnings(line: number, before: Revision, after: Content, msg: Messages['logImport']): Warning[] {
	const out: Warning[] = []
	if (noteLostText(before.note, after.note)) {
		out.push({ line, message: msg.noteLostNonAscii(after.note, before.note) })
	}
	if (noteMisdecoded(before.note, after.note)) {
		out.push({ line, message: msg.noteGarbledWindows1252(after.note, before.note) })
	}
	if (
		before.performedAt !== after.performedAt &&
		before.performedAt.slice(0, 19) === after.performedAt.slice(0, 19)
	) {
		out.push({ line, message: msg.performedAtOffsetChanged(before.performedAt, after.performedAt) })
	}
	return out
}

function fieldOrder(catalog: Catalog): (a: MeasureKey, b: MeasureKey) => number {
	const position = new Map(catalog.measureKeys.map((k, i) => [k, i]))
	return (a, b) => {
		const pa = position.get(a) ?? Infinity
		const pb = position.get(b) ?? Infinity
		if (pa !== pb) return pa - pb
		return a < b ? -1 : a > b ? 1 : 0
	}
}

/**
 * Field changes between an Entry's winner before and after the import.
 * `lastLive` is the content the Entry showed before it was deleted, when `before` is a delete.
 */
function diffWinners(before: Revision | undefined, after: Revision, catalog: Catalog, lastLive: Revision | undefined): FieldChange[] {
	const live = before && !before.deleted ? before : lastLive
	if (!before && after.deleted) return []
	if (before?.deleted && after.deleted) return []
	const change = (field: FieldChange['field'], b: FieldChange['before'], a: FieldChange['after']): FieldChange => ({
		entryId: after.entryId,
		practiceId: after.practiceId,
		field,
		before: b,
		after: a,
	})
	if (live && after.deleted) return [change('deleted', false, true)]
	const out: FieldChange[] = []
	if (before?.deleted) out.push(change('deleted', true, false))
	const from = (field: 'practiceId' | 'performedAt' | 'note') => (live ? live[field] : null)
	for (const field of ['practiceId', 'performedAt', 'note'] as const) {
		if (from(field) !== after[field]) out.push(change(field, from(field), after[field]))
	}
	const beforeValues: MeasureValues = live?.values ?? {}
	const keys = [...new Set([...Object.keys(beforeValues), ...Object.keys(after.values)] as MeasureKey[])].sort(fieldOrder(catalog))
	for (const key of keys) {
		const b = beforeValues[key] ?? null
		const a = after.values[key] ?? null
		if (b !== a) out.push(change(key, b, a))
	}
	return out
}

/**
 * Plans the import of `parsed` (either Sync NDJSON Revisions or Spreadsheet CSV rows) into a device holding `local`.
 * - `intact` rows are imported verbatim after deduplication and ancestry checks.
 * - `csv-entry` rows are diffed against the current live winner for `entryId`; if changed, a new edit Revision is planned.
 * - `new` rows become new Entries with deterministic `entryId`s so re-importing the same CSV is idempotent.
 */
export function planImport(local: readonly Revision[], parsed: ParsedLog, catalog: Catalog, ctx: WriteContext, locale: Locale = 'en'): ImportPlan {
	const msg = getMessages(locale).logImport
	const warnings: Warning[] = []
	const byId = new Map<RevisionId, Revision>()
	const histories = new Map<EntryId, Revision[]>()
	const beforeWinners = new Map<EntryId, Revision>()
	const winnersByEntry = new Map<EntryId, Revision>()

	const addLocal = (r: Revision) => {
		byId.set(r.revisionId, r)
		const h = histories.get(r.entryId)
		if (h) h.push(r)
		else histories.set(r.entryId, [r])
		const cur = winnersByEntry.get(r.entryId)
		if (!cur || beats(r, cur)) {
			winnersByEntry.set(r.entryId, r)
			beforeWinners.set(r.entryId, r)
		}
	}
	for (const r of local) addLocal(r)

	let alreadyPresent = 0
	let unchangedEditedRows = 0
	let skippedEditedRows = 0

	// 1. Intact Revisions from Sync NDJSON files.
	const fromFile = new Map<RevisionId, { readonly line: number; readonly revision: Revision }>()
	const disputed = new Set<RevisionId>()
	for (const row of parsed.rows) {
		if (row.kind !== 'intact') continue
		const r = row.revision
		const held = byId.get(r.revisionId)
		if (held) {
			alreadyPresent++
			if (!sameRevision(held, r)) {
				warnings.push({ line: row.line, message: msg.revisionDiffersLocal(r.revisionId) })
			}
			continue
		}
		const seen = fromFile.get(r.revisionId)
		if (!seen) fromFile.set(r.revisionId, { line: row.line, revision: r })
		else if (!sameRevision(seen.revision, r)) {
			disputed.add(r.revisionId)
			warnings.push({ line: row.line, message: msg.revisionDuplicateInFile(r.revisionId, seen.line) })
		}
	}
	const candidates = [...fromFile.values()].filter((x) => !disputed.has(x.revision.revisionId))
	const ancestry = new Map<RevisionId, Revision>(byId)
	for (const { revision } of candidates) ancestry.set(revision.revisionId, revision)

	const errors: RowError[] = []
	// Memoized cycle detection across all candidates: O(N) even on a 100k-revision linear chain.
	// 1 = on active path, 2 = not its own ancestor, 3 = on a cycle (its own ancestor).
	const cycleState = new Map<RevisionId, 1 | 2 | 3>()
	const isOwnAncestor = (start: Revision): boolean => {
		const cached = cycleState.get(start.revisionId)
		if (cached !== undefined) return cached === 3
		const path: RevisionId[] = []
		const pathIndex = new Map<RevisionId, number>()
		let cur: Revision | undefined = start
		while (cur) {
			const st = cycleState.get(cur.revisionId)
			if (st === 1) {
				const cycleStart = pathIndex.get(cur.revisionId)!
				for (let i = 0; i < path.length; i++) {
					cycleState.set(path[i]!, i >= cycleStart ? 3 : 2)
				}
				return cycleState.get(start.revisionId) === 3
			}
			if (st !== undefined) break
			pathIndex.set(cur.revisionId, path.length)
			cycleState.set(cur.revisionId, 1)
			path.push(cur.revisionId)
			if (cur.parentRevisionId === null) break
			const parent = ancestry.get(cur.parentRevisionId)
			if (!parent || parent.entryId !== start.entryId) break
			cur = parent
		}
		for (const id of path) cycleState.set(id, 2)
		return false
	}

	const incomingRows = candidates.filter(({ line, revision }) => {
		if (revision.parentRevisionId !== null) {
			const parent = ancestry.get(revision.parentRevisionId)
			if (parent && parent.entryId !== revision.entryId) {
				errors.push({ line, message: msg.parentWrongEntry(revision.revisionId, revision.parentRevisionId) })
				return false
			}
		}
		if (!isOwnAncestor(revision)) return true
		errors.push({ line, message: msg.revisionOwnAncestor(revision.revisionId) })
		return false
	})
	const incoming = incomingRows.map((x) => x.revision)

	const practiceIds = new Set(catalog.practices.map((p) => p.id))
	const unknownPractices = new Map<PracticeId, number>()
	for (const { line, revision } of incomingRows) {
		if (!revision.deleted && !practiceIds.has(revision.practiceId) && !unknownPractices.has(revision.practiceId)) {
			unknownPractices.set(revision.practiceId, line)
		}
	}
	for (const [practiceId, line] of unknownPractices) {
		warnings.push({ line, message: msg.practiceNotInCatalogHint(practiceId) })
	}

	const touchedEntries = new Set<EntryId>()
	const addIncomingOrEdit = (r: Revision) => {
		byId.set(r.revisionId, r)
		const h = histories.get(r.entryId)
		if (h) h.push(r)
		else histories.set(r.entryId, [r])
		const cur = winnersByEntry.get(r.entryId)
		if (!cur || beats(r, cur)) winnersByEntry.set(r.entryId, r)
		touchedEntries.add(r.entryId)
	}
	for (const r of incoming) addIncomingOrEdit(r)

	// 2. Spreadsheet CSV rows (`csv-entry` and `new`).
	const spreadsheetEdits: Revision[] = []
	let liveByDay: Map<LocalDate, Entry[]> | null = null
	const ensureLiveByDay = (): Map<LocalDate, Entry[]> => {
		if (!liveByDay) {
			liveByDay = new Map()
			for (const w of winnersByEntry.values()) {
				if (w.deleted) continue
				const day = localDate(w.performedAt)
				const list = liveByDay.get(day)
				if (list) list.push(w as Entry)
				else liveByDay.set(day, [w as Entry])
			}
		}
		return liveByDay
	}

	const write = (r: Revision) => {
		spreadsheetEdits.push(r)
		addIncomingOrEdit(r)
		if (liveByDay && !r.deleted) {
			const day = localDate(r.performedAt)
			const list = liveByDay.get(day)
			if (list) list.push(r as Entry)
			else liveByDay.set(day, [r as Entry])
		}
	}

	const csvEntryRows = parsed.rows.filter((row) => row.kind === 'csv-entry')
	const newRows = parsed.rows.filter((row) => row.kind === 'new')

	for (const row of csvEntryRows) {
		const winner = winnersByEntry.get(row.entryId)
		if (!winner || winner.deleted) {
			warnings.push({ line: row.line, message: msg.editedFromUnknownVersion(row.entryId) })
			skippedEditedRows++
			continue
		}
		// Preserve winner's seconds when CSV omitted seconds (e.g. Excel formatting 06:10:42 as 06:10)
		// and date, hour, minute, and timezone offset still match.
		let performedAt = row.draft.performedAt
		if (
			!row.timeHadSeconds &&
			performedAt.slice(0, 16) === winner.performedAt.slice(0, 16) &&
			performedAt.slice(19) === winner.performedAt.slice(19)
		) {
			performedAt = winner.performedAt
		}
		const content: Content = {
			deleted: false,
			practiceId: row.draft.practiceId,
			performedAt,
			values: row.omittedFields?.values ? winner.values : row.draft.values,
			note: row.omittedFields?.note ? winner.note : row.draft.note,
		}
		if (sameContent(winner, content)) {
			unchangedEditedRows++
			continue
		}
		warnings.push(...damageWarnings(row.line, winner, content, msg))
		warnings.push(...contentWarnings(row.line, content, catalog, msg))
		const history = histories.get(row.entryId) ?? []
		write({
			v: 1,
			revisionId: newRevisionId(),
			entryId: row.entryId,
			parentRevisionId: winner.revisionId,
			recordedAt: nextRecordedAt(history, ctx),
			device: ctx.device,
			deviceId: ctx.deviceId,
			deleted: false,
			practiceId: content.practiceId,
			performedAt: content.performedAt,
			values: { ...content.values },
			note: content.note,
			pairedWith: winner.pairedWith,
		})
	}

	for (const row of newRows) {
		const draft = row.draft
		const asContent: Content = {
			practiceId: draft.practiceId,
			performedAt: draft.performedAt,
			values: draft.values,
			note: draft.note,
			deleted: false,
		}
		const entryId = newRowEntryId(asContent)
		const dayEntries = ensureLiveByDay().get(localDate(draft.performedAt)) ?? []
		const existing = histories.has(entryId) || dayEntries.some((w) => sameContent(w, asContent))
		if (existing) {
			alreadyPresent++
			continue
		}
		warnings.push(...contentWarnings(row.line, asContent, catalog, msg))
		write({ ...createEntry(draft, ctx), entryId })
	}

	// 3. Diff only touched Entries (O(|incoming| + |edits|), never scans the full 100k Log).
	const changedWinners: Revision[] = []
	for (const entryId of touchedEntries) {
		const w = winnersByEntry.get(entryId)
		if (w && beforeWinners.get(entryId)?.revisionId !== w.revisionId) changedWinners.push(w)
	}
	changedWinners.sort((a, b) => instant(a.performedAt) - instant(b.performedAt) || (a.entryId < b.entryId ? -1 : 1))

	const lastLive = (r: Revision | undefined): Revision | undefined => {
		if (r) for (const x of lineage(r, byId)) if (!x.deleted) return x
		return undefined
	}
	const changes = changedWinners.flatMap((w) => {
		const was = beforeWinners.get(w.entryId)
		return diffWinners(was, w, catalog, lastLive(was))
	})

	warnings.sort((a, b) => a.line - b.line)
	return { incoming, spreadsheetEdits, changes, unchangedEditedRows, skippedEditedRows, alreadyPresent, warnings, errors }
}

/** Two or more Revisions of one Entry that share a parent: changes made on devices that had not seen each other. */
export interface Conflict {
	readonly entryId: EntryId
	/** The Revision both sides replaced. Null when the sides are two first Revisions of one Entry. */
	readonly parentRevisionId: RevisionId | null
	/** All Revisions with that parent. The winner by ADR 0001 order comes first. */
	readonly revisions: readonly Revision[]
	/**
	 * The latest Revisions of the branches that lost here: leaves (Revisions no other Revision
	 * names as parent) whose content differs from the Entry's winner and whose branch left the
	 * winner's line at this Conflict. Empty once the Practitioner has settled it.
	 */
	readonly losing: readonly Revision[]
}

const byOrder = (a: Revision, b: Revision) => (beats(a, b) ? -1 : beats(b, a) ? 1 : 0)

/** Conflicts within one Entry's Revision history. */
export function conflictsForEntry(entryId: EntryId, history: readonly Revision[]): Conflict[] {
	if (history.length < 2) return []
	const winner = winningRevisions(history).get(entryId)
	if (!winner) return []
	const byId = new Map<RevisionId, Revision>()
	const children = new Map<RevisionId | null, Revision[]>()
	for (const r of history) {
		byId.set(r.revisionId, r)
		const list = children.get(r.parentRevisionId)
		if (list) list.push(r)
		else children.set(r.parentRevisionId, [r])
	}

	const winnerLine = new Set([...lineage(winner, byId)].map((r) => r.revisionId))
	const losingAt = new Map<RevisionId | null, Revision[]>()
	for (const leaf of history) {
		if (children.has(leaf.revisionId) || leaf === winner || sameContent(leaf, winner)) continue
		// The same change made from the same version on the winner's line, such as one file imported on two devices.
		const twin = (children.get(leaf.parentRevisionId) ?? []).some((s) => s !== leaf && winnerLine.has(s.revisionId) && sameContent(s, leaf))
		if (twin) continue
		// Walk up to where this branch leaves the winner's line.
		let cur = leaf
		for (const r of lineage(leaf, byId)) {
			if (winnerLine.has(r.revisionId)) break
			cur = r
		}
		const list = losingAt.get(cur.parentRevisionId)
		if (list) list.push(leaf)
		else losingAt.set(cur.parentRevisionId, [leaf])
	}

	const out: Conflict[] = []
	for (const [parentRevisionId, sides] of children) {
		if (sides.length < 2) continue
		const losing = (losingAt.get(parentRevisionId) ?? []).sort(byOrder)
		const [head, ...rest] = sides
		if (losing.length === 0 && head && rest.every((r) => sameContent(r, head))) continue
		out.push({ entryId, parentRevisionId, revisions: [...sides].sort(byOrder), losing })
	}
	return out
}

/**
 * Every Conflict in the Log (ADR 0001 merge step 3). A group of sides with the same content,
 * such as one answer given on two devices, is not a Conflict unless a branch below it still differs.
 */
export function findConflicts(revisions: readonly Revision[]): Conflict[] {
	const histories = new Map<EntryId, Revision[]>()
	for (const r of revisions) {
		const h = histories.get(r.entryId)
		if (h) h.push(r)
		else histories.set(r.entryId, [r])
	}
	const out: Conflict[] = []
	for (const [entryId, history] of histories) {
		if (history.length < 2) continue
		for (const c of conflictsForEntry(entryId, history)) out.push(c)
	}
	return out.sort((a, b) => compareStrings(a.entryId, b.entryId) || compareStrings(a.parentRevisionId ?? '', b.parentRevisionId ?? ''))
}

/** Two live Entries that may be one real session logged on two devices. */
export interface DuplicatePair {
	readonly a: Revision
	readonly b: Revision
}

const DUPLICATE_WINDOW_MS = 30 * 60 * 1000

/**
 * Live Entries of the same Practice whose performedAt are within 30 minutes and whose
 * first Revisions came from different devices, minus pairs already answered through pairedWith.
 * Devices differ by deviceId, so a renamed device never pairs with itself.
 * When `precomputedLive` is provided, it must contain the exact live Entries of `revisions`
 * sorted ascending by `instant(performedAt)`, as returned by `currentEntries` or `entriesFromWinners`.
 */
export function findDuplicates(revisions: readonly Revision[], precomputedLive?: readonly Entry[]): DuplicatePair[] {
	const firstDevice = new Map<EntryId, Revision>()
	const answered = new Set<string>()
	const pairKey = (x: EntryId, y: EntryId) => (x < y ? `${x} ${y}` : `${y} ${x}`)
	for (const r of revisions) {
		const earliest = firstDevice.get(r.entryId)
		if (!earliest || beats(earliest, r)) firstDevice.set(r.entryId, r)
		if (r.pairedWith !== null) answered.add(pairKey(r.entryId, r.pairedWith))
	}
	// currentEntries sorts by performedAt, so each Entry only needs to look forward.
	const live = precomputedLive ?? currentEntries(revisions)
	const out: DuplicatePair[] = []
	for (let i = 0; i < live.length; i++) {
		const a = live[i]
		if (!a) continue
		for (let j = i + 1; j < live.length; j++) {
			const b = live[j]
			if (!b) continue
			if (instant(b.performedAt) - instant(a.performedAt) > DUPLICATE_WINDOW_MS) break
			if (a.practiceId !== b.practiceId) continue
			if (firstDevice.get(a.entryId)?.deviceId === firstDevice.get(b.entryId)?.deviceId) continue
			if (answered.has(pairKey(a.entryId, b.entryId))) continue
			const aFirst = instant(a.performedAt) < instant(b.performedAt) || (instant(a.performedAt) === instant(b.performedAt) && a.entryId < b.entryId)
			out.push(aFirst ? { a, b } : { a: b, b: a })
		}
	}
	return out
}

function compareStrings(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0
}
