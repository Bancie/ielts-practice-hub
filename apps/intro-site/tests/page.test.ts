import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_POSTER_FILE, DEMO_VIDEO_FILE } from "../src/lib/demo-media";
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

function mp4DurationSeconds(buffer: Buffer): number {
  const marker = buffer.indexOf(Buffer.from("mvhd"));
  if (marker < 0) {
    throw new Error("MP4 mvhd atom not found");
  }
  const version = buffer[marker + 4];
  if (version === 1) {
    const timescale = buffer.readUInt32BE(marker + 24);
    const duration = Number(buffer.readBigUInt64BE(marker + 28));
    return duration / timescale;
  }
  const timescale = buffer.readUInt32BE(marker + 16);
  const duration = buffer.readUInt32BE(marker + 20);
  return duration / timescale;
}

function jpegSize(buffer: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      break;
    }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("JPEG size marker not found");
}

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
    expect(html).toContain("Xem một buổi luyện đề mẫu");
    expect(html).toContain("Demo ý tưởng");
    expect(html).not.toContain("Khi dùng thật");
    expect(html).not.toContain("khi dùng thật");
    expect(html).toContain('href="#demo"');
    expect(html).toContain("Góp ý giúp mình");
    expect(html).toContain("Mọi người thấy ý này thế nào?");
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

  it("adds a lazy in-page demo video above the feedback section", () => {
    const html = readFileSync(pagePath, "utf8");
    const demoIndex = html.indexOf('id="demo"');
    const feedbackIndex = html.indexOf('id="fb"');
    const walkIndex = html.indexOf('id="walk"');

    expect(walkIndex).toBeGreaterThan(-1);
    expect(demoIndex).toBeGreaterThan(walkIndex);
    expect(feedbackIndex).toBeGreaterThan(demoIndex);
    expect(html).toContain("Xem thử các màn hình");
    expect(html).toContain("Màn hình chính Practice Hub");
    expect(html).toContain('id="demo-video"');
    expect(html).toMatch(/<video\b[^>]*\bmuted\b/);
    expect(html).toMatch(/<video\b[^>]*\bloop\b/);
    expect(html).toMatch(/<video\b[^>]*\bplaysinline\b/);
    expect(html).toMatch(/<video\b[^>]*\bpreload="none"/);
    expect(html).not.toMatch(/<video\b[^>]*\bcontrols\b/);
    expect(html).not.toMatch(/<video\b[^>]*\bautoplay\b/);
    expect(html).toContain(`poster="/${DEFAULT_SITE_PATH}/${DEMO_POSTER_FILE}"`);
    expect(html).toContain(`data-src="/${DEFAULT_SITE_PATH}/${DEMO_VIDEO_FILE}"`);
    const videoTag = html.match(/<video\b[^>]*>/)?.[0] ?? "";
    expect(videoTag).toContain(`data-src="/${DEFAULT_SITE_PATH}/${DEMO_VIDEO_FILE}"`);
    expect(videoTag).not.toMatch(/(?:^|\s)src="/);
    expect(html).toContain('id="demo-toggle"');
    expect(html).toContain('aria-label="Phát video demo"');
    expect(html).toContain('width="1920"');
    expect(html).toContain('height="1080"');
  });

  it("serves the demo video and poster under the site path prefix", () => {
    const builtVideo = resolve(dist, DEFAULT_SITE_PATH, DEMO_VIDEO_FILE);
    const builtPoster = resolve(dist, DEFAULT_SITE_PATH, DEMO_POSTER_FILE);
    const sourceVideo = resolve(import.meta.dirname, "../public", DEMO_VIDEO_FILE);
    const sourcePoster = resolve(
      import.meta.dirname,
      "../public",
      DEMO_POSTER_FILE,
    );

    expect(existsSync(builtVideo)).toBe(true);
    expect(existsSync(builtPoster)).toBe(true);
    expect(existsSync(resolve(dist, DEMO_VIDEO_FILE))).toBe(false);
    expect(existsSync(resolve(dist, DEMO_POSTER_FILE))).toBe(false);
    expect(existsSync(resolve(dist, DEFAULT_SITE_PATH, "practice-hub-demo.mp4"))).toBe(
      false,
    );
    expect(
      existsSync(resolve(import.meta.dirname, "../public", "practice-hub-demo.mp4")),
    ).toBe(false);

    const video = readFileSync(builtVideo);
    const poster = readFileSync(builtPoster);
    expect(createHash("sha256").update(video).digest("hex")).toBe(
      createHash("sha256").update(readFileSync(sourceVideo)).digest("hex"),
    );
    expect(createHash("sha256").update(poster).digest("hex")).toBe(
      createHash("sha256").update(readFileSync(sourcePoster)).digest("hex"),
    );
    expect(video.subarray(4, 8).toString("ascii")).toBe("ftyp");
    expect(mp4DurationSeconds(video)).toBeGreaterThan(29.5);
    expect(mp4DurationSeconds(video)).toBeLessThan(30.5);
    expect(poster.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(
      true,
    );
    expect(jpegSize(poster)).toEqual({ width: 1920, height: 1080 });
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

