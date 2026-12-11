// Renders public/favicon.svg to the PNG icons that Android and iOS installs need.
// Run after changing favicon.svg: node scripts/icons.mjs
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'public')
const SIZES = { 'icon-192.png': 192, 'icon-512.png': 512, 'apple-touch-icon.png': 180 }

const svg = await readFile(join(PUBLIC, 'favicon.svg'), 'utf8')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true })
try {
	for (const [name, size] of Object.entries(SIZES)) {
		const page = await browser.newPage({ viewport: { width: size, height: size } })
		await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
		await page.screenshot({ path: join(PUBLIC, name), omitBackground: true })
		await page.close()
	}
} finally {
	await browser.close()
}
