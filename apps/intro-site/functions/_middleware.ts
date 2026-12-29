import { DEFAULT_SITE_PATH, normalizeSitePath } from "../src/lib/site-path";
import { maybeServeByteRange } from "./_lib/media-range";

type Env = {
  INTRO_SITE_PATH?: string;
};

function sitePath(env: Env): string {
  try {
    return normalizeSitePath(env.INTRO_SITE_PATH ?? DEFAULT_SITE_PATH);
  } catch {
    return DEFAULT_SITE_PATH;
  }
}

function withRobots(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function notFound(): Response {
  return withRobots(
    new Response("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    }),
  );
}

const PUBLIC_ROOT_FILES = new Set(["/favicon.ico", "/favicon.svg", "/robots.txt"]);

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const prefix = `/${sitePath(context.env)}`;
  const path = url.pathname;

  if (PUBLIC_ROOT_FILES.has(path)) {
    return withRobots(await context.next());
  }

  if (path !== prefix && !path.startsWith(`${prefix}/`)) {
    return notFound();
  }

  const response = await context.next();
  if (path.endsWith(".mp4")) {
    return withRobots(await maybeServeByteRange(context.request, response));
  }
  return withRobots(response);
};
