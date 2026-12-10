import { describe, expect, it } from 'vitest'
import { catalogProblems, parseAllowed, updatePractice } from '../app/catalog-edit'
import { describeChange, exportStatus, formatDate, formatDay, formatLongDay, formatMinutes, formatPeriod, mandalaText, measureLabel, summarizeValues } from '../app/format'
import { describeHeatmapCell, measureTotalAmount, measureTotalName, stepBy } from '../app/ui-helpers'
import { findPractice, SEED_CATALOG, SEED_CONFIG } from '../domain/catalog'
import { warmupWarning } from '../domain/stats'
import type { EntryDraft, EntryId, LocalDate, LocalDateTime, MeasureKey, MeasureValues, PracticeDef, PracticeId, UtcDateTime } from '../domain/types'
import { encodeLogCsv, parseLogCsv } from '../log/csv'
import { planImport, type FieldChange } from '../log/merge'
import { createEntry } from '../log/revise'
import { diffConfig, parseConfigJson } from '../store/config-file'
import {
	displayGroupName,
	displayPracticeName,
	displayStepHint,
	displayStepName,
	getMessages,
	isCustomizedSeedGroup,
	isCustomizedSeedPractice,
	isCustomizedSeedStep,
	isLocale,
	localizeCatalog,
	matchSeedPracticeByName,
	seedGroupDefaultName,
	seedPracticeDefaultName,
	seedStepDefaultName,
} from './index'

const day = (s: string) => s as LocalDate
const key = (s: string) => s as MeasureKey
const practice = (id: string): PracticeDef => {
	const p = findPractice(SEED_CATALOG, id as PracticeId)!
	return p
}

describe('i18n messages and locale helpers', () => {
	it('validates supported locales', () => {
		expect(isLocale('en')).toBe(true)
		expect(isLocale('zh-CN')).toBe(true)
		expect(isLocale('fr')).toBe(false)
		expect(isLocale(null)).toBe(false)
	})

	it('provides English and Chinese bundles', () => {
		expect(getMessages('en').tabs.today).toBe('Today')
		expect(getMessages('zh-CN').tabs.today).toBe('今日')
		expect(getMessages('zh-CN').tabs.settings).toBe('设置')
		expect(getMessages('en').entryForm.batchSubmit(3)).toBe('Add 3 Entries')
		expect(getMessages('zh-CN').entryForm.batchSubmit(3)).toBe('补录 3 条记录')
		expect(getMessages('en').format.formatDurationShort(135)).toBe('2 h 15 min')
		expect(getMessages('zh-CN').format.formatDurationShort(135)).toBe('2 小时 15 分')
	})
})

