import { describe, expect, it } from 'vitest'
import { isDeviceId, newDeviceId } from './ids'

describe('DeviceId', () => {
	it('is d plus 10 Crockford base32 characters, new each time', () => {
		const a = newDeviceId()
		expect(a).toMatch(/^d[0-9a-hjkmnp-tv-z]{10}$/)
		expect(isDeviceId(a)).toBe(true)
		expect(newDeviceId()).not.toBe(a)
	})

	it('rejects a device name, a wrong length, and letters Crockford base32 leaves out', () => {
		expect(['phone', 'd000000000', 'd00000000000', 'd00000000i0', 'D0000000001', 'e0000000001'].filter(isDeviceId)).toEqual([])
	})
})
