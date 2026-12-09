// File export and import bridge for WeChat Mini Program.
// Export writes to wx.env.USER_DATA_PATH and opens wx.shareFileMessage (falling back to clipboard).
// Import uses wx.chooseMessageFile + FileSystemManager.readFileSync to read raw bytes.
import type { ExportFilePayload } from '../core/index'

export interface PickedFile {
	readonly name: string
	readonly bytes: Uint8Array
}

export async function exportFileInWeChat(file: ExportFilePayload): Promise<'shared' | 'copied'> {
	const userDataPath = wx.env?.USER_DATA_PATH
	if (userDataPath && typeof wx.getFileSystemManager === 'function' && typeof wx.shareFileMessage === 'function') {
		const filePath = `${userDataPath}/${file.fileName}`
		const fs = wx.getFileSystemManager()
		fs.writeFileSync(filePath, file.content, 'utf8')
		try {
			await new Promise<void>((resolve, reject) => {
				wx.shareFileMessage!({
					filePath,
					fileName: file.fileName,
					success: () => resolve(),
					fail: (err) => reject(new Error(err.errMsg)),
				})
			})
			return 'shared'
		} catch (err) {
			// If the user explicitly cancelled the share sheet, do not overwrite their clipboard.
			const msg = err instanceof Error ? err.message : String(err)
			if (/cancel/i.test(msg)) throw err
			// Otherwise (e.g., DevTools simulator without shareFileMessage support), fall back to clipboard.
		}
	}
	await copyTextToClipboard(file.content)
	return 'copied'
}

export function copyTextToClipboard(data: string): Promise<void> {
	return new Promise((resolve, reject) => {
		wx.setClipboardData({
			data,
			success: () => resolve(),
			fail: (err) => reject(new Error(err.errMsg)),
		})
	})
}

export function pickFileFromWeChatChat(extensions: string[]): Promise<PickedFile | null> {
	if (typeof wx.chooseMessageFile !== 'function') {
		return Promise.reject(new Error('wx.chooseMessageFile is not supported in this client'))
	}
	return new Promise((resolve, reject) => {
		wx.chooseMessageFile!({
			count: 1,
			type: 'file',
			extension: extensions,
			success: (res) => {
				const picked = res.tempFiles[0]
				if (!picked) return resolve(null)
				try {
					const buf = wx.getFileSystemManager().readFileSync(picked.path)
					resolve({ name: picked.name, bytes: new Uint8Array(buf) })
				} catch (err) {
					reject(err)
				}
			},
			fail: (err) => {
				if (/cancel/i.test(err.errMsg)) resolve(null)
				else reject(new Error(err.errMsg))
			},
		})
	})
}
