import { appStore } from './services/app-store'

App({
	onLaunch() {
		void appStore.init()
	},
	onShow() {
		appStore.syncTabBar()
	},
	onError(err: string) {
		console.error('[PracticeTracking]', err)
	},
})
