import { describe, expect, it } from "vitest";
import {
  shouldAutoplayDemo,
  shouldLoadDemo,
} from "../src/lib/demo-playback";
import { DEMO_POSTER_FILE, DEMO_VIDEO_FILE } from "../src/lib/demo-media";

describe("demo playback policy", () => {
  it("autoplays only when the demo is in view, motion is allowed, and the user has not paused", () => {
    expect(
      shouldAutoplayDemo({
        reduceMotion: false,
        userPaused: false,
        inView: true,
      }),
    ).toBe(true);
    expect(
      shouldAutoplayDemo({
        reduceMotion: true,
        userPaused: false,
        inView: true,
      }),
    ).toBe(false);
    expect(
      shouldAutoplayDemo({
        reduceMotion: false,
        userPaused: true,
        inView: true,
      }),
    ).toBe(false);
    expect(
      shouldAutoplayDemo({
        reduceMotion: false,
        userPaused: false,
        inView: false,
      }),
    ).toBe(false);
  });

  it("loads the demo media only after the section is in view", () => {
    expect(shouldLoadDemo(false)).toBe(false);
    expect(shouldLoadDemo(true)).toBe(true);
  });

  it("keeps stable public filenames for the demo assets", () => {
    expect(DEMO_VIDEO_FILE).toBe("practice-hub-demo-30s.mp4");
    expect(DEMO_POSTER_FILE).toBe("practice-hub-demo-poster.jpg");
  });
});
