// Config JSON export and import. An import replaces the local Config after a preview.
import { practiceMeasureKeys } from '../domain/catalog'
import type {
	Catalog,
	Config,
	GroupDef,
	GroupId,
	LocalDate,
	Mandala,
	MeasureDef,
	MeasureId,
	MeasureKey,
	PracticeDef,
	PracticeId,
	Routine,
	StepDef,
	StepId,
	Unit,
} from '../domain/types'
import { displayGroupName, displayPracticeName, displayStepName, getMessages, type Locale } from '../i18n/index'

/** Pretty-printed JSON, stable key order. */
export function encodeConfigJson(config: Config): string {
	return `${JSON.stringify(configJson(config), null, 2)}\n`
}

// Each *Json function lists keys in the order the file writes them.
// Optional fields appear only when set, and `hidden` only when true.

const configJson = (c: Config) => ({ v: c.v, catalog: catalogJson(c.catalog), routines: c.routines.map(routineJson) })

const catalogJson = (c: Catalog) => ({
	groups: c.groups.map((g) => ({ id: g.id, name: g.name, ...(g.hidden ? { hidden: true } : {}) })),
	practices: c.practices.map(practiceJson),
	measureKeys: [...c.measureKeys],
})

const practiceJson = (p: PracticeDef) => ({
	id: p.id,
	groupId: p.groupId,
	name: p.name,
	...(p.hidden ? { hidden: true } : {}),
	measures: p.measures.map(measureJson),
	steps: p.steps.map(stepJson),
})

const stepJson = (s: StepDef) => ({
	id: s.id,
	name: s.name,
	...(s.hint !== undefined ? { hint: s.hint } : {}),
	...(s.hidden ? { hidden: true } : {}),
	measures: s.measures.map(measureJson),
})

const measureJson = (m: MeasureDef) =>
	m.kind === 'done'
		? { kind: m.kind, id: m.id, default: m.default }
		: {
				kind: m.kind,
				id: m.id,
				unit: m.unit,
				default: m.default,
				...(m.allowed ? { allowed: [...m.allowed] } : {}),
				...(m.multiplies !== undefined ? { multiplies: m.multiplies } : {}),
			}

const routineJson = (r: Routine) => ({
	id: r.id,
	practiceId: r.practiceId,
	timesPerDay: r.timesPerDay,
	since: r.since,
	...(r.until !== undefined ? { until: r.until } : {}),
	...(r.mandala ? { mandala: { startDate: r.mandala.startDate, days: r.mandala.days } } : {}),
})

export type ConfigParseResult = { readonly ok: true; readonly config: Config } | { readonly ok: false; readonly errors: readonly string[] }

/**
 * Parses and validates Config JSON from a file. Rejects unknown `v`, duplicate ids,
 * Routines that name unknown Practices, and a Routine `until` before its `since`.
 * `measureKeys` is append only, so the result keeps every key the current Config has, in its
 * position, even when the file lacks it. Then come new keys from the file, then keys of
 * Practices the file's list lacks.
 */
export function parseConfigJson(text: string, current: Config): ConfigParseResult {
	const fail = (errors: string[]): ConfigParseResult => ({ ok: false, errors })
	let raw: unknown
	try {
		raw = JSON.parse(text)
	} catch (e) {
		return fail([`The file is not valid JSON: ${e instanceof Error ? e.message : String(e)}`])
	}
	if (!isObj(raw)) return fail(['The file is not a Config: expected a JSON object'])
	if (raw.v !== 1) return fail([`Config version ${show(raw.v)} is not supported: this app reads version 1`])
	if (!isObj(raw.catalog)) return fail(['The Config has no catalog object'])

	const errors: string[] = []
	const groups = parseList(raw.catalog.groups, 'catalog.groups', errors, (g, i) => parseGroup(g, i, errors))
	uniqueIds(groups, (id) => `Group "${id}" appears more than once`, errors)
	const groupIds = new Set(groups.map((g) => g.id))
	const practices = parseList(raw.catalog.practices, 'catalog.practices', errors, (p, i) => parsePractice(p, i, groupIds, errors))
	uniqueIds(practices, (id) => `Practice "${id}" appears more than once`, errors)
	const practiceIds = new Set(practices.map((p) => p.id))
	const importedKeys = parseList(raw.catalog.measureKeys, 'catalog.measureKeys', errors, (k, i) => {
		if (typeof k === 'string' && k !== '') return k as MeasureKey
		errors.push(`catalog.measureKeys item ${i + 1}: expected a key such as "sck/naga/repetitions", got ${show(k)}`)
		return undefined
	})
	const routines = parseList(raw.routines, 'routines', errors, (r, i) => parseRoutine(r, i, practiceIds, errors))
	uniqueIds(routines, (id) => `Routine "${id}" appears more than once`, errors)

	if (errors.length > 0) return fail(errors)

	// Current keys keep their positions. New keys follow in the imported Catalog's order.
	const measureKeys = [...current.catalog.measureKeys]
	const seen = new Set(measureKeys)
	for (const key of [...importedKeys, ...practices.flatMap(practiceMeasureKeys)]) {
		if (seen.has(key)) continue
		seen.add(key)
		measureKeys.push(key)
	}
	return { ok: true, config: { v: 1, catalog: { groups, practices, measureKeys }, routines } }
}

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const show = (x: unknown): string => (x === undefined ? 'nothing' : JSON.stringify(x))
const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const isPositiveInteger = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 1
const UNITS: readonly Unit[] = ['cycles', 'repetitions', 'times', 'minutes', 'seconds', 'postures']

