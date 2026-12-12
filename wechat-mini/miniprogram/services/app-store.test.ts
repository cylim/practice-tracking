import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { encodeUtf8, type Entry, type ExportFilePayload, type LocalDateTime, type MeasureKey, type PracticeId } from '../core/index'
import { MINI_DEFAULT_LOCALE, MiniAppStore } from './app-store'
import { createWxStore, LEGACY_REVISIONS_FILENAME, REVISIONS_FILENAME, type WxStorageAdapter } from './wx-store'

function memoryAdapter(): WxStorageAdapter & { files: Map<string, string>; appendCalls: number } {
	const kv = new Map<string, unknown>()
	const files = new Map<string, string>()
	const adapter = {
		files,
		appendCalls: 0,
		getStorageSync: (key: string) => kv.get(key),
		setStorageSync: (key: string, val: unknown) => void kv.set(key, val),
		readFileText: (name: string) => files.get(name) ?? null,
		writeFileText: (name: string, content: string) => void files.set(name, content),
		appendFileText: (name: string, chunk: string) => {
			adapter.appendCalls++
			files.set(name, (files.get(name) ?? '') + chunk)
		},
	}
	return adapter
}

describe('MiniAppStore', () => {
	it('defaults to Simplified Chinese (zh-CN) and switches to English cleanly', async () => {
		const adapter = memoryAdapter()
		const store = new MiniAppStore({
			storeFactory: () => createWxStore(adapter),
			io: { saveFile: () => {} },
			syncChrome: false,
		})
		await store.init()

		expect(MINI_DEFAULT_LOCALE).toBe('zh-CN')
		expect(store.getState().locale).toBe('zh-CN')
		expect(store.getState().messages.tabs.today).toBe('今日')

		await store.getState().controller!.setLocale('en')
		expect(store.getState().locale).toBe('en')
		expect(store.getState().messages.tabs.today).toBe('Today')

		// Persisted across restart.
		const restarted = new MiniAppStore({
			storeFactory: () => createWxStore(adapter),
			io: { saveFile: () => {} },
			syncChrome: false,
		})
		await restarted.init()
		expect(restarted.getState().locale).toBe('en')
	})

	it('logs entries via append-only JSONL, exports Sync (.jsonl) and CSV, and imports cleanly into another Mini Program device', async () => {
		const exported: ExportFilePayload[] = []
		const phoneAdapter = memoryAdapter()
		const phone = new MiniAppStore({
			storeFactory: () => createWxStore(phoneAdapter),
			io: { saveFile: (f) => void exported.push(f) },
			syncChrome: false,
		})
		await phone.init()
		await phone.getState().controller!.setDeviceName('微信手机')
		await phone.getState().controller!.logEntry({
			practiceId: 'shambhavi' as PracticeId,
			performedAt: '2026-12-08T06:00:00+08:00' as LocalDateTime,
			values: { ['shambhavi/times' as MeasureKey]: 1 },
			note: '清晨练习',
		})
		expect(phoneAdapter.appendCalls).toBe(1)
		expect(phoneAdapter.files.has(REVISIONS_FILENAME)).toBe(true)

		// Spreadsheet CSV export contains localized Practice name and note.
		const csvPayload = await phone.getState().controller!.exportLog()
		expect(csvPayload.content).toContain('香巴维大手印')
		expect(csvPayload.content).toContain('清晨练习')

		// One-file Sync (.jsonl) export transfers cleanly to another device.
		const syncPayload = await phone.getState().controller!.exportSync({ mode: 'full' })
		expect(exported).toHaveLength(2)
		expect(syncPayload.fileName.endsWith('.jsonl')).toBe(true)

		const tablet = new MiniAppStore({
			storeFactory: () => createWxStore(memoryAdapter()),
			io: { saveFile: () => {} },
			syncChrome: false,
		})
		await tablet.init()
		await tablet.getState().controller!.setDeviceName('平板')
		const preview = await tablet.getState().controller!.planImportBytes(syncPayload.fileName, encodeUtf8(syncPayload.content))
		expect(preview.kind).toBe('sync')
		if (preview.kind !== 'sync') throw new Error('expected sync preview')
		expect(preview.errors).toEqual([])
		expect(preview.plan.incoming).toHaveLength(1)
		const result = await tablet.getState().controller!.applyLogImport(preview, { applyConfig: true })
		expect('saved' in result && result.saved).toBe(1)
		expect(tablet.getState().controller!.currentEntries).toHaveLength(1)
		expect(tablet.getState().controller!.currentEntries[0]?.note).toBe('清晨练习')
	})

	it('migrates legacy practice-revisions.json transparently to practice-revisions.jsonl on load', async () => {
		const adapter = memoryAdapter()
		const legacyRev = {
			v: 1,
			revisionId: 'r0000000000000001',
			entryId: 'e000000000001',
			parentRevisionId: null,
			recordedAt: '2026-12-08T00:00:00.000Z',
			device: '微信手机',
			deviceId: 'd0000000001',
			deleted: false,
			practiceId: 'shoonya',
			performedAt: '2026-12-08T08:00:00+08:00',
			values: { 'shoonya/minutes': 15 },
			note: '旧版迁移',
			pairedWith: null,
		}
		adapter.files.set(LEGACY_REVISIONS_FILENAME, JSON.stringify([legacyRev]))
		const store = new MiniAppStore({
			storeFactory: () => createWxStore(adapter),
			io: { saveFile: () => {} },
			syncChrome: false,
		})
		await store.init()
		expect(store.getState().controller!.currentEntries).toHaveLength(1)
		expect(store.getState().controller!.currentEntries[0]?.note).toBe('旧版迁移')
		expect(adapter.files.has(REVISIONS_FILENAME)).toBe(true)
	})

	it('awaits async config export delivery and localizes malformed CSV errors in zh-CN', async () => {
		const failingStore = new MiniAppStore({
			storeFactory: () => createWxStore(memoryAdapter()),
			io: { saveFile: () => Promise.reject(new Error('shareFileMessage:fail cancel')) },
			syncChrome: false,
		})
		await failingStore.init()
		await failingStore.getState().controller!.setDeviceName('微信手机')

		await expect(failingStore.getState().controller!.exportConfig()).rejects.toThrow('shareFileMessage:fail cancel')

		const preview = await failingStore.getState().controller!.planImportBytes('bad.csv', encodeUtf8('date,time,practice\r\nbad-date,06:15,苏尼亚冥想\r\n'))
		expect(preview.kind).toBe('csv')
		if (preview.kind !== 'csv') throw new Error('expected csv preview')
		expect(preview.errors).toEqual([{ line: 2, message: 'date “bad-date” 不是有效的日期格式（例如 2026-12-08）。' }])

		const badConfig = failingStore.getState().controller!.planConfigImportText('bad.json', JSON.stringify({ v: 99 }))
		expect(badConfig).toEqual({ ok: false, fileName: 'bad.json', errors: ['不支持配置版本 99：本应用仅支持版本 1'] })
	})

	it('built CommonJS core bundle runs in a bare JS sandbox without DOM, WebCrypto, TextEncoder, or TextDecoder', async () => {
		const bundlePath = resolve(dirname(fileURLToPath(import.meta.url)), '../core/index.js')
		const code = readFileSync(bundlePath, 'utf8')
		const mod = { exports: {} as Record<string, unknown> }
		// Deliberately omit window, document, crypto, TextEncoder, TextDecoder, and fetch.
		const sandbox = {
			module: mod,
			exports: mod.exports,
			console,
			Date,
			Math,
			JSON,
			Number,
			String,
			Boolean,
			Array,
			Object,
			Map,
			Set,
			RegExp,
			Error,
			TypeError,
			Promise,
			Uint8Array,
			Uint32Array,
			DataView,
			Symbol,
			Infinity,
			NaN,
		}
		vm.runInNewContext(code, sandbox)
		const bundle = mod.exports as unknown as typeof import('../core/index')

		expect(bundle.getMessages('zh-CN').appName).toBe('练习记录')
		expect(bundle.getMessages('en').appName).toBe('Practice tracking')
		const rev = bundle.createEntry(
			{
				practiceId: 'surya-shakti' as PracticeId,
				performedAt: '2026-12-08T06:30:00+08:00' as LocalDateTime,
				values: { ['surya-shakti/slow/cycles' as MeasureKey]: 3, ['surya-shakti/fast/cycles' as MeasureKey]: 6 },
				note: '测试 · நல்லது',
			},
			{ now: new Date('2026-12-08T06:30:00Z'), device: '微信', deviceId: bundle.newDeviceId() },
		)
		const csv = bundle.encodeLogCsv([rev as Entry], bundle.SEED_CATALOG, 'zh-CN')
		const bytes = bundle.encodeUtf8(csv)
		const decoded = bundle.decodeFileBytes(bytes)
		expect(decoded.encoding).toBe('utf-8')
		const parsed = bundle.parseLogCsv(decoded.text, bundle.SEED_CATALOG)
		expect(parsed.errors).toEqual([])
		expect(parsed.rows).toHaveLength(1)
		expect(parsed.rows[0]?.kind).toBe('csv-entry')

		const syncText = bundle.encodeSyncJsonl([rev], bundle.SEED_CONFIG)
		const parsedSync = bundle.parseSyncJsonl(syncText, bundle.SEED_CONFIG)
		expect(parsedSync.errors).toEqual([])
		expect(parsedSync.rows).toHaveLength(1)
		expect(parsedSync.rows[0]?.kind).toBe('intact')

		const days = bundle.daysInRange('2026-12-01' as never, '2026-12-03' as never)
		expect(days).toHaveLength(3)
		expect(bundle.isValidLocalDate('2026-12-01')).toBe(true)
	})

	it('logs and undoes a batch of backfilled Entries cleanly', async () => {
		const store = new MiniAppStore({
			storeFactory: () => createWxStore(memoryAdapter()),
			io: { saveFile: () => {} },
			syncChrome: false,
		})
		await store.init()
		const ctrl = store.getState().controller!
		await ctrl.setDeviceName('微信手机')
		const drafts = bundleOrDrafts()
		const revs = await store.getState().controller!.logEntries(drafts)
		expect(revs).toHaveLength(2)
		expect(store.getState().controller!.currentEntries).toHaveLength(2)
		await store.getState().controller!.deleteEntries(revs.map((r) => r.entryId))
		expect(store.getState().controller!.currentEntries).toHaveLength(0)

		function bundleOrDrafts() {
			return [
				{
					practiceId: 'shambhavi' as PracticeId,
					performedAt: '2026-12-01T06:30:00+08:00' as LocalDateTime,
					values: { ['shambhavi/times' as MeasureKey]: 1 },
					note: '',
				},
				{
					practiceId: 'shambhavi' as PracticeId,
					performedAt: '2026-12-02T06:30:00+08:00' as LocalDateTime,
					values: { ['shambhavi/times' as MeasureKey]: 1 },
					note: '',
				},
			]
		}
	})

	it('allows retrying init after a transient load failure', async () => {
		let attempts = 0
		const store = new MiniAppStore({
			storeFactory: () => {
				attempts++
				if (attempts === 1) throw new Error('temporary storage error')
				return createWxStore(memoryAdapter())
			},
			io: { saveFile: () => {} },
			syncChrome: false,
		})
		await store.init()
		expect(store.getState().ready).toBe(false)
		expect(store.getState().error).toBe('temporary storage error')

		await store.init()
		expect(store.getState().ready).toBe(true)
		expect(store.getState().error).toBeNull()
	})
})
