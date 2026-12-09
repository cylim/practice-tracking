import { describe, expect, it } from 'vitest'
import { base32, entryIdFromText } from '../domain/ids'
import { randomBytes, sha256 } from './crypto'
import { decodeUtf8Fatal, decodeWindows1252, encodeUtf8 } from './encoding'

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

describe('sha256', () => {
	it('matches official NIST FIPS 180-4 test vectors', () => {
		expect(hex(sha256(encodeUtf8('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
		expect(hex(sha256(encodeUtf8('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
		expect(hex(sha256(encodeUtf8('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
			'248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
		)
	})

	it('matches Web Crypto SHA-256 across boundary lengths and Unicode', async () => {
		const g = globalThis as unknown as {
			crypto: { subtle: { digest: (algo: string, data: Uint8Array) => Promise<ArrayBuffer> } }
			TextEncoder: new () => { encode: (s: string) => Uint8Array }
		}
		const te = new g.TextEncoder()
		const samples = [
			'',
			'a'.repeat(55),
			'a'.repeat(56),
			'a'.repeat(63),
			'a'.repeat(64),
			'a'.repeat(128),
			'香巴维大手印 · Shambhavi · நல்லது · 🪔',
		]
		for (const sample of samples) {
			const expected = new Uint8Array(await g.crypto.subtle.digest('SHA-256', te.encode(sample)))
			expect(hex(sha256(encodeUtf8(sample)))).toBe(hex(expected))
		}
	})
})

describe('encodeUtf8, decodeUtf8Fatal, decodeWindows1252', () => {
	it('matches native TextEncoder and TextDecoder for UTF-8 including CJK, Tamil, and emoji', () => {
		const g = globalThis as unknown as {
			TextEncoder: new () => { encode: (s: string) => Uint8Array }
			TextDecoder: new (enc: string, opts?: { fatal?: boolean; ignoreBOM?: boolean }) => { decode: (b: Uint8Array) => string }
		}
		const te = new g.TextEncoder()
		const td = new g.TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
		const samples = ['', 'hello', 'café', '苏利亚克里亚 3 轮', 'நல்லது', '🪔🧘‍♂️', '\ufeffBOM kept', '\ud800lone\udfff']
		for (const s of samples) {
			const encoded = encodeUtf8(s)
			expect([...encoded]).toEqual([...te.encode(s)])
			expect(decodeUtf8Fatal(encoded)).toBe(td.decode(encoded))
		}
	})

	it('rejects invalid UTF-8 sequences like TextDecoder fatal mode', () => {
		const invalid = [
			new Uint8Array([0x80]),
			new Uint8Array([0xc0, 0xaf]), // overlong
			new Uint8Array([0xe0, 0x80, 0xaf]), // overlong
			new Uint8Array([0xed, 0xa0, 0x80]), // surrogate
			new Uint8Array([0xf4, 0x90, 0x80, 0x80]), // > U+10FFFF
			new Uint8Array([0xe2, 0x82]), // truncated
		]
		for (const bytes of invalid) {
			expect(() => decodeUtf8Fatal(bytes)).toThrow()
		}
	})

	it('matches native Windows-1252 decoder for every single byte 0x00..0xFF', () => {
		const g = globalThis as unknown as {
			TextDecoder: new (enc: string) => { decode: (b: Uint8Array) => string }
		}
		const cp1252 = new g.TextDecoder('windows-1252')
		const all = new Uint8Array(256)
		for (let i = 0; i < 256; i++) all[i] = i
		expect(decodeWindows1252(all)).toBe(cp1252.decode(all))
	})
})

describe('entryIdFromText 32-bit FNV-1a parity with BigInt reference', () => {
	function reference(text: string): string {
		let hash = 0xcbf29ce484222325n
		for (const byte of encodeUtf8(text)) hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn
		const bytes = new Uint8Array(8)
		for (let i = 7; i >= 0; i--) {
			bytes[i] = Number(hash & 0xffn)
			hash >>= 8n
		}
		return `e${base32(bytes).slice(0, 12)}`
	}

	it('produces identical EntryIds to the 64-bit BigInt reference', () => {
		for (const sample of ['', 'shoonya\u001f2026-12-08T06:15:00\u001f\u001fshoonya/minutes=17', '苏尼亚冥想 · 🪔', 'a'.repeat(500)]) {
			expect(entryIdFromText(sample)).toBe(reference(sample))
		}
	})
})

describe('randomBytes', () => {
	it('returns requested length and produces distinct values', () => {
		const a = randomBytes(16)
		const b = randomBytes(16)
		expect(a).toHaveLength(16)
		expect(hex(a)).not.toBe(hex(b))
	})
})
