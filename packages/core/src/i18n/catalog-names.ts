// Localized names and hints for the built-in seed Catalog.
// Every unmodified seed Group, Practice, Step, and hint translates live between English and Chinese.
// A Practitioner's custom rename always takes precedence over the seed translation until reset.
import { findPractice, SEED_CATALOG } from '../domain/catalog'
import type { Catalog, GroupDef, GroupId, PracticeDef, PracticeId, StepDef, StepId } from '../domain/types'
import type { Locale } from './types'

const ZH_GROUPS: Readonly<Record<string, string>> = {
	'hatha-yoga': '哈他瑜伽',
	'kriyas-and-meditations': '克里亚与冥想',
}

const ZH_PRACTICES: Readonly<Record<string, string>> = {
	'upa-yoga': '乌帕瑜伽',
	'yoga-namaskar': '瑜伽合十礼',
	'surya-kriya': '苏利亚克里亚',
	'surya-shakti': '苏利亚夏克提',
	angamardana: '安伽玛达那',
	yogasanas: '瑜伽体式',
	'bhuta-shuddhi': '五大元素净化',
	shambhavi: '香巴维大手印',
	sck: '夏克提查拉纳克里亚',
	shoonya: '苏尼亚冥想',
	'isha-kriya': 'Isha 克里亚',
}

const ZH_STEPS: Readonly<Record<string, { readonly name: string; readonly hint?: string }>> = {
	'surya-shakti/slow': { name: '慢速', hint: '热身：先做 3 轮慢速，或先做 1 轮苏利亚克里亚' },
	'surya-shakti/fast': { name: '快速' },
	'sck/nadha': { name: '纳达克里亚' },
	'sck/mudra': { name: '手印克里亚' },
	'sck/sukha-pranayama': { name: '苏卡调息' },
	'sck/mahath-prana': { name: '马哈特生命能量克里亚', hint: '固定 3 轮' },
	'sck/swana': { name: '斯瓦纳克里亚' },
	'sck/kaka': { name: '卡卡克里亚' },
	'sck/naga': { name: '纳加克里亚', hint: '1 轮' },
	'sck/pancha-sahitha': { name: '五合一克里亚' },
}

const SEED_GROUPS = new Map<GroupId, string>(SEED_CATALOG.groups.map((g) => [g.id, g.name]))
const SEED_PRACTICES = new Map<PracticeId, string>(SEED_CATALOG.practices.map((p) => [p.id, p.name]))
const SEED_STEPS = new Map<string, { readonly name: string; readonly hint?: string }>()
for (const p of SEED_CATALOG.practices) {
	for (const s of p.steps) {
		SEED_STEPS.set(`${p.id}/${s.id}`, { name: s.name, ...(s.hint !== undefined ? { hint: s.hint } : {}) })
	}
}

function isUnmodifiedSeedText(stored: string, seedEn: string | undefined, seedZh: string | undefined): boolean {
	const trimmed = stored.trim()
	if (trimmed === '') return false
	if (seedEn !== undefined && trimmed === seedEn) return true
	if (seedZh !== undefined && trimmed === seedZh) return true
	return false
}

/** Display name of a Group: uses the seed translation when not renamed by the Practitioner. */
export function displayGroupName(group: Pick<GroupDef, 'id' | 'name'>, locale: Locale = 'en'): string {
	const seedEn = SEED_GROUPS.get(group.id)
	const seedZh = ZH_GROUPS[group.id]
	if (isUnmodifiedSeedText(group.name, seedEn, seedZh)) {
		return locale === 'zh-CN' ? (seedZh ?? group.name) : (seedEn ?? group.name)
	}
	return group.name
}

/** Display name of a Practice: uses the seed translation when not renamed by the Practitioner. */
export function displayPracticeName(practice: Pick<PracticeDef, 'id' | 'name'>, locale: Locale = 'en'): string {
	const seedEn = SEED_PRACTICES.get(practice.id)
	const seedZh = ZH_PRACTICES[practice.id]
	if (isUnmodifiedSeedText(practice.name, seedEn, seedZh)) {
		return locale === 'zh-CN' ? (seedZh ?? practice.name) : (seedEn ?? practice.name)
	}
	return practice.name
}

/** Display name of a Practice looked up by id in `catalog`, falling back to the raw id. */
export function displayPracticeNameById(catalog: Catalog, practiceId: PracticeId, locale: Locale = 'en'): string {
	const p = findPractice(catalog, practiceId)
	return p ? displayPracticeName(p, locale) : practiceId
}

/** Display name of a Step: uses the seed translation when not renamed by the Practitioner. */
export function displayStepName(practiceId: PracticeId, step: Pick<StepDef, 'id' | 'name'>, locale: Locale = 'en'): string {
	const key = `${practiceId}/${step.id}`
	const seedEn = SEED_STEPS.get(key)?.name
	const seedZh = ZH_STEPS[key]?.name
	if (isUnmodifiedSeedText(step.name, seedEn, seedZh)) {
		return locale === 'zh-CN' ? (seedZh ?? step.name) : (seedEn ?? step.name)
	}
	return step.name
}