/** Parses each item of a list, keeping the ones that parse. */
function parseList<T>(x: unknown, where: string, errors: string[], item: (x: unknown, i: number) => T | undefined): T[] {
	if (!Array.isArray(x)) {
		errors.push(`${where} must be a list, got ${show(x)}`)
		return []
	}
	const out: T[] = []
	x.forEach((value: unknown, i) => {
		const parsed = item(value, i)
		if (parsed !== undefined) out.push(parsed)
	})
	return out
}

function uniqueIds(items: readonly { readonly id: string }[], message: (id: string) => string, errors: string[]): void {
	const seen = new Set<string>()
	const reported = new Set<string>()
	for (const { id } of items) {
		if (seen.has(id) && !reported.has(id)) {
			errors.push(message(id))
			reported.add(id)
		}
		seen.add(id)
	}
}

/** `Practice "sck"` when the item has a usable id, else `Practice 3`. */
function itemLabel(kind: string, x: unknown, i: number): string {
	return isObj(x) && typeof x.id === 'string' && x.id !== '' ? `${kind} "${x.id}"` : `${kind} ${i + 1}`
}

/** Reads an object item's id and name. Ids may not contain `/`, which separates MeasureKey parts. */
function readIdAndName(o: Obj, where: string, errors: string[]): { id: string; name: string } | undefined {
	let ok = true
	if (typeof o.id !== 'string' || o.id === '' || o.id.includes('/')) {
		errors.push(`${where}: id must be a non-empty text without "/", got ${show(o.id)}`)
		ok = false
	}
	if (typeof o.name !== 'string' || o.name.trim() === '') {
		errors.push(`${where}: name must be a non-empty text, got ${show(o.name)}`)
		ok = false
	}
	return ok ? { id: o.id as string, name: o.name as string } : undefined
}

/** Returns `{ hidden: true }`, `{}`, or undefined after reporting a bad value. */
function readHidden(o: Obj, where: string, errors: string[]): { hidden?: true } | undefined {
	if (o.hidden === undefined || o.hidden === false) return {}
	if (o.hidden === true) return { hidden: true }
	errors.push(`${where}: hidden must be true or false, got ${show(o.hidden)}`)
	return undefined
}

function parseGroup(x: unknown, i: number, errors: string[]): GroupDef | undefined {
	const where = itemLabel('Group', x, i)
	if (!isObj(x)) return void errors.push(`${where}: expected an object, got ${show(x)}`)
	const idName = readIdAndName(x, where, errors)
	const hidden = readHidden(x, where, errors)
	if (!idName || !hidden) return undefined
	return { id: idName.id as GroupId, name: idName.name, ...hidden }
}

function parsePractice(x: unknown, i: number, groupIds: ReadonlySet<string>, errors: string[]): PracticeDef | undefined {
	const where = itemLabel('Practice', x, i)
	if (!isObj(x)) return void errors.push(`${where}: expected an object, got ${show(x)}`)
	const idName = readIdAndName(x, where, errors)
	const hidden = readHidden(x, where, errors)
	let groupOk = true
	if (typeof x.groupId !== 'string' || !groupIds.has(x.groupId)) {
		errors.push(`${where}: Group ${show(x.groupId)} is not in the Catalog`)
		groupOk = false
	}
	const measures = parseMeasures(x.measures, where, 'Practice', errors)
	const steps = parseList(x.steps, `${where} steps`, errors, (s, j) => parseStep(s, j, where, errors))
	uniqueIds(steps, (id) => `${where} Step "${id}" appears more than once`, errors)
	if (!idName || !hidden || !groupOk || !measures) return undefined
	return { id: idName.id as PracticeId, groupId: x.groupId as GroupId, name: idName.name, ...hidden, measures, steps }
}

