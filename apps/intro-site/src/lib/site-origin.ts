export const DEFAULT_SITE_ORIGIN = "http://127.0.0.1:8788";

export function normalizeSiteOrigin(value: string | undefined | null): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    return DEFAULT_SITE_ORIGIN;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "INTRO_SITE_ORIGIN must be an absolute http(s) origin, such as https://intro.example.",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("INTRO_SITE_ORIGIN must use http or https.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("INTRO_SITE_ORIGIN must not include credentials.");
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(
      "INTRO_SITE_ORIGIN must be an origin only, without a path, query, or hash.",
    );
  }

  return parsed.origin;
}

export function resolveSiteOrigin(
  envValue: string | undefined | null = typeof process !== "undefined"
    ? process.env.INTRO_SITE_ORIGIN
    : undefined,
): string {
  return normalizeSiteOrigin(envValue);
}

export function absoluteSiteUrl(
  origin: string,
  sitePath: string,
  asset = "",
): string {
  const base = `${origin.replace(/\/+$/, "")}/${sitePath.replace(/^\/+|\/+$/g, "")}/`;
  const suffix = asset.replace(/^\/+/, "");
  return suffix ? `${base}${suffix}` : base;
}
