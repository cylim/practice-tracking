// Pure Catalog edits for the Settings screen. Groups, Practices, and Steps are renamed or
// hidden, never deleted, and every new MeasureKey is appended to `measureKeys`.
import { practiceMeasureKeys } from '../domain/catalog'
import { measureKey, randomBase32 } from '../domain/ids'
import type { Catalog, GroupDef, GroupId, MeasureDef, MeasureId, MeasureKey, PracticeDef, PracticeId, StepDef, StepId, Unit } from '../domain/types'
import { displayPracticeName, displayStepName, getMessages, type Locale } from '../i18n/index'

export type NewMeasure = { readonly kind: 'count'; readonly unit: Unit; readonly default: number } | { readonly kind: 'done' }

/**
 * A lowercase id made from a name, unique among `taken`: "Kapalbhati" becomes "kapalbhati",
 * then "kapalbhati-2". Letters of any script stay, so "ஜல நேதி" becomes "ஜல-நேதி". `taken` holds
 * only this device's ids, so a name with no letters or digits gets a random id that another
 * device cannot also pick.
 */
export function uniqueId(name: string, taken: Iterable<string>): string {
	const used = new Set(taken)
	const base =
		name
			.toLowerCase()
			// Strip accents from Latin letters only; other scripts keep their vowel signs.
			.normalize('NFKD')
			.replace(/([a-z])\p{M}+/gu, '$1')
			.normalize('NFC')
			.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
			.replace(/^-+|-+$/g, '') || `item-${randomBase32(8)}`
	if (!used.has(base)) return base
	let n = 2
	while (used.has(`${base}-${n}`)) n++
	return `${base}-${n}`
}

function makeMeasure(m: NewMeasure): MeasureDef {
	return m.kind === 'done'
		? { kind: 'done', id: 'done' as MeasureId, default: 1 }
		: { kind: 'count', id: m.unit as string as MeasureId, unit: m.unit, default: m.default }
}

// A Config import can drop a Practice or Step while `measureKeys` keeps its keys, and Entries in
// the Log still use those keys. A new id must avoid every id the keys name, or old Entries would
// attach to the new Practice or Step.

/** Practice ids taken by the Catalog or named by a MeasureKey. */
function takenPracticeIds(catalog: Catalog): string[] {
	return [...catalog.practices.map((p) => p.id), ...catalog.measureKeys.map((k) => k.split('/')[0] ?? '')]
}

/** Step ids of a Practice taken by its Steps or named by a MeasureKey `<practiceId>/<stepId>/<measureId>`. */
function takenStepIds(catalog: Catalog, practice: PracticeDef): string[] {
	const inKeys = catalog.measureKeys.flatMap((k) => {
		const [practiceId, stepId, measureId] = k.split('/')
		return practiceId === practice.id && stepId !== undefined && measureId !== undefined ? [stepId] : []
	})
	return [...practice.steps.map((s) => s.id), ...inKeys]
}

function appendKeys(existing: readonly MeasureKey[], keys: readonly MeasureKey[]): MeasureKey[] {
	const out = [...existing]
	const seen = new Set(existing)
	for (const k of keys) {
		if (seen.has(k)) continue
		seen.add(k)
		out.push(k)
	}
	return out
}

export function updateGroup(catalog: Catalog, id: GroupId, patch: Partial<Pick<GroupDef, 'name' | 'hidden'>>): Catalog {
	return { ...catalog, groups: catalog.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }
}

export function updatePractice(catalog: Catalog, id: PracticeId, patch: Partial<Pick<PracticeDef, 'name' | 'hidden'>>): Catalog {
	return { ...catalog, practices: catalog.practices.map((p) => (p.id === id ? { ...p, ...patch } : p)) }
}

export function updateStep(catalog: Catalog, practiceId: PracticeId, stepId: StepId, patch: Partial<Pick<StepDef, 'name' | 'hidden' | 'hint'>>): Catalog {
	return {
		...catalog,
		practices: catalog.practices.map((p) =>
			p.id === practiceId ? { ...p, steps: p.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)) } : p,
		),
	}
}

export type MeasurePatch = { readonly default?: number; readonly allowed?: readonly number[] | null }

/** Changes a measure's Default or allowed values. `allowed: null` removes the allowed set. */
export function updateMeasure(catalog: Catalog, practiceId: PracticeId, stepId: StepId | undefined, measureId: MeasureId, patch: MeasurePatch): Catalog {
	const apply = (m: MeasureDef): MeasureDef => {
		if (m.id !== measureId) return m
		if (m.kind === 'done') return patch.default === undefined ? m : { ...m, default: patch.default ? 1 : 0 }
		const next: { -readonly [K in keyof typeof m]: (typeof m)[K] } = { ...m }
		if (patch.default !== undefined) next.default = patch.default
		if (patch.allowed === null) delete next.allowed
		else if (patch.allowed !== undefined) next.allowed = patch.allowed
		return next
	}
	return {
		...catalog,
		practices: catalog.practices.map((p) => {
			if (p.id !== practiceId) return p
			if (stepId === undefined) return { ...p, measures: p.measures.map(apply) }
			return { ...p, steps: p.steps.map((s) => (s.id === stepId ? { ...s, measures: s.measures.map(apply) } : s)) }
		}),
	}
}

