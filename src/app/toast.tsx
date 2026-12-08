// One short message at a time above the tab bar, with an optional action such as Undo.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export interface ToastInput {
	readonly message: string
	/** A second line, such as the Warm-up warning. */
	readonly detail?: string
	/** `run` may return a promise. A rejection shows as a new toast, so a failed Undo is never silent. */
	readonly action?: { readonly label: string; readonly run: () => unknown }
}

interface Toast extends ToastInput {
	readonly id: number
}

const ToastContext = createContext<(toast: ToastInput) => void>(() => {})

export function useToast(): (toast: ToastInput) => void {
	return useContext(ToastContext)
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
	const [toast, setToast] = useState<Toast | null>(null)
	const show = useCallback((input: ToastInput) => setToast({ ...input, id: nextId++ }), [])

	useEffect(() => {
		if (!toast) return
		const ms = toast.detail ? 9000 : toast.action ? 6000 : 3500
		const timer = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), ms)
		return () => clearTimeout(timer)
	}, [toast])

	return (
		<ToastContext.Provider value={show}>
			{children}
			<div className="toast-region" role="status" aria-live="polite">
				{toast && (
					<div className="toast" key={toast.id} data-testid="toast">
						<div className="toast-text">
							<p>{toast.message}</p>
							{toast.detail && <p className="toast-detail">{toast.detail}</p>}
						</div>
						{toast.action && (
							<button
								type="button"
								className="toast-action"
								data-testid="toast-action"
								onClick={() => {
									setToast(null)
									Promise.resolve()
										.then(() => toast.action?.run())
										.catch((e: unknown) => show({ message: `Could not ${toast.action?.label.toLowerCase() ?? 'finish'}`, detail: e instanceof Error ? e.message : String(e) }))
								}}
							>
								{toast.action.label}
							</button>
						)}
						<button type="button" className="toast-close" aria-label="Dismiss" onClick={() => setToast(null)}>
							<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
								<path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
							</svg>
						</button>
					</div>
				)}
			</div>
		</ToastContext.Provider>
	)
}
