import { EN_MESSAGES } from './en'
import type { Locale, Messages } from './types'
import { ZH_CN_MESSAGES } from './zh-CN'

export * from './types'
export * from './catalog-names'
export { EN_MESSAGES } from './en'
export { ZH_CN_MESSAGES } from './zh-CN'

const BUNDLES: Readonly<Record<Locale, Messages>> = {
	en: EN_MESSAGES,
	'zh-CN': ZH_CN_MESSAGES,
}

export function getMessages(locale: Locale = 'en'): Messages {
	return BUNDLES[locale] ?? EN_MESSAGES
}
