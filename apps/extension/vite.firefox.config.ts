import { defineConfig } from "vite";
import { createExtensionConfig } from "./vite.config";

// Firefox build: same bundles as Chrome, but the manifest uses background.scripts.
export default defineConfig(createExtensionConfig("firefox"));
