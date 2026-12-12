import type { Unit } from '../domain/types'

export type Locale = 'en' | 'zh-CN'

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'zh-CN']

export function isLocale(value: unknown): value is Locale {
	return value === 'en' || value === 'zh-CN'
}

export type TabKey = 'today' | 'history' | 'stats' | 'sync' | 'settings'

export interface Messages {
	readonly locale: Locale
	readonly localeName: string
	readonly appName: string
	readonly appShortName: string
	readonly tabs: Readonly<Record<TabKey, string>>
	readonly nav: {
		readonly screensLabel: string
		readonly alertsToReview: (count: number) => string
		readonly logAPracticeTitle: string
		readonly pageTitle: (tab: TabKey) => string
	}
	readonly common: {
		readonly back: string
		readonly cancel: string
		readonly close: string
		readonly save: string
		readonly delete: string
		readonly edit: string
		readonly remove: string
		readonly undo: string
		readonly dismiss: string
		readonly reload: string
		readonly newTag: string
		readonly hiddenTag: string
		readonly currentTag: string
		readonly done: string
		readonly notDone: string
		readonly deleted: string
		readonly live: string
		readonly restored: string
		readonly anyPlaceholder: string
		readonly couldNotAction: (actionLabel: string) => string
		readonly couldNotSave: string
		readonly exportFailed: string
		readonly language: string
		readonly languageDescription: string
		readonly english: string
		readonly chinese: string
		readonly theme: string
		readonly themeSystem: string
		readonly themeLight: string
		readonly themeDark: string
		readonly clear: string
		readonly showAllCount: (count: number) => string
		readonly showLess: string
	}
	readonly boot: {
		readonly openingLog: string
		readonly couldNotOpenTitle: string
		readonly couldNotOpenHint: string
		readonly somethingWrongTitle: string
		readonly somethingWrongHint: string
	}
	readonly nameDevice: {
		readonly title: string
		readonly lede: string
		readonly deviceNameLabel: string
		readonly placeholder: string
		readonly startLogging: string
		readonly rename: string
		readonly renamedToast: string
		readonly saveFailedToast: string
		readonly footerWeb: string
		readonly footerMini: string
		readonly suggestions: readonly string[]
	}
	readonly today: {
		readonly conflictBadge: (count: number) => string
		readonly duplicateBadge: (count: number) => string
		readonly exportPromptBodyWeb: string
		readonly exportPromptBodyMini: string
		readonly exportLogCsv: string
		readonly routinesSection: string
		readonly noRoutinesBefore: string
		readonly addRoutineLink: string
		readonly noRoutinesAfter: string
		readonly noRoutineTodayBefore: string
		readonly turnBackOnOrAddLink: string
		readonly noRoutineTodayAfter: string
		readonly routineProgress: (done: number, target: number) => string
		readonly routineOpenFormAria: (name: string, done: number, target: number) => string
		readonly routineQuickLogAria: (name: string) => string
		readonly logAction: string
		readonly logAPracticeSection: string
		readonly loggedToast: (name: string) => string
		readonly couldNotLogToast: (name: string) => string
		readonly syncLink: string
		readonly prevDayAria: string
		readonly nextDayAria: string
		readonly pickDateAria: string
		readonly backToToday: string
		readonly viewingPastBanner: (dayLabel: string) => string
		readonly loggedTodaySection: string
		readonly loggedOnDaySection: (dayLabel: string) => string
		readonly logPastEntriesLink: string
		readonly summaryEntries: (count: number) => string
		readonly summaryRoutines: (done: number, total: number) => string
		readonly loggedOnDayToast: (name: string, dayLabel: string) => string
		readonly viewHistoryLink: string
	}
	readonly entryForm: {
		readonly entryTitle: string
		readonly newEntryTitle: string
		readonly editEntryTitle: string
		readonly missingEntry: string
		readonly missingPractice: string
		readonly unknownPracticeNotice: (practiceId: string) => string
		readonly practiceLabel: string
		readonly doneAtLabel: string
		readonly dateLabel: string
		readonly timeLabel: string
		readonly hourLabel: string
		readonly minuteLabel: string
		readonly noteLabel: string
		readonly notePlaceholder: string
		readonly totalLabel: (formattedMinutes: string) => string
		readonly saveEntry: string
		readonly saveChanges: string
		readonly savedToast: (name: string) => string
		readonly loggedToast: (name: string) => string
		readonly deletedToast: (name: string) => string
		readonly invalidDateError: string
		readonly outsideAllowedHint: (value: number, allowed: readonly number[]) => string
		readonly stepperOneLess: (label: string) => string
		readonly stepperOneMore: (label: string) => string
		readonly warmupWarning: (slowCycles: number) => string
		readonly logPastTitle: string
		readonly modeSingle: string
		readonly modeBatch: string
		readonly quickToday: string
		readonly quickYesterday: string
		readonly quickDaysAgo: (n: number) => string
		readonly timeMorning: string
		readonly timeNoon: string
		readonly timeEvening: string
		readonly timeNow: string
		readonly pastDateBadge: (rel: string) => string
		readonly futureDateNotice: string
		readonly saveAndAddAnother: string
		readonly sessionsPerDayLabel: string
		readonly sessionTimeLabel: (n: number) => string
		readonly selectDatesLabel: string
		readonly prevMonthAria: string
		readonly nextMonthAria: string
		readonly weekdaysNarrow: readonly [string, string, string, string, string, string, string]
		readonly quickLast7: string
		readonly quickMissed7: string
		readonly quickLast30: string
		readonly rangeFromLabel: string
		readonly rangeToLabel: string
		readonly selectRangeButton: string
		readonly batchSummary: (entryCount: number, dayCount: number, rangeText: string) => string
		readonly batchExistingOverlap: (dayCount: number) => string
		readonly batchSubmit: (entryCount: number) => string
		readonly batchEmptyHint: string
		readonly batchInvalidTimesError: (count: number, sample: string) => string
		readonly batchAddedToast: (entryCount: number, name: string) => string
		readonly calendarLegendExisting: string
		readonly calendarLegendSelected: string
		readonly loggedMeta: (device: string, time: string) => string
	}
	readonly history: {
		readonly title: string
		readonly entryCount: (count: number) => string
		readonly empty: string
		readonly today: string
		readonly yesterday: string
		readonly logPastButton: string
		readonly addOnDayAria: (dayLabel: string) => string
		readonly searchPlaceholder: string
		readonly filterAll: string
		readonly showingFiltered: (shown: number, total: number) => string
		readonly noFilterMatches: string
		readonly clearFilters: string
		readonly daysCount: (count: number) => string
		readonly loadMore: (remaining: number) => string
	}
	readonly stats: {
		readonly title: string
		readonly mandalasSection: string
		readonly mandalaProgressAria: (name: string) => string
		readonly mandalaSub: (met: number, startDate: string, timesPerDay: number) => string
		readonly streaksSection: string
		readonly streaksEmpty: string
		readonly streakDayUnit: (days: number) => string
		readonly lastWeeksSection: (weeks: number) => string
		readonly heatmapWeekdays: readonly [string, string, string, string, string, string, string]
		readonly heatmapAria: (weeks: number, activeDays: number, hasRoutines: boolean, fullDays: number) => string
		readonly heatmapCellNoRoutines: (day: string, entryCount: number) => string
		readonly heatmapCellAllMet: (day: string, entryCount: number) => string
		readonly heatmapCellPartial: (day: string, pct: number, entryCount: number) => string
		readonly heatmapLess: string
		readonly heatmapMore: string
		readonly heatmapFootnoteWithRoutines: string
		readonly heatmapFootnoteWithoutRoutines: string
		readonly totalsSection: string
		readonly totalsByAria: string
		readonly week: string
		readonly month: string
		readonly prevPeriod: (by: 'week' | 'month') => string
		readonly nextPeriod: (by: 'week' | 'month') => string
		readonly totalsEmptyPeriod: (period: string) => string
		readonly totalsEmptyAll: string
		readonly totalEntries: (count: number) => string
		readonly totalMinutesShort: (minutes: number) => string
		readonly doneCount: (sum: number) => string
		readonly overviewEntries: string
		readonly overviewActiveDays: string
		readonly overviewTime: string
		readonly overviewPractices: string
		readonly heatmapLogForDay: (dayLabel: string) => string
	}
	readonly sync: {
		readonly title: string
		readonly subtitle: string
		readonly exportSection: string
		readonly exportSyncFull: string
		readonly exportSyncDelta: (count: number) => string
		readonly exportLogCsv: string
		readonly exportConfigJson: string
		readonly exportedSyncToast: string
		readonly exportedDeltaToast: (count: number) => string
		readonly exportedLogToast: string
		readonly exportedConfigToast: string
		readonly copiedToClipboardToast: string
		readonly fileTooLarge: (maxMb: number, actualMb: number) => string
		readonly exportHintWeb: string
		readonly exportHintMini: string
		readonly importSection: string
		readonly importFile: string
		readonly importLogCsv: string
		readonly importConfigJson: string
		readonly pasteImport: string
		readonly pasteLogCsv: string
		readonly pasteConfigJson: string
		readonly pastePlaceholderAny: string
		readonly pastePlaceholderCsv: string
		readonly pastePlaceholderJson: string
		readonly parsePasteButton: string
		readonly couldNotReadFile: (fileName: string, reason: string) => string
		readonly replannedWarning: string
		readonly windows1252Warning: (count: number, sampleLines: string) => string
		readonly checkTheseHeading: string
		readonly skippedRowsHeading: string
		readonly lineNumber: (line: number) => string
		readonly nothingToImport: string
		readonly importRevisionsButton: (count: number) => string
		readonly importSyncButton: (revCount: number, withConfig: boolean) => string
		readonly importedRevisionsToast: (count: number) => string
		readonly importedSyncToast: (revCount: number, withConfig: boolean) => string
		readonly applyConfigLabel: string
		readonly configChangesHeading: string
		readonly deltaBadge: (since: string) => string
		readonly countIncoming: string
		readonly countSpreadsheetEdits: string
		readonly countAlreadyPresent: string
		readonly countUnchangedEdited: string
		readonly countSkippedEdited: string
		readonly countRowErrors: string
		readonly noEntryChanges: string
		readonly entriesChangeHeading: (count: number) => string
		readonly showMoreChanges: (shown: number, total: number) => string
		readonly configImportHint: string
		readonly configMatchesLocal: string
		readonly replaceConfigButton: string
		readonly configReplacedToast: string
		readonly configCannotImport: string
		readonly conflictsSection: string
		readonly noOpenConflicts: string
		readonly resolvedConflictsSummary: (count: number) => string
		readonly conflictOpenHint: (deviceCount: number) => string
		readonly conflictResolvedHint: string
		readonly savedAt: (time: string) => string
		readonly keepThis: string
		readonly restore: string
		readonly keptVersionToast: (device: string) => string
		readonly restoredVersionToast: (device: string) => string
		readonly duplicatesSection: string
		readonly noDuplicates: string
		readonly duplicateHint: string
		readonly differentSessions: string
		readonly sameSession: string
		readonly duplicateFootnote: string
		readonly keptOneToast: string
		readonly keptBothToast: string
		readonly staleDuplicateError: string
		readonly needsReviewHint: string
	}
	readonly settings: {
		readonly title: string
		readonly thisDeviceSection: string
		readonly deviceHint: string
		readonly routinesSection: string
		readonly addRoutine: string
		readonly saveRoutine: string
		readonly routinesEmpty: string
		readonly routineAddedToast: string
		readonly routineSavedToast: string
		readonly routineRemovedToast: string
		readonly routineDeactivatedToast: string
		readonly routineDeactivatedDetail: string
		readonly routineBackOnToast: string
		readonly deactivate: string
		readonly turnBackOn: string
		readonly choosePractice: string
		readonly timesPerDayLabel: string
		readonly sinceLabel: string
		readonly keepMandalaLabel: string
		readonly mandalaStartsLabel: string
		readonly daysLabel: string
		readonly routineSummary: (opts: {
			readonly timesPerDay: number
			readonly since: string
			readonly mandala?: { readonly days: number; readonly startDate: string }
			readonly until?: { readonly date: string; readonly future: boolean }
		}) => string
		readonly catalogSection: string
		readonly catalogHint: string
		readonly catalogSavedToast: string
		readonly catalogStaleWarning: string
		readonly unsavedChangesRegion: string
		readonly unsavedChanges: string
		readonly discard: string
		readonly saveCatalog: string
		readonly groupNameLabel: string
		readonly practiceNameLabel: string
		readonly stepNameLabel: string
		readonly firstStepNameLabel: string
		readonly groupLabel: string
		readonly hideLabel: string
		readonly doneByDefaultLabel: string
		readonly defaultLabel: string
		readonly allowedValuesLabel: string
		readonly recordsLabel: string
		readonly doneOrNotOption: string
		readonly stepsOption: string
		readonly addAStep: string
		readonly addStep: string
		readonly addAPractice: string
		readonly addPractice: string
		readonly resetDefaultName: string
		readonly appearanceSection: string
		readonly appearanceDescription: string
		readonly activeTag: string
		readonly endedTag: string
		readonly stepsCount: (count: number) => string
	}
	readonly format: {
		readonly weekdaysShort: readonly [string, string, string, string, string, string, string]
		readonly weekdaysLong: readonly [string, string, string, string, string, string, string]
		readonly monthsShort: readonly [string, string, string, string, string, string, string, string, string, string, string, string]
		readonly monthsLong: readonly [string, string, string, string, string, string, string, string, string, string, string, string]
		readonly formatDay: (weekdayIndexSun0: number, dayOfMonth: number, monthIndex0: number) => string
		readonly formatLongDay: (weekdayIndexSun0: number, dayOfMonth: number, monthIndex0: number) => { readonly weekday: string; readonly date: string }
		readonly formatDate: (year: number, monthIndex0: number, dayOfMonth: number) => string
		readonly formatWeekPeriod: (year: string, weekNumber: number) => string
		readonly formatMonthPeriod: (year: string, monthIndex0: number) => string
		readonly neverExported: string
		readonly lastExportedToday: string
		readonly lastExportedDaysAgo: (days: number) => string
		readonly unitLabels: Readonly<Record<Unit, string>>
		readonly unitAmount: (n: number, unit: Unit) => string
		readonly unitEach: (amount: string) => string
		readonly stepsDoneSummary: (done: number, total: number) => string
		readonly formatMinutes: (wholeMinutes: number, seconds: number) => string
		readonly fieldTime: string
		readonly fieldNote: string
		readonly fieldPractice: string
		readonly noteAdded: (text: string) => string
		readonly noteUnchanged: string
		readonly noteRemoved: string
		readonly fieldCleared: (label: string) => string
		readonly fieldRemoved: (label: string) => string
		readonly mandalaStarts: (date: string) => string
		readonly mandalaComplete: (days: number) => string
		readonly mandalaDayOf: (day: number, days: number, restarts: number) => string
		readonly mandalaPassed: (days: number, met: number, left: number, restarts: number) => string
		readonly daysAgo: (n: number) => string
		readonly inDays: (n: number) => string
		readonly dateRange: (from: string, to: string) => string
		readonly formatDurationShort: (minutes: number) => string
	}
	readonly validation: {
		readonly allowedValuesInvalid: string
		readonly groupNeedsName: (id: string) => string
		readonly practiceNeedsName: (id: string) => string
		readonly defaultNonNegative: (where: string) => string
		readonly defaultOutsideAllowed: (where: string, def: number, allowed: readonly number[]) => string
		readonly stepNeedsName: (practiceLabel: string) => string
		readonly routineSinceAfterUntil: (until: string) => string
	}
	readonly configDiff: {
		readonly hide: (kind: 'Group' | 'Practice' | 'Step', name: string) => string
		readonly show: (kind: 'Group' | 'Practice' | 'Step', name: string) => string
		readonly addGroup: (name: string) => string
		readonly renameGroup: (id: string, before: string, after: string) => string
		readonly removeGroup: (name: string) => string
		readonly addPractice: (name: string) => string
		readonly renamePractice: (id: string, before: string, after: string) => string
		readonly movePracticeGroup: (practiceName: string, beforeGroup: string, afterGroup: string) => string
		readonly removePractice: (name: string) => string
		readonly addStep: (stepName: string, practiceName: string) => string
		readonly renameStep: (practiceId: string, stepId: string, before: string, after: string) => string
		readonly changeStepHint: (stepName: string, practiceName: string, before: string, after: string) => string
		readonly stepInPractice: (stepName: string, practiceName: string) => string
		readonly removeStep: (stepName: string, practiceName: string) => string
		readonly addMeasure: (measureId: string, owner: string) => string
		readonly changeMeasureField: (owner: string, measureId: string, field: string, before: string, after: string) => string
		readonly measureFields: {
			readonly kind: string
			readonly unit: string
			readonly default: string
			readonly allowed: string
			readonly multiplies: string
		}
		readonly measureAbsent: {
			readonly none: string
			readonly any: string
			readonly nothing: string
		}
		readonly removeMeasure: (measureId: string, owner: string) => string
		readonly addRoutine: (desc: string) => string
		readonly changeRoutine: (practiceName: string, changes: string) => string
		readonly endedRoutine: (practiceName: string, until: string) => string
		readonly turnedRoutineBackOn: (practiceName: string) => string
		readonly removeRoutine: (desc: string) => string
		readonly timesPerDay: (n: number) => string
		readonly mandalaDesc: (days: number, startDate: string) => string
		readonly noMandala: string
		readonly describeRoutine: (practiceName: string, times: string, since: string, mandala?: string, until?: string) => string
		readonly routinePracticeChange: (before: string, after: string) => string
		readonly routineSinceChange: (before: string, after: string) => string
		readonly reorderGroups: string
		readonly reorderPractices: string
		readonly reorderSteps: (practiceName: string) => string
		readonly reorderRoutines: string
	}
	readonly logImport: {
		readonly headerMissingDate: string
		readonly headerMissingPerformedAt: string
		readonly unterminatedQuote: string
		readonly dateBlank: string
		readonly dateInvalid: (text: string) => string
		readonly timeBlank: string
		readonly timeInvalid: (text: string) => string
		readonly tzInvalid: (text: string) => string
		readonly invalidValuesEntry: (part: string) => string
		readonly invalidJsonLine: (reason: string) => string
		readonly unsupportedSyncVersion: (version: string) => string
		readonly performedAtBlank: string
		readonly performedAtInvalid: (text: string) => string
		readonly measureNotNumber: (column: string, raw: string) => string
		readonly entryMissingRevisionId: (entryId: string) => string
		readonly revisionWithoutEntryId: (revisionId: string) => string
		readonly practiceIdBlank: string
		readonly recordedAtInvalid: (text: string) => string
		readonly unsupportedVersion: (version: string) => string
		readonly invalidFlag: (column: string, raw: string) => string
		readonly invalidEntryId: (column: string, text: string) => string
		readonly deviceIdBlank: string
		readonly invalidDeviceId: (text: string) => string
		readonly invalidRevisionId: (column: string, text: string) => string
		readonly newRowMissingPractice: string
		readonly unknownCatalogPractice: (nameOrId: string) => string
		readonly ambiguousPracticeName: (name: string, ids: readonly string[]) => string
		readonly unknownPracticeWarning: (practiceId: string) => string
		readonly measureOutsideAllowed: (key: string, value: number, allowed: readonly number[]) => string
		readonly noteLostNonAscii: (after: string, before: string) => string
		readonly noteGarbledWindows1252: (after: string, before: string) => string
		readonly performedAtOffsetChanged: (before: string, after: string) => string
		readonly revisionDiffersLocal: (revisionId: string) => string
		readonly revisionDuplicateInFile: (revisionId: string, firstLine: number) => string
		readonly revisionOwnAncestor: (revisionId: string) => string
		readonly parentWrongEntry: (revisionId: string, parentRevisionId: string) => string
		readonly practiceNotInCatalogHint: (practiceId: string) => string
		readonly editedFromUnknownVersion: (entryId: string) => string
		readonly editedFromOlderVersion: (entryId: string) => string
		readonly newRowMarkedDeleted: string
	}
	readonly configImport: {
		readonly nothing: string
		readonly kindLabel: (kind: 'Group' | 'Practice' | 'Step' | 'measure' | 'Routine') => string
		readonly invalidJson: (reason: string) => string
		readonly expectedRootObject: string
		readonly unsupportedVersion: (version: string) => string
		readonly missingCatalog: string
		readonly duplicateGroup: (id: string) => string
		readonly duplicatePractice: (id: string) => string
		readonly duplicateRoutine: (id: string) => string
		readonly invalidMeasureKey: (index: number, got: string) => string
		readonly mustBeList: (where: string, got: string) => string
		readonly invalidIdNoSlash: (where: string, got: string) => string
		readonly invalidName: (where: string, got: string) => string
		readonly invalidHidden: (where: string, got: string) => string
		readonly expectedObject: (where: string, got: string) => string
		readonly unknownGroup: (where: string, got: string) => string
		readonly stepsListLabel: (where: string) => string
		readonly duplicateStep: (where: string, id: string) => string
		readonly invalidHint: (where: string, got: string) => string
		readonly measuresMustBeList: (where: string, got: string) => string
		readonly duplicateMeasureId: (where: string, id: string) => string
		readonly multipliesNotInOwner: (where: string, target: string, ownerKind: 'Practice' | 'Step') => string
		readonly multipliesSelf: (where: string, id: string) => string
		readonly practiceBothMeasuresAndSteps: (where: string) => string
		readonly measureMustBeObject: (where: string, got: string) => string
		readonly invalidMeasureId: (where: string, got: string) => string
		readonly invalidDoneDefault: (where: string, got: string) => string
		readonly invalidMeasureKind: (where: string, got: string) => string
		readonly invalidUnit: (where: string, units: readonly string[], got: string) => string
		readonly invalidCountDefault: (where: string, got: string) => string
		readonly invalidAllowed: (where: string, got: string) => string
		readonly defaultOutsideAllowed: (where: string, def: number, allowed: readonly number[]) => string
		readonly invalidMultiplies: (where: string, got: string) => string
		readonly invalidRoutineId: (where: string, got: string) => string
		readonly unknownPractice: (where: string, got: string) => string
		readonly invalidTimesPerDay: (where: string, got: string) => string
		readonly invalidSince: (where: string, got: string) => string
		readonly invalidUntil: (where: string, got: string) => string
		readonly untilBeforeSince: (where: string, until: string, since: string) => string
		readonly invalidMandalaObject: (where: string, got: string) => string
		readonly invalidMandalaStartDate: (where: string, got: string) => string
		readonly invalidMandalaDays: (where: string, got: string) => string
	}
}
