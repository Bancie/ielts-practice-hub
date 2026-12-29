import { describe, expect, it } from "vitest";
import {
  DEFAULT_SITE_ORIGIN,
  absoluteSiteUrl,
  normalizeSiteOrigin,
} from "../src/lib/site-origin";

describe("INTRO_SITE_ORIGIN", () => {
  it("falls back to the local Pages preview origin when unset", () => {
    expect(normalizeSiteOrigin(undefined)).toBe(DEFAULT_SITE_ORIGIN);
    expect(normalizeSiteOrigin("")).toBe(DEFAULT_SITE_ORIGIN);
    expect(normalizeSiteOrigin("   ")).toBe(DEFAULT_SITE_ORIGIN);
  });

  it("keeps a valid origin and strips a trailing slash", () => {
    expect(normalizeSiteOrigin("https://intro.example")).toBe(
      "https://intro.example",
    );
    expect(normalizeSiteOrigin("https://intro.example/")).toBe(
      "https://intro.example",
    );
    expect(normalizeSiteOrigin("http://127.0.0.1:8788")).toBe(
      "http://127.0.0.1:8788",
    );
  });

  it("rejects origins that include a path, credentials, or a non-http scheme", () => {
    expect(() => normalizeSiteOrigin("intro.example")).toThrow(/absolute/);
    expect(() => normalizeSiteOrigin("https://intro.example/preview")).toThrow(
      /origin only/,
    );
    expect(() => normalizeSiteOrigin("ftp://intro.example")).toThrow(/http/);
    expect(() =>
      normalizeSiteOrigin("https://user:pass@intro.example"),
    ).toThrow(/credentials/);
  });

  it("builds absolute page and image URLs from origin plus path", () => {
    expect(absoluteSiteUrl("https://intro.example", "abc123_def456-xyz")).toBe(
      "https://intro.example/abc123_def456-xyz/",
    );
    expect(
      absoluteSiteUrl("https://intro.example", "abc123_def456-xyz", "og-image.png"),
    ).toBe("https://intro.example/abc123_def456-xyz/og-image.png");
  });
});
