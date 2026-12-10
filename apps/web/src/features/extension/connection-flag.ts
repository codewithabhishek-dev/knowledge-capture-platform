// Tracks whether this browser has completed extension authorization. The explicit disconnect
// flow opens the website's disconnected prompt, which clears this browser-local onboarding flag.
export const EXTENSION_CONNECTED_FLAG = "kcp:extension-connected";
