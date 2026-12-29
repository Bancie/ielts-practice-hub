import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveSitePath } from "../src/lib/site-path.ts";

const sitePath = resolveSitePath(process.env.INTRO_SITE_PATH);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const target = resolve(root, "src/lib/built-path.ts");

mkdirSync(dirname(target), { recursive: true });
writeFileSync(
  target,
  `export const BUILT_SITE_PATH = ${JSON.stringify(sitePath)};\n`,
);
