import { useId, useState, type FormEvent } from 'react'
import { useApp } from '../state'
import { useToast } from '../toast'

/** A form that names this device. First launch shows it alone; Settings shows it again to rename. */
export function DeviceNameForm({ submitLabel, onSaved }: { submitLabel: string; onSaved?: () => void }) {
	const { device, setDeviceName } = useApp()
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
			toast({ message: 'Could not save the device name', detail: error instanceof Error ? error.message : String(error) })
		} finally {
			setSaving(false)
		}
	}

	return (
		<form className="device-form" onSubmit={submit}>
			<label htmlFor={id} className="field-label">
				Device name
			</label>
			<div className="inline-form">
				<input
					id={id}
					className="text-input"
					value={name}
					onChange={(e) => setName(e.currentTarget.value)}
					placeholder="phone"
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
	return (
		<main className="first-launch">
			<div className="first-launch-inner">
				<svg className="first-launch-flame" viewBox="0 0 16 22" width="40" height="55" aria-hidden="true">
					<path className="flame-body" d="M8 1.2C10.6 5.6 14.6 9.4 14.6 14.3a6.6 6.6 0 0 1-13.2 0C1.4 9.4 5.4 5.6 8 1.2Z" />
					<path className="flame-core" d="M8 9.5c1.1 1.9 2.7 3.3 2.7 5.2a2.7 2.7 0 0 1-5.4 0c0-1.9 1.6-3.3 2.7-5.2Z" />
				</svg>
				<h1 className="display">Name this device</h1>
				<p className="lede">
					Every Entry you log records which device wrote it. When you import a Log from your other devices, the name tells phone from laptop.
				</p>
				<DeviceNameForm submitLabel="Start logging" />
				<p className="fine">Your Log stays in this browser. Nothing is sent anywhere.</p>
			</div>
		</main>
	)
}
