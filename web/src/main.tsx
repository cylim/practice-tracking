import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initTheme } from './app/theme.ts'

// Apply saved theme before first render to avoid a flash of the wrong palette.
initTheme()

// Each screen starts at the top. Shell scrolls on every route change, so the browser must not restore an old position afterwards.
window.history.scrollRestoration = 'manual'

const root = document.getElementById('root')
if (!root) throw new Error('index.html lacks the #root element')

createRoot(root).render(
	<StrictMode>
		<App />
	</StrictMode>,
)
