// Set by the "extension connected" page, which the extension opens after a completed
// authorization. The backend has no website-readable list of extension sessions, so this
// browser-local flag is the only signal the dashboard has; it cannot see a later disconnect.
export const EXTENSION_CONNECTED_FLAG = "kcp:extension-connected";
