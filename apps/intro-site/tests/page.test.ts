import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PREVIEW_DESCRIPTION,
  PREVIEW_IMAGE_ALT,
  PREVIEW_IMAGE_FILE,
  PREVIEW_TITLE,
} from "../src/lib/link-preview";
import {
  PREVIEW_CRAWLER_TOKENS,
  renderRobotsTxt,
} from "../src/lib/preview-crawlers";
import { absoluteSiteUrl, resolveSiteOrigin } from "../src/lib/site-origin";
import { DEFAULT_SITE_PATH } from "../src/lib/site-path";

const dist = resolve(import.meta.dirname, "../dist");
const pagePath = resolve(dist, DEFAULT_SITE_PATH, "index.html");

describe("built intro site", () => {
  it("keeps the landing page off the site root", () => {
    expect(existsSync(resolve(dist, "index.html"))).toBe(false);
    expect(existsSync(resolve(dist, "404.html"))).toBe(true);
    expect(existsSync(pagePath)).toBe(true);
  });

  it("includes approved Vietnamese copy, noindex, and no preselected answers", () => {
    const html = readFileSync(pagePath, "utf8");
    expect(html).toContain('content="noindex, nofollow"');
    expect(html).toContain("Bản phác thảo ý tưởng");
    expect(html).toContain("Luyện đề môn nào cũng được,");
    expect(html).toMatch(/được,\s*<span class="hl"/);
    expect(html).toContain("chuyên&nbsp;ngành");
    expect(html).toContain("Góp ý cho mình");
    expect(html).not.toMatch(/navlinks[\s\S]*Góp ý<\/a>/);
    expect(html).toContain("Xem bài đã chấm và hỏi AI ngay câu sai");
    expect(html).toContain("Chế độ làm bài chỉ còn đề và đồng hồ");
    expect(html).not.toContain("uploads.linear.app");
    expect(html).not.toMatch(/name="idea"[^>]*checked/);
    expect(html).toContain(`/${DEFAULT_SITE_PATH}/api/feedback`);
  });

  it("ships optimized product images and self-hosted fonts", () => {
    const html = readFileSync(pagePath, "utf8");
    expect(html).toMatch(/\.webp|\.avif/);
    expect(html).toMatch(/width="/);
    expect(html).toMatch(/height="/);
    const headers = readFileSync(resolve(dist, "_headers"), "utf8");
    expect(headers).toContain("X-Robots-Tag: noindex, nofollow");
    const robots = readFileSync(resolve(dist, "robots.txt"), "utf8");
    expect(robots).not.toContain(DEFAULT_SITE_PATH);
    expect(existsSync(resolve(dist, "favicon.ico"))).toBe(true);
    expect(existsSync(resolve(dist, "favicon.svg"))).toBe(true);
  });

  it("publishes absolute Open Graph and Twitter preview tags", () => {
    const html = readFileSync(pagePath, "utf8");
    const origin = resolveSiteOrigin();
    const pageUrl = absoluteSiteUrl(origin, DEFAULT_SITE_PATH);
    const imageUrl = absoluteSiteUrl(
      origin,
      DEFAULT_SITE_PATH,
      PREVIEW_IMAGE_FILE,
    );
    const escapedAlt = PREVIEW_IMAGE_ALT.replaceAll('"', "&quot;");

    expect(html).toContain(`<title>${PREVIEW_TITLE}</title>`);
    expect(html).toContain(
      `<meta name="description" content="${PREVIEW_DESCRIPTION}">`,
    );
    expect(html).toContain(
      `<meta property="og:title" content="${PREVIEW_TITLE}">`,
    );
    expect(html).toContain(
      `<meta property="og:description" content="${PREVIEW_DESCRIPTION}">`,
    );
    expect(html).toContain('<meta property="og:type" content="website">');
    expect(html).toContain('<meta property="og:locale" content="vi_VN">');
    expect(html).toContain(`<meta property="og:url" content="${pageUrl}">`);
    expect(html).toContain(`<meta property="og:image" content="${imageUrl}">`);
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta property="og:image:height" content="630">');
    expect(html).toContain(
      '<meta property="og:image:type" content="image/png">',
    );
    expect(html).toContain(
      `<meta property="og:image:alt" content="${escapedAlt}">`,
    );
    expect(html).toContain(
      '<meta name="twitter:card" content="summary_large_image">',
    );
    expect(html).toContain(
      `<meta name="twitter:title" content="${PREVIEW_TITLE}">`,
    );
    expect(html).toContain(
      `<meta name="twitter:description" content="${PREVIEW_DESCRIPTION}">`,
    );
    expect(html).toContain(
      `<meta name="twitter:image" content="${imageUrl}">`,
    );
    expect(pageUrl.startsWith("http")).toBe(true);
    expect(imageUrl.startsWith("http")).toBe(true);
    expect(html).toContain('content="noindex, nofollow"');
  });

  it("serves the approved preview image under the site path prefix", () => {
    const builtImage = resolve(dist, DEFAULT_SITE_PATH, PREVIEW_IMAGE_FILE);
    const sourceImage = resolve(
      import.meta.dirname,
      "../public",
      PREVIEW_IMAGE_FILE,
    );
    expect(existsSync(builtImage)).toBe(true);
    expect(existsSync(resolve(dist, PREVIEW_IMAGE_FILE))).toBe(false);

    const built = readFileSync(builtImage);
    const source = readFileSync(sourceImage);
    expect(createHash("sha256").update(built).digest("hex")).toBe(
      createHash("sha256").update(source).digest("hex"),
    );
    expect(built.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(
      true,
    );
    expect(built.readUInt32BE(16)).toBe(1200);
    expect(built.readUInt32BE(20)).toBe(630);

    const html = readFileSync(pagePath, "utf8");
    expect(html).toContain(`/${DEFAULT_SITE_PATH}/${PREVIEW_IMAGE_FILE}`);
  });

  it("lets verified preview crawlers fetch any path without listing the site path", () => {
    const robots = readFileSync(resolve(dist, "robots.txt"), "utf8");
    expect(robots).toBe(renderRobotsTxt());
    expect(robots).toContain("User-agent: *\nDisallow: /");
    expect(robots).not.toContain(DEFAULT_SITE_PATH);
    for (const token of PREVIEW_CRAWLER_TOKENS) {
      expect(robots).toContain(`User-agent: ${token}\nAllow: /`);
    }
    const headers = readFileSync(resolve(dist, "_headers"), "utf8");
    expect(headers).toContain("X-Robots-Tag: noindex, nofollow");
    expect(existsSync(resolve(dist, "404.html"))).toBe(true);
    expect(existsSync(resolve(dist, "index.html"))).toBe(false);
  });
});