export type NewPractice =
	| { readonly groupId: GroupId; readonly name: string; readonly measure: NewMeasure }
	| { readonly groupId: GroupId; readonly name: string; readonly firstStep: { readonly name: string; readonly measure: NewMeasure } }

/** Adds a Practice at the end of its Group's list and appends its MeasureKeys. */
export function addPractice(catalog: Catalog, input: NewPractice): { readonly catalog: Catalog; readonly practiceId: PracticeId } {
	const id = uniqueId(input.name, takenPracticeIds(catalog)) as PracticeId
	const base = { id, groupId: input.groupId, name: input.name.trim() }
	const practice: PracticeDef =
		'measure' in input
			? { ...base, measures: [makeMeasure(input.measure)], steps: [] }
			: {
					...base,
					measures: [],
					steps: [{ id: (uniqueId(input.firstStep.name, []) as StepId), name: input.firstStep.name.trim(), measures: [makeMeasure(input.firstStep.measure)] }],
				}
	let lastInGroup = -1
	catalog.practices.forEach((p, i) => {
		if (p.groupId === input.groupId) lastInGroup = i
	})
	const practices = [...catalog.practices]
	practices.splice(lastInGroup === -1 ? practices.length : lastInGroup + 1, 0, practice)
	return {
		catalog: { ...catalog, practices, measureKeys: appendKeys(catalog.measureKeys, practiceMeasureKeys(practice)) },
		practiceId: id,
	}
}

/** True when a Step can be added: the Practice records its values in Steps, not on itself. */
export function canAddStep(practice: PracticeDef): boolean {
	return practice.measures.length === 0
}

/** Adds a Step at the end of a Practice and appends its MeasureKey. */
export function addStep(catalog: Catalog, practiceId: PracticeId, name: string, measure: NewMeasure): Catalog {
	let added: MeasureKey[] = []
	const practices = catalog.practices.map((p) => {
		if (p.id !== practiceId || !canAddStep(p)) return p
		const stepId = uniqueId(name, takenStepIds(catalog, p)) as StepId
		const def = makeMeasure(measure)
		added = [measureKey(p.id, def.id, stepId)]
		return { ...p, steps: [...p.steps, { id: stepId, name: name.trim(), measures: [def] }] }
	})
	return { ...catalog, practices, measureKeys: appendKeys(catalog.measureKeys, added) }
}

/** Parses "4, 6, 8" into allowed values. Blank means no allowed set. */
export function parseAllowed(text: string, locale: Locale = 'en'): { readonly ok: true; readonly allowed: readonly number[] | null } | { readonly ok: false; readonly message: string } {
	const parts = text
		.split(/[\s,，]+/)
		.map((s) => s.trim())
		.filter(Boolean)
	if (parts.length === 0) return { ok: true, allowed: null }
	const numbers = parts.map(Number)
	if (numbers.some((n) => !Number.isInteger(n) || n < 0)) return { ok: false, message: getMessages(locale).validation.allowedValuesInvalid }
	return { ok: true, allowed: [...new Set(numbers)].sort((a, b) => a - b) }
}

/** Problems that block saving the Catalog, in words. */
export function catalogProblems(catalog: Catalog, locale: Locale = 'en'): string[] {
	const v = getMessages(locale).validation
	const problems: string[] = []
	for (const g of catalog.groups) if (!g.name.trim()) problems.push(v.groupNeedsName(g.id))
	for (const p of catalog.practices) {
		if (!p.name.trim()) problems.push(v.practiceNeedsName(p.id))
		const pLabel = p.name.trim() ? displayPracticeName(p, locale) : p.id
		const check = (m: MeasureDef, where: string) => {
			if (m.kind !== 'count') return
			if (!Number.isFinite(m.default) || m.default < 0) problems.push(v.defaultNonNegative(where))
			if (m.allowed && m.allowed.length > 0 && !m.allowed.includes(m.default)) problems.push(v.defaultOutsideAllowed(where, m.default, m.allowed))
		}
		for (const m of p.measures) check(m, pLabel)
		for (const s of p.steps) {
			if (!s.name.trim()) problems.push(v.stepNeedsName(pLabel))
			const sLabel = s.name.trim() ? displayStepName(p.id, s, locale) : s.id
			for (const m of s.measures) check(m, `${pLabel}, ${sLabel}`)
		}
	}
	return problems
}