/** Display hint of a Step: uses the seed translation when not customized. */
export function displayStepHint(practiceId: PracticeId, step: Pick<StepDef, 'id' | 'hint'>, locale: Locale = 'en'): string | undefined {
	if (step.hint === undefined) return undefined
	const key = `${practiceId}/${step.id}`
	const seedEn = SEED_STEPS.get(key)?.hint
	const seedZh = ZH_STEPS[key]?.hint
	if (isUnmodifiedSeedText(step.hint, seedEn, seedZh)) {
		return locale === 'zh-CN' ? (seedZh ?? step.hint) : (seedEn ?? step.hint)
	}
	return step.hint
}

/** True when a built-in seed Group has been given a custom name that overrides automatic translation. */
export function isCustomizedSeedGroup(group: Pick<GroupDef, 'id' | 'name'>): boolean {
	const seedEn = SEED_GROUPS.get(group.id)
	return seedEn !== undefined && !isUnmodifiedSeedText(group.name, seedEn, ZH_GROUPS[group.id])
}

/** True when a built-in seed Practice has been given a custom name that overrides automatic translation. */
export function isCustomizedSeedPractice(practice: Pick<PracticeDef, 'id' | 'name'>): boolean {
	const seedEn = SEED_PRACTICES.get(practice.id)
	return seedEn !== undefined && !isUnmodifiedSeedText(practice.name, seedEn, ZH_PRACTICES[practice.id])
}

/** True when a built-in seed Step has been given a custom name that overrides automatic translation. */
export function isCustomizedSeedStep(practiceId: PracticeId, step: Pick<StepDef, 'id' | 'name'>): boolean {
	const key = `${practiceId}/${step.id}`
	const seedEn = SEED_STEPS.get(key)?.name
	return seedEn !== undefined && !isUnmodifiedSeedText(step.name, seedEn, ZH_STEPS[key]?.name)
}

/** Canonical seed name for a Group, Practice, or Step (used to reset a custom rename back to bilingual default). */
export function seedGroupDefaultName(id: GroupId, locale: Locale = 'en'): string | undefined {
	const seedEn = SEED_GROUPS.get(id)
	if (seedEn === undefined) return undefined
	return locale === 'zh-CN' ? (ZH_GROUPS[id] ?? seedEn) : seedEn
}

export function seedPracticeDefaultName(id: PracticeId, locale: Locale = 'en'): string | undefined {
	const seedEn = SEED_PRACTICES.get(id)
	if (seedEn === undefined) return undefined
	return locale === 'zh-CN' ? (ZH_PRACTICES[id] ?? seedEn) : seedEn
}

export function seedStepDefaultName(practiceId: PracticeId, stepId: StepId, locale: Locale = 'en'): string | undefined {
	const key = `${practiceId}/${stepId}`
	const seedEn = SEED_STEPS.get(key)?.name
	if (seedEn === undefined) return undefined
	return locale === 'zh-CN' ? (ZH_STEPS[key]?.name ?? seedEn) : seedEn
}

/** Returns a view of `catalog` with every unmodified seed Group, Practice, Step, and hint localized to `locale`. */
export function localizeCatalog(catalog: Catalog, locale: Locale = 'en'): Catalog {
	return {
		...catalog,
		groups: catalog.groups.map((g) => ({ ...g, name: displayGroupName(g, locale) })),
		practices: catalog.practices.map((p) => ({
			...p,
			name: displayPracticeName(p, locale),
			steps: p.steps.map((s) => {
				const hint = displayStepHint(p.id, s, locale)
				return { ...s, name: displayStepName(p.id, s, locale), ...(hint !== undefined ? { hint } : {}) }
			}),
		})),
	}
}

/** Returns every PracticeId in `catalog` whose stored, English, or Chinese display name matches `nameText`. */
export function matchPracticesByName(nameText: string, catalog: Catalog): PracticeId[] {
	const target = nameText.trim().toLowerCase()
	if (!target) return []
	const out: PracticeId[] = []
	for (const p of catalog.practices) {
		const enName = displayPracticeName(p, 'en').toLowerCase()
		const zhName = displayPracticeName(p, 'zh-CN').toLowerCase()
		if (p.name.toLowerCase() === target || enName === target || zhName === target) out.push(p.id)
	}
	return out
}

/** Resolves a Practice name in either English or Chinese to its PracticeId, when it exists in `catalog`. */
export function matchSeedPracticeByName(nameText: string, catalog: Catalog): PracticeId | undefined {
	return matchPracticesByName(nameText, catalog)[0]
}

export function stepSeedKey(practiceId: PracticeId, stepId: StepId): string {
	return `${practiceId}/${stepId}`
}
