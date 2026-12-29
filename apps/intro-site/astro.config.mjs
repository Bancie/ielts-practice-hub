import { defineConfig } from "astro/config";
import { resolveSitePath } from "./src/lib/site-path.ts";

const sitePath = resolveSitePath(process.env.INTRO_SITE_PATH);

export default defineConfig({
  output: "static",
  trailingSlash: "always",
  base: `/${sitePath}/`,
  outDir: "./dist",
  build: {
    format: "directory",
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
  },
});
