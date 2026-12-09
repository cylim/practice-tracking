// Portable UTF-8 and Windows-1252 codecs. Runs identically in browsers, Node, and WeChat Mini Program
// without relying on TextEncoder or TextDecoder.

/** WHATWG Windows-1252 mapping for bytes 0x80..0x9F. All other bytes map 1:1 to Unicode scalar values. */
const CP1252_80_9F = [
	0x20ac, 0x0081, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021,
	0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x008d, 0x017d, 0x008f,
	0x0090, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
	0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x009d, 0x017e, 0x0178,
] as const

/** Encodes a JavaScript string to UTF-8 bytes, matching WHATWG `TextEncoder.encode`. */
export function encodeUtf8(text: string): Uint8Array {
	const out: number[] = []
	for (let i = 0; i < text.length; i++) {
		let cp = text.charCodeAt(i)
		if (cp >= 0xd800 && cp <= 0xdbff) {
			const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0
			if (next >= 0xdc00 && next <= 0xdfff) {
				cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00)
				i++
			} else {
				cp = 0xfffd
			}
		} else if (cp >= 0xdc00 && cp <= 0xdfff) {
			cp = 0xfffd
		}
		if (cp < 0x80) {
			out.push(cp)
		} else if (cp < 0x800) {
			out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f))
		} else if (cp < 0x10000) {
			out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
		} else {
			out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
		}
	}
	return new Uint8Array(out)
}

/**
 * Decodes strict UTF-8 bytes without stripping a BOM, matching
 * `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)`.
 * Throws a TypeError on any invalid byte sequence.
 */
export function decodeUtf8Fatal(bytes: Uint8Array): string {
	const chunks: string[] = []
	let cur = ''
	const flush = () => {
		if (cur.length > 0) {
			chunks.push(cur)
			cur = ''
		}
	}
	for (let i = 0; i < bytes.length; ) {
		const b0 = bytes[i++]!
		if (b0 < 0x80) {
			cur += String.fromCharCode(b0)
		} else if (b0 >= 0xc2 && b0 <= 0xdf) {
			if (i >= bytes.length) throw new TypeError('Truncated 2-byte UTF-8 sequence')
			const b1 = bytes[i++]!
			if ((b1 & 0xc0) !== 0x80) throw new TypeError('Invalid UTF-8 continuation byte')
			cur += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f))
		} else if (b0 >= 0xe0 && b0 <= 0xef) {
			if (i + 1 >= bytes.length) throw new TypeError('Truncated 3-byte UTF-8 sequence')
			const b1 = bytes[i++]!
			const b2 = bytes[i++]!
			const lo = b0 === 0xe0 ? 0xa0 : 0x80
			const hi = b0 === 0xed ? 0x9f : 0xbf
			if (b1 < lo || b1 > hi || (b2 & 0xc0) !== 0x80) throw new TypeError('Invalid 3-byte UTF-8 sequence')
			cur += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f))
		} else if (b0 >= 0xf0 && b0 <= 0xf4) {
			if (i + 2 >= bytes.length) throw new TypeError('Truncated 4-byte UTF-8 sequence')
			const b1 = bytes[i++]!
			const b2 = bytes[i++]!
			const b3 = bytes[i++]!
			const lo = b0 === 0xf0 ? 0x90 : 0x80
			const hi = b0 === 0xf4 ? 0x8f : 0xbf
			if (b1 < lo || b1 > hi || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) throw new TypeError('Invalid 4-byte UTF-8 sequence')
			const cp = (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000
			cur += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff))
		} else {
			throw new TypeError(`Invalid UTF-8 lead byte 0x${b0.toString(16)}`)
		}
		if (cur.length >= 4096) flush()
	}
	flush()
	return chunks.join('')
}

/** Decodes Windows-1252 bytes, matching `new TextDecoder('windows-1252').decode(bytes)`. */
export function decodeWindows1252(bytes: Uint8Array): string {
	const chunks: string[] = []
	let cur = ''
	for (let i = 0; i < bytes.length; i++) {
		const b = bytes[i]!
		const cp = b >= 0x80 && b <= 0x9f ? CP1252_80_9F[b - 0x80]! : b
		cur += String.fromCharCode(cp)
		if (cur.length >= 4096) {
			chunks.push(cur)
			cur = ''
		}
	}
	if (cur.length > 0) chunks.push(cur)
	return chunks.join('')
}
