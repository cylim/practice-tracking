import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const ROOT = dirname(fileURLToPath(import.meta.url))

// GitHub Pages serves the app from /practice-tracking/.
export default defineConfig({
	root: resolve(ROOT, 'web'),
	base: process.env.BASE_PATH ?? '/',
	resolve: {
		alias: {
			'@practice-tracking/core': resolve(ROOT, 'packages/core/src'),
		},
	},
	build: {
		outDir: resolve(ROOT, 'dist'),
		emptyOutDir: true,
	},
	plugins: [
		react(),
		VitePWA({
			registerType: 'autoUpdate',
			manifest: {
				name: 'Practice tracking',
				short_name: 'Practice',
				description: 'Daily log of Isha practices',
				theme_color: '#edefea',
				background_color: '#edefea',
				display: 'standalone',
				icons: [
					{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
					{ src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
					{ src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
				],
			},
		}),
	],
	test: {
		root: ROOT,
		environment: 'node',
		include: ['packages/*/src/**/*.test.ts', 'web/src/**/*.test.ts', 'wechat-mini/**/*.test.ts'],
	},
})
