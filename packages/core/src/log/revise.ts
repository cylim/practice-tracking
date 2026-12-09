// Every way the app writes a new Revision. Rules: docs/adr/0001-append-only-csv-of-revisions.md.
import { normalizeNote, sameContent, winningRevisions } from '../domain/entries'
import { newEntryId, newRevisionId } from '../domain/ids'
import type { DeviceId, EntryDraft, EntryId, Revision, RevisionId, UtcDateTime } from '../domain/types'

/** The clock and the device that write a Revision. */
export interface WriteContext {
	readonly now: Date
	/** The device's current name. */
	readonly device: string
	readonly deviceId: DeviceId
}

/**
 * `recordedAt` for a new Revision of an Entry: the later of `now` and 1 ms after
 * the Entry's latest Revision, so an edit always sorts after what it edits.
 */
export function nextRecordedAt(existing: readonly Revision[], ctx: WriteContext): UtcDateTime {
	let t = ctx.now.getTime()
	for (const r of existing) t = Math.max(t, Date.parse(r.recordedAt) + 1)
	return new Date(t).toISOString() as UtcDateTime
}

/** The first Revision of a new Entry. */
export function createEntry(draft: EntryDraft, ctx: WriteContext): Revision {
	return {
		v: 1,
		revisionId: newRevisionId(),
		entryId: newEntryId(),
		parentRevisionId: null,
		recordedAt: nextRecordedAt([], ctx),
		device: ctx.device,
		deviceId: ctx.deviceId,
		deleted: false,
		practiceId: draft.practiceId,
		performedAt: draft.performedAt,
		values: { ...draft.values },
		note: normalizeNote(draft.note),
		pairedWith: null,
	}
}

/** The current winner of one Entry's history. Throws on an empty history. */
function winnerOf(history: readonly Revision[]): Revision {
	const [winner] = winningRevisions(history).values()
	if (!winner) throw new Error('Entry has no Revisions')
	return winner
}

type NewContent = Pick<Revision, 'deleted' | 'practiceId' | 'performedAt' | 'values' | 'note' | 'pairedWith'>

/** A new Revision of `history`'s Entry that replaces `parent`. */
function childOf(history: readonly Revision[], parent: Revision, content: NewContent, ctx: WriteContext): Revision {
	return {
		v: 1,
		revisionId: newRevisionId(),
		entryId: parent.entryId,
		parentRevisionId: parent.revisionId,
		recordedAt: nextRecordedAt(history, ctx),
		device: ctx.device,
		deviceId: ctx.deviceId,
		deleted: content.deleted,
		practiceId: content.practiceId,
		performedAt: content.performedAt,
		values: { ...content.values },
		note: normalizeNote(content.note),
		pairedWith: content.pairedWith,
	}
}

/** A new Revision that replaces the current winner of `history`. */
function successor(history: readonly Revision[], content: NewContent, ctx: WriteContext): Revision {
	return childOf(history, winnerOf(history), content, ctx)
}

/**
 * A Revision that changes an existing Entry. `history` is every Revision of that Entry.
 * The parent is the current winner.
 */
export function editEntry(history: readonly Revision[], draft: EntryDraft, ctx: WriteContext): Revision {
	return successor(history, { ...draft, deleted: false, pairedWith: null }, ctx)
}

/** A delete Revision. Copies practiceId and performedAt from the winner, empties values and note. */
export function deleteEntry(history: readonly Revision[], ctx: WriteContext): Revision {
	return deleteWithPair(history, null, ctx)
}

function deleteWithPair(history: readonly Revision[], pairedWith: EntryId | null, ctx: WriteContext): Revision {
	const winner = winnerOf(history)
	return successor(
		history,
		{ deleted: true, practiceId: winner.practiceId, performedAt: winner.performedAt, values: {}, note: '', pairedWith },
		ctx,
	)
}

/**
 * Makes the content of `revisionId` current and settles every Conflict of the Entry.
 * Writes one Revision with that content on each leaf (a Revision no other Revision names
 * as its parent) whose content differs, the current winner last. In a history without
 * Conflicts that is one Revision whose parent is the winner. Restoring the winner's own
 * content writes only on the losing leaves, which is how "Keep this" settles a Conflict.
 */
export function restoreRevision(history: readonly Revision[], revisionId: RevisionId, ctx: WriteContext): Revision[] {
	const target = history.find((r) => r.revisionId === revisionId)
	if (!target) throw new Error(`Revision ${revisionId} is not in this Entry's history`)
	const winner = winnerOf(history)
	const parents = new Set(history.map((r) => r.parentRevisionId))
	const leaves = history.filter((r) => !parents.has(r.revisionId) && r !== winner)
	const written: Revision[] = []
	for (const leaf of [...leaves, winner]) {
		if (sameContent(leaf, target)) continue
		written.push(childOf([...history, ...written], leaf, { ...target, pairedWith: null }, ctx))
	}
	return written
}

export type DuplicateAnswer = 'same-session' | 'different-sessions'

/** A likely-duplicate answer about a pair whose Entries are no longer both live. */
export class StaleDuplicateError extends Error {
	constructor() {
		super('One of these Entries was deleted since this list was shown, so nothing was saved.')
		this.name = 'StaleDuplicateError'
	}
}

/**
 * Answers a likely-duplicate flag about Entries `a` and `b`.
 * `same-session`: deletes the Entry that is not the survivor, with pairedWith = survivor.
 * The survivor is the Entry with the smaller entryId. An entryId never changes, so two devices
 * that answer separately delete the same side even when one of them edited a side first.
 * `different-sessions`: appends a copy of `a`'s winner with pairedWith = b.
 * Throws StaleDuplicateError when either Entry is deleted, so a stale answer never deletes the other.
 */
export function answerDuplicate(
	historyA: readonly Revision[],
	historyB: readonly Revision[],
	answer: DuplicateAnswer,
	ctx: WriteContext,
): Revision {
	const a = winnerOf(historyA)
	const b = winnerOf(historyB)
	if (a.deleted || b.deleted) throw new StaleDuplicateError()
	if (answer === 'different-sessions') return successor(historyA, { ...a, pairedWith: b.entryId }, ctx)
	return a.entryId < b.entryId ? deleteWithPair(historyB, a.entryId, ctx) : deleteWithPair(historyA, b.entryId, ctx)
}
