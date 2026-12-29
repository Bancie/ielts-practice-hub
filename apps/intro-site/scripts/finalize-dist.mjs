import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderRobotsTxt } from "../src/lib/preview-crawlers.ts";
import { resolveSitePath } from "../src/lib/site-path.ts";

const sitePath = resolveSitePath(process.env.INTRO_SITE_PATH);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");
const nested = resolve(dist, sitePath);

if (!existsSync(dist)) {
  throw new Error("dist/ is missing. Run astro build first.");
}

const alreadyNested =
  existsSync(resolve(nested, "index.html")) &&
  !existsSync(resolve(dist, "index.html"));

if (!alreadyNested) {
  const staging = resolve(root, ".dist-staging");
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });

  for (const entry of readdirSync(dist)) {
    if (entry === sitePath) continue;
    renameSync(resolve(dist, entry), resolve(staging, entry));
  }

  mkdirSync(nested, { recursive: true });
  for (const entry of readdirSync(staging)) {
    renameSync(resolve(staging, entry), resolve(nested, entry));
  }
  rmSync(staging, { recursive: true, force: true });
}

const notFound = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Không tìm thấy trang</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center;
        font-family: sans-serif; background: #faf9f6; color: #18181b; }
      main { text-align: center; padding: 24px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Không tìm thấy trang</h1>
      <p>Đường dẫn này không tồn tại.</p>
    </main>
  </body>
</html>
`;

writeFileSync(resolve(dist, "404.html"), notFound);
writeFileSync(
  resolve(dist, "_headers"),
  `/*
  X-Robots-Tag: noindex, nofollow
`,
);
writeFileSync(resolve(dist, "robots.txt"), renderRobotsTxt());

if (existsSync(resolve(root, "public/_headers"))) {
  cpSync(resolve(root, "public/_headers"), resolve(dist, "_headers"));
}

for (const file of ["favicon.ico", "favicon.svg"]) {
  const fromPublic = resolve(root, "public", file);
  const fromNested = resolve(nested, file);
  if (existsSync(fromPublic)) {
    cpSync(fromPublic, resolve(dist, file));
  } else if (existsSync(fromNested)) {
    cpSync(fromNested, resolve(dist, file));
  }
}
