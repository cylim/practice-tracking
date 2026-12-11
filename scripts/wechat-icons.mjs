// Renders crisp 81x81 PNG tabBar icons for WeChat Mini Program from the same SVG paths as the web app.
// Run: node scripts/wechat-icons.mjs
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'wechat-mini', 'miniprogram', 'assets', 'icons')

const ICONS = {
	today: '<path d="M3 17h18M6.5 17a5.5 5.5 0 0 1 11 0" /><path d="M12 5.5v2.5M5.2 9.2l1.7 1.7M18.8 9.2l-1.7 1.7M3 20.5h18" />',
	history: '<path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" />',
	stats: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />',
	sync: '<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5" />',
	settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" />',
}

await mkdir(OUT_DIR, { recursive: true })
const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium'
const browser = await chromium.launch({ executablePath, headless: true })
try {
	for (const [name, paths] of Object.entries(ICONS)) {
		for (const [suffix, color, strokeWidth] of [
			['', '#58635c', '1.8'],
			['-active', '#1c3b2e', '2.2'],
			['-dark', '#919b95', '1.8'],
			['-dark-active', '#82ca9d', '2.2'],
		]) {
			const page = await browser.newPage({ viewport: { width: 81, height: 81 } })
			const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
			await page.setContent(`<style>html,body{margin:0;width:81px;height:81px;display:grid;place-items:center;background:transparent}</style>${svg}`)
			await page.screenshot({ path: join(OUT_DIR, `${name}${suffix}.png`), omitBackground: true })
			await page.close()
		}
	}
	console.log(`Rendered 20 WeChat tabBar icons into ${OUT_DIR}`)
} finally {
	await browser.close()
}
