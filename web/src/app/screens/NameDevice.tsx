import { useId, useState, type FormEvent } from 'react'
import { FlameIcon, LanguageSwitch } from '../components'
import { useApp } from '../state'
import { useToast } from '../toast'

/** A form that names this device. First launch shows it alone; Settings shows it again to rename. */
export function DeviceNameForm({
	submitLabel,
	onSaved,
	showSuggestions = false,
}: {
	submitLabel: string
	onSaved?: () => void
	showSuggestions?: boolean
}) {
	const { device, messages, setDeviceName } = useApp()
	const [name, setName] = useState(device?.deviceName ?? '')
	const [saving, setSaving] = useState(false)
	const toast = useToast()
	const id = useId()
	const trimmed = name.trim()
	const unchanged = trimmed === (device?.deviceName ?? '')

	const submit = async (e: FormEvent) => {
		e.preventDefault()
		if (!trimmed || unchanged) return
		setSaving(true)
		try {
			await setDeviceName(trimmed)
			onSaved?.()
		} catch (error: unknown) {
			// The typed name stays in the field, so Save tries again.
			toast({ message: messages.nameDevice.saveFailedToast, detail: error instanceof Error ? error.message : String(error) })
		} finally {
			setSaving(false)
		}
	}

	return (
		<form className="device-form" onSubmit={submit}>
			<label htmlFor={id} className="field-label">
				{messages.nameDevice.deviceNameLabel}
			</label>
			<div className="inline-form">
				<input
					id={id}
					className="text-input"
					value={name}
					onChange={(e) => setName(e.currentTarget.value)}
					placeholder={messages.nameDevice.placeholder}
					autoComplete="off"
					autoCapitalize="none"
					maxLength={40}
					required
					data-testid="device-name-input"
				/>
				<button type="submit" className="btn btn-primary" disabled={!trimmed || unchanged || saving} data-testid="device-name-save">
					{submitLabel}
				</button>
			</div>
			{showSuggestions && (
				<div className="suggestion-chips" role="group" aria-label={messages.nameDevice.deviceNameLabel}>
					{messages.nameDevice.suggestions.map((suggestion) => (
						<button
							key={suggestion}
							type="button"
							className={trimmed === suggestion ? 'chip chip-active' : 'chip'}
							onClick={() => setName(suggestion)}
						>
							{suggestion}
						</button>
					))}
				</div>
			)}
		</form>
	)
}

export function NameDevice() {
	const { messages } = useApp()
	return (
		<main className="first-launch">
			<div className="first-launch-inner">
				<div className="first-launch-lang">
					<LanguageSwitch />
				</div>
				<div className="first-launch-card">
					<div className="first-launch-flame-wrap" aria-hidden="true">
						<FlameIcon size={40} className="first-launch-flame" />
					</div>
					<h1 className="display">{messages.nameDevice.title}</h1>
					<p className="lede">{messages.nameDevice.lede}</p>
					<DeviceNameForm submitLabel={messages.nameDevice.startLogging} showSuggestions />
				</div>
				<p className="fine">{messages.nameDevice.footerWeb}</p>
			</div>
		</main>
	)
}