function parseStep(x: unknown, i: number, practiceWhere: string, errors: string[]): StepDef | undefined {
	const where = `${practiceWhere} ${itemLabel('Step', x, i)}`
	if (!isObj(x)) return void errors.push(`${where}: expected an object, got ${show(x)}`)
	const idName = readIdAndName(x, where, errors)
	const hidden = readHidden(x, where, errors)
	let hintOk = true
	if (x.hint !== undefined && typeof x.hint !== 'string') {
		errors.push(`${where}: hint must be text, got ${show(x.hint)}`)
		hintOk = false
	}
	const measures = parseMeasures(x.measures, where, 'Step', errors)
	if (!idName || !hidden || !hintOk || !measures) return undefined
	return { id: idName.id as StepId, name: idName.name, ...(typeof x.hint === 'string' ? { hint: x.hint } : {}), ...hidden, measures }
}

/** Parses the measures of one Practice or Step. Names a measure in errors only when the owner has several. */
function parseMeasures(x: unknown, ownerWhere: string, ownerKind: 'Practice' | 'Step', errors: string[]): MeasureDef[] | undefined {
	if (!Array.isArray(x)) return void errors.push(`${ownerWhere}: measures must be a list, got ${show(x)}`)
	const before = errors.length
	const label = (m: unknown, i: number) => (x.length > 1 ? `${ownerWhere} ${itemLabel('measure', m, i)}` : ownerWhere)
	const measures = x.map((m: unknown, i) => parseMeasure(m, label(m, i), errors))
	const ok = measures.filter((m): m is MeasureDef => m !== undefined)
	uniqueIds(ok, (id) => `${ownerWhere}: measure id "${id}" appears more than once`, errors)
	const ids = new Set(ok.map((m) => m.id))
	ok.forEach((m, i) => {
		if (m.kind === 'count' && m.multiplies !== undefined && !ids.has(m.multiplies)) {
			errors.push(`${label(m, i)}: multiplies "${m.multiplies}", which is not a measure of the same ${ownerKind}`)
		}
	})
	return errors.length === before ? ok : undefined
}

function parseMeasure(x: unknown, where: string, errors: string[]): MeasureDef | undefined {
	if (!isObj(x)) return void errors.push(`${where}: measure must be an object, got ${show(x)}`)
	if (typeof x.id !== 'string' || x.id === '' || x.id.includes('/')) {
		return void errors.push(`${where}: measure id must be a non-empty text without "/", got ${show(x.id)}`)
	}
	const id = x.id as MeasureId
	if (x.kind === 'done') {
		if (x.default !== 0 && x.default !== 1) return void errors.push(`${where}: a done measure's default must be 0 or 1, got ${show(x.default)}`)
		return { kind: 'done', id, default: x.default }
	}
	if (x.kind !== 'count') return void errors.push(`${where}: kind must be "count" or "done", got ${show(x.kind)}`)
	const before = errors.length
	if (!UNITS.includes(x.unit as Unit)) errors.push(`${where}: unit must be one of ${UNITS.join(', ')}, got ${show(x.unit)}`)
	if (!isFiniteNumber(x.default)) errors.push(`${where}: a count measure needs a finite default, got ${show(x.default)}`)
	let allowed: number[] | undefined
	if (x.allowed !== undefined) {
		if (!Array.isArray(x.allowed) || x.allowed.length === 0 || !x.allowed.every(isFiniteNumber)) {
			errors.push(`${where}: allowed must be a non-empty list of numbers, got ${show(x.allowed)}`)
		} else {
			allowed = x.allowed
			if (isFiniteNumber(x.default) && !allowed.includes(x.default)) errors.push(`${where}: default ${x.default} is not one of ${allowed.join(', ')}`)
		}
	}
	if (x.multiplies !== undefined && typeof x.multiplies !== 'string') errors.push(`${where}: multiplies must name a measure id, got ${show(x.multiplies)}`)
	if (errors.length > before) return undefined
	return {
		kind: 'count',
		id,
		unit: x.unit as Unit,
		default: x.default as number,
		...(allowed ? { allowed } : {}),
		...(typeof x.multiplies === 'string' ? { multiplies: x.multiplies as MeasureId } : {}),
	}
}

