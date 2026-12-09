import { useId, useState, type FormEvent } from 'react'
import { LanguageSwitch } from '../components'
import { useApp } from '../state'
import { useToast } from '../toast'

/** A form that names this device. First launch shows it alone; Settings shows it again to rename. */
export function DeviceNameForm({ submitLabel, onSaved }: { submitLabel: string; onSaved?: () => void }) {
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
				<svg className="first-launch-flame" viewBox="0 0 16 22" width="40" height="55" aria-hidden="true">
					<path className="flame-body" d="M8 1.2C10.6 5.6 14.6 9.4 14.6 14.3a6.6 6.6 0 0 1-13.2 0C1.4 9.4 5.4 5.6 8 1.2Z" />
					<path className="flame-core" d="M8 9.5c1.1 1.9 2.7 3.3 2.7 5.2a2.7 2.7 0 0 1-5.4 0c0-1.9 1.6-3.3 2.7-5.2Z" />
				</svg>
				<h1 className="display">{messages.nameDevice.title}</h1>
				<p className="lede">{messages.nameDevice.lede}</p>
				<DeviceNameForm submitLabel={messages.nameDevice.startLogging} />
				<p className="fine">{messages.nameDevice.footerWeb}</p>
			</div>
		</main>
	)
}
