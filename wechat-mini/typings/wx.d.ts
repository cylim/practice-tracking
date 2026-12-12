// Minimal strict TypeScript declarations for WeChat Mini Program runtime APIs used by this app.

declare namespace WechatMiniprogram {
	interface GeneralCallbackResult {
		errMsg: string
	}

	interface FileSystemManager {
		readFileSync(filePath: string): ArrayBuffer
		readFileSync(filePath: string, encoding: 'utf8' | 'utf-8'): string
		writeFileSync(filePath: string, data: string | ArrayBuffer, encoding?: 'utf8' | 'utf-8'): void
		appendFileSync?(filePath: string, data: string | ArrayBuffer, encoding?: 'utf8' | 'utf-8'): void
		accessSync(path: string): void
		unlinkSync(filePath: string): void
		renameSync?(oldPath: string, newPath: string): void
		readdirSync?(dirPath: string): string[]
	}

	interface ChooseMessageFileSuccessCallbackResult {
		tempFiles: Array<{
			path: string
			name: string
			size: number
			time: number
			type: string
		}>
	}

	interface WxEnv {
		USER_DATA_PATH: string
	}

	interface Wx {
		readonly env: WxEnv
		getFileSystemManager(): FileSystemManager
		getStorageSync(key: string): unknown
		setStorageSync(key: string, data: unknown): void
		removeStorageSync(key: string): void
		canIUse(schema: string): boolean
		shareFileMessage?: (options: {
			filePath: string
			fileName?: string
			success?: (res: GeneralCallbackResult) => void
			fail?: (err: GeneralCallbackResult) => void
		}) => void
		chooseMessageFile?: (options: {
			count: number
			type?: 'all' | 'video' | 'image' | 'file'
			extension?: string[]
			success?: (res: ChooseMessageFileSuccessCallbackResult) => void
			fail?: (err: GeneralCallbackResult) => void
		}) => void
		setClipboardData(options: {
			data: string
			success?: (res: GeneralCallbackResult) => void
			fail?: (err: GeneralCallbackResult) => void
		}): void
		getClipboardData(options: {
			success?: (res: { data: string }) => void
			fail?: (err: GeneralCallbackResult) => void
		}): void
		showToast(options: { title: string; icon?: 'success' | 'error' | 'loading' | 'none'; duration?: number }): void
		showModal(options: {
			title?: string
			content?: string
			showCancel?: boolean
			cancelText?: string
			confirmText?: string
			success?: (res: { confirm: boolean; cancel: boolean }) => void
			fail?: (err: GeneralCallbackResult) => void
		}): void
		navigateTo(options: { url: string; fail?: (err: GeneralCallbackResult) => void }): void
		navigateBack(options?: { delta?: number; fail?: (err: GeneralCallbackResult) => void }): void
		switchTab(options: { url: string; fail?: (err: GeneralCallbackResult) => void }): void
		setNavigationBarTitle(options: { title: string; fail?: (err: GeneralCallbackResult) => void }): void
		setTabBarItem(options: { index: number; text?: string; fail?: (err: GeneralCallbackResult) => void }): void
		setTabBarBadge(options: { index: number; text: string; fail?: (err: GeneralCallbackResult) => void }): void
		removeTabBarBadge(options: { index: number; fail?: (err: GeneralCallbackResult) => void }): void
		hideTabBar?(options?: { animation?: boolean; fail?: (err: GeneralCallbackResult) => void }): void
		showTabBar?(options?: { animation?: boolean; fail?: (err: GeneralCallbackResult) => void }): void
		pageScrollTo(options: { scrollTop: number; duration?: number }): void
	}

	interface BaseEvent<Detail = Record<string, unknown>, Dataset = Record<string, unknown>> {
		detail: Detail
		currentTarget: {
			dataset: Dataset
		}
		target: {
			dataset: Dataset
		}
	}

	interface AppOptions<T extends Record<string, unknown> = Record<string, unknown>> {
		onLaunch?: () => void
		onShow?: () => void
		onHide?: () => void
		onError?: (err: string) => void
		globalData?: T
	}

	interface PageInstance<D extends Record<string, unknown> = Record<string, unknown>> {
		data: D
		setData(data: Partial<D> & Record<string, unknown>, callback?: () => void): void
	}

	type PageOptions<D extends Record<string, unknown>, M extends Record<string, unknown>> = {
		data?: D
		onLoad?: (query: Record<string, string | undefined>) => void
		onShow?: () => void
		onHide?: () => void
		onUnload?: () => void
		onPullDownRefresh?: () => void
	} & M &
		ThisType<PageInstance<D> & M>
}

declare const wx: WechatMiniprogram.Wx
declare function App<T extends Record<string, unknown> = Record<string, unknown>>(options: WechatMiniprogram.AppOptions<T>): void
declare function Page<D extends Record<string, unknown> = Record<string, unknown>, M extends Record<string, unknown> = Record<string, unknown>>(
	options: WechatMiniprogram.PageOptions<D, M>,
): void
declare function getApp<T extends Record<string, unknown> = Record<string, unknown>>(): { globalData?: T }
declare function getCurrentPages(): Array<{ route: string }>
declare function setTimeout(callback: () => void, ms?: number): number
declare function clearTimeout(id?: number): void
declare const console: {
	log(...args: unknown[]): void
	warn(...args: unknown[]): void
	error(...args: unknown[]): void
}
