import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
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
});