describe('seed catalog localization', () => {
	it('translates every single seed group, practice, step, and hint bidirectionally between en and zh-CN', () => {
		const zhCatalog = localizeCatalog(SEED_CATALOG, 'zh-CN')
		const backToEn = localizeCatalog(zhCatalog, 'en')

		for (const g of SEED_CATALOG.groups) {
			const zh = displayGroupName(g, 'zh-CN')
			expect(zh).not.toBe(g.name)
			expect(displayGroupName({ id: g.id, name: zh }, 'en')).toBe(g.name)
			expect(isCustomizedSeedGroup(g)).toBe(false)
			expect(isCustomizedSeedGroup({ id: g.id, name: zh })).toBe(false)
		}

		for (const p of SEED_CATALOG.practices) {
			const zh = displayPracticeName(p, 'zh-CN')
			expect(zh).not.toBe(p.name)
			expect(displayPracticeName({ id: p.id, name: zh }, 'en')).toBe(p.name)
			expect(isCustomizedSeedPractice(p)).toBe(false)
			expect(isCustomizedSeedPractice({ id: p.id, name: zh })).toBe(false)
			for (const s of p.steps) {
				const zhStep = displayStepName(p.id, s, 'zh-CN')
				expect(zhStep).not.toBe(s.name)
				expect(displayStepName(p.id, { id: s.id, name: zhStep }, 'en')).toBe(s.name)
				expect(isCustomizedSeedStep(p.id, s)).toBe(false)
				if (s.hint !== undefined) {
					const zhHint = displayStepHint(p.id, s, 'zh-CN')
					expect(zhHint).toBeDefined()
					expect(zhHint).not.toBe(s.hint)
					expect(displayStepHint(p.id, { id: s.id, hint: zhHint }, 'en')).toBe(s.hint)
				}
			}
		}

		expect(backToEn).toEqual(SEED_CATALOG)
	})

	it('preserves custom Practitioner renames in both locales and supports resetting to default', () => {
		const renamed = updatePractice(SEED_CATALOG, 'shoonya' as PracticeId, { name: 'My Quiet Sit' })
		const shoonya = findPractice(renamed, 'shoonya' as PracticeId)!
		expect(isCustomizedSeedPractice(shoonya)).toBe(true)
		expect(displayPracticeName(shoonya, 'en')).toBe('My Quiet Sit')
		expect(displayPracticeName(shoonya, 'zh-CN')).toBe('My Quiet Sit')

		const resetName = seedPracticeDefaultName('shoonya' as PracticeId, 'en')!
		const restored = updatePractice(renamed, 'shoonya' as PracticeId, { name: resetName })
		const shoonyaRestored = findPractice(restored, 'shoonya' as PracticeId)!
		expect(isCustomizedSeedPractice(shoonyaRestored)).toBe(false)
		expect(displayPracticeName(shoonyaRestored, 'en')).toBe('Shoonya Meditation')
		expect(displayPracticeName(shoonyaRestored, 'zh-CN')).toBe('苏尼亚冥想')
		expect(seedGroupDefaultName('hatha-yoga' as never, 'zh-CN')).toBe('哈他瑜伽')
		expect(seedStepDefaultName('sck' as PracticeId, 'naga' as never, 'zh-CN')).toBe('纳加克里亚')
	})

	it('resolves both English and Chinese seed names during CSV new-row import', async () => {
		expect(matchSeedPracticeByName('苏尼亚冥想', SEED_CATALOG)).toBe('shoonya')
		expect(matchSeedPracticeByName('Shoonya Meditation', SEED_CATALOG)).toBe('shoonya')

		const csv = 'practice,performedAt,m:shoonya/minutes\r\n苏尼亚冥想,2026-12-08T06:15:00+08:00,15\r\n'
		const parsed = await parseLogCsv(csv, SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(1)
		expect(parsed.rows[0]?.kind === 'new' && parsed.rows[0].draft.practiceId).toBe('shoonya')
	})

	it('writes localized practice reading column on CSV export when zh-CN is passed', async () => {
		const rev = createEntry(
			{ practiceId: 'shoonya' as PracticeId, performedAt: '2026-12-08T06:15:00+08:00' as LocalDateTime, values: { ['shoonya/minutes' as MeasureKey]: 15 }, note: '' },
			{ now: new Date('2026-12-08T06:15:00Z'), device: '微信', deviceId: 'd0000000001' as never },
		)
		const csv = await encodeLogCsv([rev], SEED_CATALOG, 'zh-CN')
		expect(csv).toContain('苏尼亚冥想')
	})
})

describe('zh-CN formatting and validation', () => {
	it('formats dates, periods, minutes, and export status in Chinese', () => {
		expect(formatDay(day('2026-12-08'), 'zh-CN')).toBe('12月8日 周二')
		expect(formatLongDay(day('2026-12-08'), 'zh-CN')).toEqual({ weekday: '星期二', date: '12月8日' })
		expect(formatDate(day('2026-12-08'), 'zh-CN')).toBe('2026年12月8日')
		expect(formatPeriod('2026-W50', 'zh-CN')).toBe('2026年 第 50 周')
		expect(formatPeriod('2026-12', 'zh-CN')).toBe('2026年12月')
		expect(formatMinutes(16.25, 'zh-CN')).toBe('16 分 15 秒')
		expect(formatMinutes(15, 'zh-CN')).toBe('15 分钟')

		const now = new Date(2026, 11, 8, 7, 0)
		const daysAgo = (n: number) => new Date(2026, 11, 8 - n, 7, 0).toISOString() as UtcDateTime
		expect(exportStatus(null, 1, now, 'zh-CN')).toEqual({ text: '尚未导出', due: true })
		expect(exportStatus(daysAgo(0), 1, now, 'zh-CN')).toEqual({ text: '上次导出：今天', due: false })
		expect(exportStatus(daysAgo(7), 1, now, 'zh-CN')).toEqual({ text: '上次导出：7 天前', due: true })
	})

	it('formats values, labels, changes, mandalas, heatmaps, and warmup warnings in Chinese', () => {
		expect(measureLabel(SEED_CATALOG, key('sck/naga/repetitions'), 'zh-CN')).toBe('纳加克里亚')
		expect(summarizeValues(practice('surya-shakti'), { 'surya-shakti/slow/cycles': 3, 'surya-shakti/fast/cycles': 6 } as MeasureValues, 'zh-CN')).toBe('慢速 3 · 快速 6')
		expect(summarizeValues(practice('yogasanas'), { 'yogasanas/postures': 65, 'yogasanas/seconds': 15 } as MeasureValues, 'zh-CN')).toBe('65 个体式 · 每个 15 秒')

		const change: FieldChange = {
			entryId: 'e000000000001' as EntryId,
			practiceId: 'sck' as PracticeId,
			field: key('sck/naga/repetitions'),
			before: 8,
			after: 6,
		}
		expect(describeChange(change, SEED_CATALOG, 'zh-CN')).toBe('纳加克里亚 8 → 6')
		expect(mandalaText({ day: 12, days: 40, met: 11, attemptStart: day('2026-11-01'), restarts: 0, complete: false }, 'zh-CN')).toBe('第 12 / 40 天')
		expect(describeHeatmapCell({ day: day('2026-12-08'), routineShare: 1, entryCount: 2 }, 'zh-CN')).toContain('全部每日计划达标')
		expect(measureTotalName(SEED_CATALOG, key('sck/naga/repetitions'), 'zh-CN')).toBe('纳加克里亚')
		expect(measureTotalAmount(SEED_CATALOG, key('sck/nadha/done'), 3, 'zh-CN')).toBe('完成 3 次')

		const draft: EntryDraft = {
			practiceId: 'surya-shakti' as PracticeId,
			performedAt: '2026-12-08T06:10:00+08:00' as LocalDateTime,
			values: { 'surya-shakti/slow/cycles': 0, 'surya-shakti/fast/cycles': 6 } as MeasureValues,
			note: '',
		}
		expect(warmupWarning(draft, [], 'zh-CN')).toContain('3 轮慢速')
	})

	it('accepts Chinese commas in parseAllowed and localizes validation and config diff', () => {
		expect(parseAllowed('4，6，8', 'zh-CN')).toEqual({ ok: true, allowed: [4, 6, 8] })
		expect(parseAllowed('abc', 'zh-CN')).toEqual({ ok: false, message: '允许的值必须是用逗号分隔的非负整数，例如 4, 6, 8。' })
		const bad = updatePractice(SEED_CATALOG, 'sck' as PracticeId, { name: '' })
		expect(catalogProblems(bad, 'zh-CN')).toEqual(['练习 sck 需要填写名称。'])

		const renamed = { ...SEED_CONFIG, catalog: updatePractice(SEED_CATALOG, 'shoonya' as PracticeId, { name: '苏尼亚' }) }
		expect(diffConfig(SEED_CONFIG, renamed, 'zh-CN')).toEqual(['重命名练习 shoonya：苏尼亚冥想 → 苏尼亚'])
		const withRoutine = {
			...SEED_CONFIG,
			routines: [{ id: 'r1', practiceId: 'shambhavi' as PracticeId, timesPerDay: 2, since: day('2026-12-08') }],
		}
		expect(diffConfig(SEED_CONFIG, withRoutine, 'zh-CN')).toEqual(['新增每日计划 香巴维大手印 自 2026-12-08 起 每日 2 次'])
	})

	it('localizes CSV validation errors and import warnings in zh-CN', async () => {
		const missingHeader = await parseLogCsv('practice,note\r\n苏尼亚冥想,hi\r\n', SEED_CATALOG, 'zh-CN')
		expect(missingHeader.errors).toEqual([{ line: 1, message: '表头缺少 performedAt 列。' }])

		const badRows = await parseLogCsv(
			'practice,performedAt,m:shoonya/minutes,deleted\r\n苏尼亚冥想,not-a-date,15,0\r\n苏尼亚冥想,2026-12-08T06:15:00+08:00,abc,0\r\n未知练习,2026-12-08T06:15:00+08:00,15,0\r\n',
			SEED_CATALOG,
			'zh-CN',
		)
		expect(badRows.errors.map((e) => e.message)).toEqual([
			'performedAt “not-a-date” 不是有效的时间格式（例如 2026-12-08T06:10:00+08:00）。',
			'm:shoonya/minutes 的值 “abc” 不是有效数字。',
			'练习目录中不存在练习 “未知练习”。',
		])

		const deletedNew = await parseLogCsv('practice,performedAt,deleted\r\n苏尼亚冥想,2026-12-08T06:15:00+08:00,1\r\n', SEED_CATALOG, 'zh-CN')
		const plan = planImport([], deletedNew, SEED_CATALOG, { now: new Date('2026-12-08T06:15:00Z'), device: '微信', deviceId: 'd0000000001' as never }, 'zh-CN')
		expect(plan.warnings).toEqual([{ line: 2, message: '新增行被标记为已删除，没有可删除的记录，已跳过。' }])
	})

	it('localizes Config JSON validation errors in zh-CN', () => {
		const badJson = parseConfigJson('{not json', SEED_CONFIG, 'zh-CN')
		expect(badJson.ok).toBe(false)
		if (!badJson.ok) expect(badJson.errors[0]).toContain('文件不是有效的 JSON')

		const badVersion = parseConfigJson(JSON.stringify({ v: 2, catalog: SEED_CATALOG, routines: [] }), SEED_CONFIG, 'zh-CN')
		expect(badVersion).toEqual({ ok: false, errors: ['不支持配置版本 2：本应用仅支持版本 1'] })

		const badRoutine = parseConfigJson(
			JSON.stringify({
				v: 1,
				catalog: SEED_CATALOG,
				routines: [{ id: 'r1', practiceId: 'shambhavi', timesPerDay: 1, since: '2026-12-10', until: '2026-12-08' }],
			}),
			SEED_CONFIG,
			'zh-CN',
		)
		expect(badRoutine).toEqual({ ok: false, errors: ['每日计划 "r1"：结束日期 2026-12-08 早于开始日期 2026-12-10'] })
	})

	it('steps decimal values cleanly', () => {
		expect(stepBy(2.3, -1)).toBe(1.3)
		expect(stepBy(0.7, 1)).toBe(1.7)
	})
})
