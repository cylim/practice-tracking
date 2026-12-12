// Abstract persistence interface implemented by Web IndexedDB and WeChat Mini Program storage.
import type { Config, DeviceSettings, EntryId, Revision, UtcDateTime } from '../domain/types'
import type { Locale } from '../i18n/types'

export interface Store {
	/** Every Revision on this device. */
	allRevisions(): Promise<Revision[]>
	/** Optional indexed query for Revisions with `recordedAt > since`, used by Delta Sync. */
	revisionsSince?(since: UtcDateTime): Promise<Revision[]>
	/**
	 * Adds Revisions when the Log still holds `basis` Revisions, checked in the same transaction, so no
	 * other tab writes in between. A revisionId already present is skipped. Returns how many were new,
	 * or null, having added nothing, when the Log holds a different number.
	 */
	addRevisionsIfUnchanged(basis: number, revisions: readonly Revision[]): Promise<number | null>
	/**
	 * Reads the Revisions of `entryIds` and adds the Revisions `build` makes from them, in one transaction,
	 * so a write from another tab lands before the read or after the add, never between. `historyOf` returns
	 * an empty list for an Entry outside `entryIds`. Returns what `build` returned. If `build` throws, nothing is added.
	 */
	reviseEntries<T extends readonly Revision[]>(entryIds: readonly EntryId[], build: (historyOf: (entryId: EntryId) => Revision[]) => T): Promise<T>
	/** The Config, or the seed Config on first run. */
	getConfig(): Promise<Config>
	setConfig(config: Config): Promise<void>
	/** Null until the Practitioner names this device. */
	getDevice(): Promise<DeviceSettings | null>
	setDevice(settings: DeviceSettings): Promise<void>
	/** Per-device UI language preference, or null to use the platform default. */
	getLocale(): Promise<Locale | null>
	setLocale(locale: Locale): Promise<void>
	close(): void
}