const isLocalDate = (x: unknown): x is LocalDate => {
	if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
	const [y, m, d] = x.split('-').map(Number) as [number, number, number]
	const date = new Date(Date.UTC(y, m - 1, d))
	return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

function parseRoutine(x: unknown, i: number, practiceIds: ReadonlySet<string>, errors: string[]): Routine | undefined {
	const where = itemLabel('Routine', x, i)
	if (!isObj(x)) return void errors.push(`${where}: expected an object, got ${show(x)}`)
	const before = errors.length
	if (typeof x.id !== 'string' || x.id === '') errors.push(`${where}: id must be a non-empty text, got ${show(x.id)}`)
	if (typeof x.practiceId !== 'string' || !practiceIds.has(x.practiceId)) errors.push(`${where}: Practice ${show(x.practiceId)} is not in the Catalog`)
	if (!isPositiveInteger(x.timesPerDay)) errors.push(`${where}: timesPerDay must be a whole number of at least 1, got ${show(x.timesPerDay)}`)
	if (!isLocalDate(x.since)) errors.push(`${where}: since must be a date such as "2026-12-08", got ${show(x.since)}`)
	if (x.until !== undefined) {
		if (!isLocalDate(x.until)) errors.push(`${where}: until must be a date such as "2026-12-08", got ${show(x.until)}`)
		else if (isLocalDate(x.since) && x.until < x.since) errors.push(`${where}: until ${x.until} is before since ${x.since}`)
	}
	let mandala: Mandala | undefined
	if (x.mandala !== undefined) {
		if (!isObj(x.mandala)) errors.push(`${where}: mandala must be an object, got ${show(x.mandala)}`)
		else {
			const { startDate, days } = x.mandala
			if (!isLocalDate(startDate)) errors.push(`${where}: mandala startDate must be a date such as "2026-12-08", got ${show(startDate)}`)
			if (!isPositiveInteger(days)) errors.push(`${where}: mandala days must be a whole number of at least 1, got ${show(days)}`)
			if (isLocalDate(startDate) && isPositiveInteger(days)) mandala = { startDate, days }
		}
	}
	if (errors.length > before) return undefined
	return {
		id: x.id as string,
		practiceId: x.practiceId as PracticeId,
		timesPerDay: x.timesPerDay as number,
		since: x.since as LocalDate,
		...(x.until !== undefined ? { until: x.until as LocalDate } : {}),
		...(mandala ? { mandala } : {}),
	}
}

/** Human-readable lines for the import preview, such as "Rename Practice sck: X → Y". */
export function diffConfig(before: Config, after: Config, locale: Locale = 'en'): string[] {
	const d = getMessages(locale).configDiff
	const lines: string[] = []
	const byId = <T extends { readonly id: string }>(items: readonly T[]) => new Map(items.map((item) => [item.id, item]))
	const visibility = (kind: 'Group' | 'Practice' | 'Step', name: string, was?: boolean, now?: boolean) => {
		if (!was && now) lines.push(d.hide(kind, name))
		if (was && !now) lines.push(d.show(kind, name))
	}

	const oldGroups = byId(before.catalog.groups)
	for (const g of after.catalog.groups) {
		const old = oldGroups.get(g.id)
		const gName = displayGroupName(g, locale)
		if (!old) {
			lines.push(d.addGroup(gName))
			continue
		}
		const oldName = displayGroupName(old, locale)
		if (oldName !== gName) lines.push(d.renameGroup(g.id, oldName, gName))
		visibility('Group', gName, old.hidden, g.hidden)
	}
	const newGroups = byId(after.catalog.groups)
	for (const g of before.catalog.groups) if (!newGroups.has(g.id)) lines.push(d.removeGroup(displayGroupName(g, locale)))

	const oldPractices = byId(before.catalog.practices)
	for (const p of after.catalog.practices) {
		const old = oldPractices.get(p.id)
		const pName = displayPracticeName(p, locale)
		if (!old) {
			lines.push(d.addPractice(pName))
			continue
		}
		const oldName = displayPracticeName(old, locale)
		if (oldName !== pName) lines.push(d.renamePractice(p.id, oldName, pName))
		visibility('Practice', pName, old.hidden, p.hidden)
		diffMeasures(old.measures, p.measures, pName, lines, locale)
		const oldSteps = byId(old.steps)
		for (const s of p.steps) {
			const oldStep = oldSteps.get(s.id)
			const sName = displayStepName(p.id, s, locale)
			if (!oldStep) {
				lines.push(d.addStep(sName, pName))
				continue
			}
			const oldStepName = displayStepName(p.id, oldStep, locale)
			if (oldStepName !== sName) lines.push(d.renameStep(p.id, s.id, oldStepName, sName))
			visibility('Step', d.stepInPractice(sName, pName), oldStep.hidden, s.hidden)
			diffMeasures(oldStep.measures, s.measures, `${pName} ${sName}`, lines, locale)
		}
		const newSteps = byId(p.steps)
		for (const s of old.steps) if (!newSteps.has(s.id)) lines.push(d.removeStep(displayStepName(p.id, s, locale), pName))
	}
	const newPractices = byId(after.catalog.practices)
	for (const p of before.catalog.practices) if (!newPractices.has(p.id)) lines.push(d.removePractice(displayPracticeName(p, locale)))

	const practiceName = (id: string) => {
		const found = newPractices.get(id) ?? oldPractices.get(id)
		return found ? displayPracticeName(found, locale) : id
	}
	const oldRoutines = byId(before.routines)
	for (const r of after.routines) {
		const old = oldRoutines.get(r.id)
		if (!old) {
			lines.push(d.addRoutine(describeRoutine(r, practiceName(r.practiceId), locale)))
			continue
		}
		const changes = routineChanges(old, r, practiceName, locale)
		if (changes.length > 0) lines.push(d.changeRoutine(practiceName(r.practiceId), changes.join(', ')))
		if (r.until !== undefined && r.until !== old.until) lines.push(d.endedRoutine(practiceName(r.practiceId), r.until))
		if (r.until === undefined && old.until !== undefined) lines.push(d.turnedRoutineBackOn(practiceName(r.practiceId)))
	}
	const newRoutines = byId(after.routines)
	for (const r of before.routines) if (!newRoutines.has(r.id)) lines.push(d.removeRoutine(describeRoutine(r, practiceName(r.practiceId), locale)))
	return lines
}

/**
 * Each field of a measure that the preview compares, in the order it reports changes.
 * The preview compares the field's value and shows `absent` only in the message,
 * because `absent` may also be a valid value, such as a measure id "nothing".
 */
const MEASURE_FIELDS: readonly [name: string, value: (m: MeasureDef) => string | undefined, absent: string][] = [
	['kind', (m) => m.kind, ''],
	['unit', (m) => (m.kind === 'count' ? m.unit : undefined), 'none'],
	['default', (m) => String(m.default), ''],
	['allowed', (m) => (m.kind === 'count' ? m.allowed?.join(', ') : undefined), 'any'],
	['multiplies', (m) => (m.kind === 'count' && m.multiplies !== undefined ? `"${m.multiplies}"` : undefined), 'nothing'],
]

function diffMeasures(before: readonly MeasureDef[], after: readonly MeasureDef[], owner: string, lines: string[], locale: Locale): void {
	const d = getMessages(locale).configDiff
	const old = new Map(before.map((m) => [m.id, m]))
	for (const m of after) {
		const was = old.get(m.id)
		if (!was) {
			lines.push(d.addMeasure(m.id, owner))
			continue
		}
		for (const [name, value, absent] of MEASURE_FIELDS) {
			const from = value(was)
			const to = value(m)
			if (from !== to) lines.push(d.changeMeasureField(owner, m.id, name, from ?? absent, to ?? absent))
		}
	}
	const kept = new Set(after.map((m) => m.id))
	for (const m of before) if (!kept.has(m.id)) lines.push(d.removeMeasure(m.id, owner))
}

function mandalaDesc(m: Mandala | undefined, locale: Locale): string {
	const d = getMessages(locale).configDiff
	return m ? d.mandalaDesc(m.days, m.startDate) : d.noMandala
}

function describeRoutine(r: Routine, name: string, locale: Locale): string {
	const d = getMessages(locale).configDiff
	return d.describeRoutine(name, d.timesPerDay(r.timesPerDay), r.since, r.mandala ? d.mandalaDesc(r.mandala.days, r.mandala.startDate) : undefined, r.until)
}

function routineChanges(old: Routine, now: Routine, practiceName: (id: string) => string, locale: Locale): string[] {
	const d = getMessages(locale).configDiff
	const changes: string[] = []
	if (old.practiceId !== now.practiceId) changes.push(d.routinePracticeChange(practiceName(old.practiceId), practiceName(now.practiceId)))
	if (old.timesPerDay !== now.timesPerDay) changes.push(`${d.timesPerDay(old.timesPerDay)} → ${d.timesPerDay(now.timesPerDay)}`)
	if (old.since !== now.since) changes.push(d.routineSinceChange(old.since, now.since))
	if (mandalaDesc(old.mandala, locale) !== mandalaDesc(now.mandala, locale)) changes.push(`${mandalaDesc(old.mandala, locale)} → ${mandalaDesc(now.mandala, locale)}`)
	return changes
}
