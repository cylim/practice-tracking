// Bundles packages/core/src/index.ts into wechat-mini/miniprogram/core/index.js
// as CommonJS (ES2019) with zero DOM/Node globals so WeChat DevTools can run it directly.
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ENTRY = resolve(ROOT, 'packages/core/src/index.ts')
const OUT_DIR = resolve(ROOT, 'wechat-mini/miniprogram/core')
const OUT_FILE = resolve(OUT_DIR, 'index.js')

await build({
	configFile: false,
	logLevel: 'warn',
	build: {
		outDir: OUT_DIR,
		emptyOutDir: false,
		minify: false,
		target: 'es2019',
		lib: {
			entry: ENTRY,
			formats: ['cjs'],
			fileName: () => 'index.js',
		},
	},
})

const bundle = await readFile(OUT_FILE, 'utf8')
const codeOnly = bundle.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const FORBIDDEN = ['window.', 'document.', 'indexedDB', 'crypto.subtle', 'TextEncoder', 'TextDecoder', 'URL.createObjectURL']
const found = FORBIDDEN.filter((token) => codeOnly.includes(token))
if (found.length > 0) {
	console.error(`WeChat core bundle contains forbidden browser APIs: ${found.join(', ')}`)
	process.exit(1)
}
console.log(`Built WeChat core bundle: ${OUT_FILE} (${(bundle.length / 1024).toFixed(1)} kB)`)
