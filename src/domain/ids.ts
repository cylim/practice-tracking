import type { DeviceId, EntryId, MeasureId, MeasureKey, PracticeId, RevisionId, StepId } from './types'

const CROCKFORD = '0123456789abcdefghjkmnpqrstvwxyz'

/** Random lowercase Crockford base32 string of `length` characters. */
export function randomBase32(length: number): string {
	const bytes = crypto.getRandomValues(new Uint8Array(length))
	let out = ''
	for (const b of bytes) out += CROCKFORD[b & 31]
	return out
}

/** Encodes bytes as lowercase Crockford base32, 5 bits per character. */
export function base32(bytes: Uint8Array): string {
	let out = ''
	let buffer = 0
	let bits = 0
	for (const b of bytes) {
		buffer = (buffer << 8) | b
		bits += 8
		while (bits >= 5) {
			bits -= 5
			out += CROCKFORD[(buffer >> bits) & 31]
		}
	}
	if (bits > 0) out += CROCKFORD[(buffer << (5 - bits)) & 31]
	return out
}

export const newEntryId = (): EntryId => `e${randomBase32(12)}` as EntryId
export const newRevisionId = (): RevisionId => `r${randomBase32(16)}` as RevisionId
export const newDeviceId = (): DeviceId => `d${randomBase32(10)}` as DeviceId
export const newRoutineId = (): string => `rt${randomBase32(10)}`

/**
 * An EntryId derived from `text` with 64-bit FNV-1a. Two devices that import the same
 * spreadsheet row derive the same id, so the row becomes one Entry.
 */
export function entryIdFromText(text: string): EntryId {
	let hash = 0xcbf29ce484222325n
	for (const byte of new TextEncoder().encode(text)) hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn
	const bytes = new Uint8Array(8)
	for (let i = 7; i >= 0; i--) {
		bytes[i] = Number(hash & 0xffn)
		hash >>= 8n
	}
	return `e${base32(bytes).slice(0, 12)}` as EntryId
}

export const isEntryId = (s: string): s is EntryId => /^e[0-9a-hjkmnp-tv-z]{12}$/.test(s)
export const isRevisionId = (s: string): s is RevisionId => /^r[0-9a-hjkmnp-tv-z]{16}$/.test(s)
export const isDeviceId = (s: string): s is DeviceId => /^d[0-9a-hjkmnp-tv-z]{10}$/.test(s)

export function measureKey(practiceId: PracticeId, measureId: MeasureId, stepId?: StepId): MeasureKey {
	return (stepId ? `${practiceId}/${stepId}/${measureId}` : `${practiceId}/${measureId}`) as MeasureKey
}
