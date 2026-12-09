# Practice tracking WeChat Mini Program

This folder is the WeChat Mini Program client for Practice tracking. It defaults to Simplified Chinese (`zh-CN`) and lets the Practitioner switch between Chinese and English in **Settings** or on the first-launch screen.

## Open in WeChat DevTools

1. From the repository root, install dependencies and build the shared core bundle:

	npm ci
	npm run build:wechat

2. Open WeChat DevTools and import this `wechat-mini` directory.
3. Replace `"appid": "touristappid"` in `wechat-mini/project.config.json` with your own Mini Program AppID when you prepare a release build.

## Shared code

All domain rules, CSV encoding and parsing, SHA-256 checksums, UTF-8 and Windows-1252 decoding, conflict and duplicate detection, Config JSON validation and diffing, formatting, translations, and the state controller live in `packages/core`.

`npm run build:wechat` bundles `packages/core/src/index.ts` as an ES2019 CommonJS module into `wechat-mini/miniprogram/core/index.js` and checks that no browser-only APIs appear in the output. Run `npm run build:wechat` after any edit to `packages/core`.

## Storage and sync

- Revisions live in `${wx.env.USER_DATA_PATH}/practice-revisions.json` via `wx.getFileSystemManager()` so long practice logs do not hit the 1 MB `wx.setStorageSync` per-key limit.
- Config, device settings, and language live in `wx.setStorageSync`.
- Exports write the file to local user storage and call `wx.shareFileMessage` so you can send the CSV or JSON to File Transfer Assistant or another chat. When `wx.shareFileMessage` is unavailable, the Mini Program copies the text to the clipboard.
- Imports read files from WeChat chat history through `wx.chooseMessageFile`, or accept pasted CSV or JSON text directly.
