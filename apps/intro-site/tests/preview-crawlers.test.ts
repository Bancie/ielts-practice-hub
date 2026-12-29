import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PREVIEW_CRAWLER_TOKENS,
  renderRobotsTxt,
} from "../src/lib/preview-crawlers";
import { DEFAULT_SITE_PATH } from "../src/lib/site-path";

const publicRobots = readFileSync(
  resolve(import.meta.dirname, "../public/robots.txt"),
  "utf8",
);

describe("preview crawler robots rules", () => {
  it("allows verified chat preview crawlers and keeps * disallowed", () => {
    const robots = renderRobotsTxt();
    expect(publicRobots).toBe(robots);
    expect(robots).toContain("User-agent: *\nDisallow: /");
    expect(robots).not.toContain(DEFAULT_SITE_PATH);
    expect(robots).not.toMatch(/Zalo/i);
    expect(robots).not.toMatch(/Telegram/i);

    for (const token of PREVIEW_CRAWLER_TOKENS) {
      expect(robots).toContain(`User-agent: ${token}\nAllow: /`);
    }
  });
});
