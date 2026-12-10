import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { resolveBuildUrls, withApiHostPermission, withWebAppConnectable } from "./src/build-config";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// The manifest is generated so its host permission and website origin match the configured URLs.
function manifestPlugin(urls: { apiUrl: string; webAppUrl: string }): Plugin {
  return {
    name: "extension-manifest",
    generateBundle() {
      const template = JSON.parse(readFileSync(resolve(projectRoot, "public/manifest.json"), "utf8"));
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: `${JSON.stringify(withWebAppConnectable(withApiHostPermission(template, urls.apiUrl), urls.webAppUrl), null, 2)}\n`,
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

export default defineConfig(({ mode }) => {
  const urls = resolveBuildUrls(mode, { ...loadEnv(mode, projectRoot, "VITE_"), ...process.env });
  return {
    root: resolve(projectRoot, "src"),
    // public/ only holds the manifest template and icon, which manifestPlugin writes.
    publicDir: false,
    plugins: [react(), manifestPlugin(urls)],
    // Bake in the validated values so no localhost fallback can reach a release bundle.
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify(urls.apiUrl),
      "import.meta.env.VITE_WEB_APP_URL": JSON.stringify(urls.webAppUrl),
    },
    build: {
      outDir: resolve(projectRoot, "dist"),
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
});
