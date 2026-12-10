// One short message at a time above the tab bar, with an optional action such as Undo.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useApp } from './state'

export interface ToastInput {
	readonly message: string
	/** A second line, such as the Warm-up warning. */
	readonly detail?: string
	/** `run` may return a promise. A rejection shows as a new toast, so a failed Undo is never silent. */
	readonly action?: { readonly label: string; readonly run: () => unknown }
}

interface Toast extends ToastInput {
	readonly id: number
	readonly locale: string
}

const ToastContext = createContext<(toast: ToastInput) => void>(() => {})

export function useToast(): (toast: ToastInput) => void {
	return useContext(ToastContext)
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
	const { locale, messages } = useApp()
	const [toast, setToast] = useState<Toast | null>(null)
	const show = useCallback((input: ToastInput) => setToast({ ...input, id: nextId++, locale }), [locale])
	// Hide any toast written in the previous language immediately when the Practitioner switches locale.
	const activeToast = toast && toast.locale === locale ? toast : null

	useEffect(() => {
		if (!activeToast) return
		const ms = activeToast.detail ? 9000 : activeToast.action ? 6000 : 3500
		const timer = setTimeout(() => setToast((t) => (t?.id === activeToast.id ? null : t)), ms)
		return () => clearTimeout(timer)
	}, [activeToast])

	return (
		<ToastContext.Provider value={show}>
			{children}
			<div className="toast-region" role="status" aria-live="polite">
				{activeToast && (
					<div className={activeToast.detail ? 'toast toast-has-detail' : 'toast'} key={activeToast.id} data-testid="toast">
						<div className="toast-text">
							<p>{activeToast.message}</p>
							{activeToast.detail && <p className="toast-detail">{activeToast.detail}</p>}
						</div>
						{activeToast.action && (
							<button
								type="button"
								className="toast-action"
								data-testid="toast-action"
								onClick={() => {
									setToast(null)
									Promise.resolve()
										.then(() => activeToast.action?.run())
										.catch((e: unknown) =>
											show({
												message: messages.common.couldNotAction(activeToast.action?.label ?? messages.common.save),
												detail: e instanceof Error ? e.message : String(e),
											}),
										)
								}}
							>
								{activeToast.action.label}
							</button>
						)}
						<button type="button" className="toast-close" aria-label={messages.common.dismiss} onClick={() => setToast(null)}>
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
