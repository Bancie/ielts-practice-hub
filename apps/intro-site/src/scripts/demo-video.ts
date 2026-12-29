import { shouldAutoplayDemo, shouldLoadDemo } from "../lib/demo-playback";

const video = document.querySelector<HTMLVideoElement>("#demo-video");
const toggle = document.querySelector<HTMLButtonElement>("#demo-toggle");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function sourceUrl(node: HTMLVideoElement): string {
  return node.dataset.src ?? "";
}

function ensureLoaded(node: HTMLVideoElement) {
  const src = sourceUrl(node);
  if (!src || node.getAttribute("src") === src) {
    return;
  }
  node.src = src;
  node.load();
  node.defaultPlaybackRate = 1;
  node.playbackRate = 1;
}

function setToggleState(playing: boolean) {
  if (!toggle) return;
  toggle.setAttribute("aria-pressed", playing ? "true" : "false");
  toggle.setAttribute(
    "aria-label",
    playing ? "Tạm dừng video demo" : "Phát video demo",
  );
}

async function playVideo(node: HTMLVideoElement) {
  ensureLoaded(node);
  node.muted = true;
  node.playbackRate = 1;
  try {
    await node.play();
  } catch {
    setToggleState(false);
  }
}

if (video && toggle) {
  let userPaused = false;
  let inView = false;

  video.muted = true;
  video.defaultMuted = true;
  setToggleState(false);

  video.addEventListener("play", () => setToggleState(true));
  video.addEventListener("pause", () => setToggleState(false));

  toggle.addEventListener("click", () => {
    if (video.paused) {
      userPaused = false;
      void playVideo(video);
      return;
    }
    userPaused = true;
    video.pause();
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        if (!inView) {
          if (!video.paused) {
            video.pause();
          }
          continue;
        }

        if (shouldLoadDemo(inView)) {
          ensureLoaded(video);
        }
        if (
          shouldAutoplayDemo({
            reduceMotion,
            userPaused,
            inView,
          })
        ) {
          void playVideo(video);
        }
      }
    },
    { threshold: [0, 0.35, 0.6] },
  );

  observer.observe(video);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (!video.paused) {
        video.pause();
      }
      return;
    }
    if (
      shouldAutoplayDemo({
        reduceMotion,
        userPaused,
        inView,
      })
    ) {
      void playVideo(video);
    }
  });
}
