import { useEffect, useState } from 'react'

/**
 * The current time, refreshed every minute and whenever the app comes back to the screen,
 * so a phone that kept the app open overnight shows the new day in the morning.
 */
export function useNow(): Date {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		const tick = () => setNow(new Date())
		const timer = setInterval(tick, 60_000)
		const onVisible = () => {
			if (document.visibilityState === 'visible') tick()
		}
		document.addEventListener('visibilitychange', onVisible)
		return () => {
			clearInterval(timer)
			document.removeEventListener('visibilitychange', onVisible)
		}
	}, [])
	return now
}
