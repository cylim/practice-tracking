// Core domain types. GLOSSARY.md defines every term used here.
// docs/adr/0001-append-only-csv-of-revisions.md defines how the Log merges.

type Brand<T, B extends string> = T & { readonly __brand: B }

/** Stable Catalog id, such as `sck` or `surya-shakti`. Never changes on rename. */
export type GroupId = Brand<string, 'GroupId'>
export type PracticeId = Brand<string, 'PracticeId'>
export type StepId = Brand<string, 'StepId'>
export type MeasureId = Brand<string, 'MeasureId'>

/** `e` plus 12 Crockford base32 characters. */
export type EntryId = Brand<string, 'EntryId'>
/** `r` plus 16 Crockford base32 characters. */
export type RevisionId = Brand<string, 'RevisionId'>
/** `d` plus 10 Crockford base32 characters. Names one device for good; its name may change. */
export type DeviceId = Brand<string, 'DeviceId'>

/**
 * Names one measure inside a Practice:
 * `<practiceId>/<measureId>` or `<practiceId>/<stepId>/<measureId>`.
 * The Log CSV column for it is `m:` plus this key.
 */
export type MeasureKey = Brand<string, 'MeasureKey'>

/** Local time with its UTC offset, such as `2026-12-08T06:10:00+08:00`. */
export type LocalDateTime = Brand<string, 'LocalDateTime'>
/** UTC time with milliseconds, such as `2026-12-07T22:10:04.120Z`. */
export type UtcDateTime = Brand<string, 'UtcDateTime'>
/** Calendar date, such as `2026-12-08`. */
export type LocalDate = Brand<string, 'LocalDate'>

export type Unit = 'cycles' | 'repetitions' | 'times' | 'minutes' | 'seconds' | 'postures'

/** A named number that a Practice or Step records in an Entry. */
export type MeasureDef =
	| {
			readonly kind: 'count'
			readonly id: MeasureId
			readonly unit: Unit
			readonly default: number
			/** When set, the value must be one of these, such as Naga Kriya's 4, 6, 8. */
			readonly allowed?: readonly number[]
			/**
			 * For a `seconds` measure held once per Posture: the id of the measure in the
			 * same Practice that it multiplies, so total time = postures x seconds.
			 */
			readonly multiplies?: MeasureId
	  }
	| {
			/** A Step that is only marked done. Stored as 1 (done) or 0 (not done). */
			readonly kind: 'done'
			readonly id: MeasureId
			readonly default: 0 | 1
	  }

export interface StepDef {
	readonly id: StepId
	readonly name: string
	/** Fixed facts shown to the Practitioner, such as "always 3 Cycles". */
	readonly hint?: string
	readonly measures: readonly MeasureDef[]
	readonly hidden?: boolean
}

export interface PracticeDef {
	readonly id: PracticeId
	readonly groupId: GroupId
	readonly name: string
	/** Measures on the Practice itself. Empty when the Practice has Steps. */
	readonly measures: readonly MeasureDef[]
	/** Steps in the order they are done. */
	readonly steps: readonly StepDef[]
	readonly hidden?: boolean
}

export interface GroupDef {
	readonly id: GroupId
	readonly name: string
	readonly hidden?: boolean
}

/** Groups, Practices, and Steps, in display order. Items are hidden, never deleted. */
export interface Catalog {
	readonly groups: readonly GroupDef[]
	readonly practices: readonly PracticeDef[]
	/**
	 * Every MeasureKey the Catalog has ever had, in creation order.
	 * The Log CSV writes its measure columns in this order, so positions never move.
	 * Append only.
	 */
	readonly measureKeys: readonly MeasureKey[]
}

export interface Mandala {
	readonly startDate: LocalDate
	/** Usually 40. */
	readonly days: number
}

/**
 * A commitment to do a Practice a number of times per day. It is current on a day when
 * since <= day and, if until is set, day <= until.
 */
export interface Routine {
	readonly id: string
	readonly practiceId: PracticeId
	readonly timesPerDay: number
	/** The day the Routine began. Days before it are not counted. */
	readonly since: LocalDate
	/** The last day the Routine counts, inclusive. Absent while it runs. Never before since. */
	readonly until?: LocalDate
	readonly mandala?: Mandala
}

/** Exported and imported as JSON. An import replaces the local Config. */
export interface Config {
	readonly v: 1
	readonly catalog: Catalog
	readonly routines: readonly Routine[]
}

/** Per-device settings. Never exported, so a Config import cannot rename a device. */
export interface DeviceSettings {
	readonly deviceName: string
	/** Made once when the Practitioner first names the device. A rename keeps it. */
	readonly deviceId: DeviceId
	readonly lastExportedAt: UtcDateTime | null
	/** Set only by a completed v2 Sync (.jsonl) export so legacy v1 CSV timestamps never trigger a v2 delta. */
	readonly lastSyncAt?: UtcDateTime | null
	/** Monotonic local ingestion cursor captured at the last v2 Sync export. */
	readonly lastSyncCursor?: number | null
}

export type MeasureValues = Readonly<Record<MeasureKey, number>>

/** One saved version of an Entry. The Log is the set of all Revisions. */
export interface Revision {
	readonly v: 1
	readonly revisionId: RevisionId
	readonly entryId: EntryId
	/** The Revision this one replaced. Null on an Entry's first Revision. */
	readonly parentRevisionId: RevisionId | null
	/** When this Revision was written. Orders Revisions of one Entry. */
	readonly recordedAt: UtcDateTime
	/** Name of the device that wrote this Revision, as it was then. A label: the device may be renamed later. */
	readonly device: string
	/** The device that wrote this Revision. Tells devices apart, whatever their names. */
	readonly deviceId: DeviceId
	readonly deleted: boolean
	/** A delete Revision copies these from its parent. */
	readonly practiceId: PracticeId
	/** When the Practice was done. Stats use only this time. */
	readonly performedAt: LocalDateTime
	/** Empty on a delete Revision. Missing key means not recorded, which differs from 0. */
	readonly values: MeasureValues
	readonly note: string
	/**
	 * Set when this Revision answers a likely-duplicate flag about the other Entry.
	 * With deleted=true: "same session", this Entry merged into that one.
	 * With deleted=false: "different sessions", never flag this pair again.
	 */
	readonly pairedWith: EntryId | null
}

/** The current state of an Entry: its winning Revision, when not deleted. */
export type Entry = Revision & { readonly deleted: false }

/** What the Practitioner fills in to create or edit an Entry. */
export interface EntryDraft {
	readonly practiceId: PracticeId
	readonly performedAt: LocalDateTime
	readonly values: MeasureValues
	readonly note: string
}
