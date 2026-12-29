export const DEFAULT_SITE_PATH = "B78UXLHI8lrY6SpMfKcWNwJ4";

const SITE_PATH_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export function normalizeSitePath(value: string | undefined | null): string {
  const trimmed = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) {
    return DEFAULT_SITE_PATH;
  }
  if (!SITE_PATH_PATTERN.test(trimmed)) {
    throw new Error(
      "INTRO_SITE_PATH must be 16-64 characters of letters, numbers, _ or -.",
    );
  }
  return trimmed;
}

export function resolveSitePath(
  envValue: string | undefined | null = typeof process !== "undefined"
    ? process.env.INTRO_SITE_PATH
    : undefined,
): string {
  return normalizeSitePath(envValue);
}
