# Chrome extension

This is the initial Manifest V3 scaffold. Build with
`corepack pnpm --filter @knowledge-capture/extension build`, then load `apps/extension/dist` as an
unpacked extension from `chrome://extensions`.

Vite emits stable `background/service-worker.js`, `content/capture.js`, and
`popup/index.html` paths. The content script is built but is not registered or
injected yet; authentication, workspace selection, and saving remain future work.
