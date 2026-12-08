import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// GitHub Pages serves the app from /practice-tracking/.
export default defineConfig({
	base: process.env.BASE_PATH ?? '/',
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
		environment: 'node',
		include: ['src/**/*.test.ts'],
	},
})
