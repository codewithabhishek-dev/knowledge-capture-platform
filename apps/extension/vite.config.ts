import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin, type UserConfig } from "vite";
import react from "@vitejs/plugin-react";
import {
  resolveBuildUrls,
  resolveFirefoxAddonId,
  withApiHostPermission,
  withBackgroundFor,
  withFirefoxSettings,
  withWebAppConnectable,
  type BrowserTarget,
} from "./src/build-config";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// The manifest is generated so its host permission and website origin match the configured URLs.
function manifestPlugin(
  urls: { apiUrl: string; webAppUrl: string },
  browser: BrowserTarget,
  firefoxAddonId: string | undefined,
): Plugin {
  return {
    name: "extension-manifest",
    generateBundle() {
      const template = JSON.parse(readFileSync(resolve(projectRoot, "public/manifest.json"), "utf8"));
      const base = withWebAppConnectable(withApiHostPermission(template, urls.apiUrl), urls.webAppUrl);
      const manifest = withBackgroundFor(base, browser);
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: `${JSON.stringify(firefoxAddonId ? withFirefoxSettings(manifest, firefoxAddonId) : manifest, null, 2)}\n`,
      });
      // The manifest and the context-menu notification both reference this icon.
      this.emitFile({
        type: "asset",
        fileName: "icons/icon-128.png",
        source: readFileSync(resolve(projectRoot, "public/icons/icon-128.png")),
      });
    },
  };
}

// Shared by vite.config.ts (Chrome) and vite.firefox.config.ts so both builds bundle the same code.
export function createExtensionConfig(browser: BrowserTarget) {
  return ({ mode }: { mode: string }): UserConfig => {
    const env = { ...loadEnv(mode, projectRoot, "VITE_"), ...process.env };
    const urls = resolveBuildUrls(mode, env);
    const firefoxAddonId = browser === "firefox" ? resolveFirefoxAddonId(mode, env) : undefined;
    return {
      root: resolve(projectRoot, "src"),
      // public/ only holds the manifest template and icon, which manifestPlugin writes.
      publicDir: false,
      plugins: [react(), manifestPlugin(urls, browser, firefoxAddonId)],
      // Bake in the validated values so no localhost fallback can reach a release bundle.
      define: {
        "import.meta.env.VITE_API_URL": JSON.stringify(urls.apiUrl),
        "import.meta.env.VITE_WEB_APP_URL": JSON.stringify(urls.webAppUrl),
      },
      build: {
        // Separate folders so building one browser never wipes the other.
        outDir: resolve(projectRoot, browser === "firefox" ? "dist-firefox" : "dist"),
        emptyOutDir: true,
        rollupOptions: {
          input: {
            "background/service-worker": resolve(projectRoot, "src/background/service-worker.ts"),
            "popup/index": resolve(projectRoot, "src/popup/index.html"),
          },
          output: {
            entryFileNames: "[name].js",
            chunkFileNames: "chunks/[name].js",
            assetFileNames: "assets/[name][extname]",
          },
        },
      },
    };
  };
}

export default defineConfig(createExtensionConfig("chrome"));
