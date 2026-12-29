import { DEFAULT_SITE_PATH, normalizeSitePath } from "../../src/lib/site-path";

export const IDEA_VALUES = ["great", "ok", "unclear"] as const;
export const INTENT_VALUES = ["yes", "later", "no"] as const;
export const MAX_CONCERN_LENGTH = 1000;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_BODY_BYTES = 8192;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROBOTS_HEADER = "noindex, nofollow";

const HTML_MESSAGES: Record<string, string> = {
  missing_choice: "Bạn chọn giúp mình hai câu bắt buộc nhé.",
  invalid_choice: "Lựa chọn chưa hợp lệ. Bạn chọn lại giúp mình nhé.",
  invalid_concern: "Phần băn khoăn chưa hợp lệ.",
  concern_too_long: "Phần băn khoăn tối đa 1000 ký tự.",
  invalid_email: "Email chưa đúng định dạng.",
  invalid_payload: "Chưa gửi được. Bạn thử lại giúp mình nhé.",
  too_large: "Nội dung gửi quá dài. Bạn rút ngắn rồi thử lại nhé.",
  store_failed: "Chưa gửi được. Bạn thử lại giúp mình nhé.",
  forbidden: "Chưa gửi được. Bạn thử lại giúp mình nhé.",
  not_found: "Không tìm thấy trang.",
  method_not_allowed: "Chỉ nhận góp ý bằng cách gửi form.",
};

export type IdeaValue = (typeof IDEA_VALUES)[number];
export type IntentValue = (typeof INTENT_VALUES)[number];

export type FeedbackDatabase = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
    };
  };
};

export type FeedbackEnv = {
  DB: FeedbackDatabase;
  INTRO_SITE_PATH?: string;
};

export type FeedbackInput = {
  idea: IdeaValue;
  intent: IntentValue;
  concern: string | null;
  email: string | null;
};

type JsonResult = { ok: true } | { ok: false; error: string };

function wantsHtml(request: Request): boolean {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return false;
  }
  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data")
  ) {
    return true;
  }
  return (request.headers.get("accept") ?? "").includes("text/html");
}

function htmlPage(options: {
  title: string;
  message: string;
  sitePath: string;
  status: number;
  extra?: HeadersInit;
}) {
  const headers = new Headers(options.extra);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("X-Robots-Tag", ROBOTS_HEADER);
  headers.set("Cache-Control", "no-store");
  const body = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>${options.title}</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center;
        font-family: sans-serif; background: #faf9f6; color: #18181b; }
      main { max-width: 36rem; padding: 24px; text-align: center; }
      a { color: #2563eb; }
    </style>
  </head>
  <body>
    <main>
      <h1>${options.title}</h1>
      <p>${options.message}</p>
      <p><a href="/${options.sitePath}/">Quay lại trang giới thiệu</a></p>
    </main>
  </body>
</html>`;
  return new Response(body, { status: options.status, headers });
}

function respond(
  request: Request,
  sitePath: string,
  body: JsonResult,
  status: number,
  extra?: HeadersInit,
) {
  if (!wantsHtml(request)) {
    const headers = new Headers(extra);
    headers.set("content-type", "application/json; charset=utf-8");
    headers.set("X-Robots-Tag", ROBOTS_HEADER);
    headers.set("Cache-Control", "no-store");
    return new Response(JSON.stringify(body), { status, headers });
  }

  const error = body.ok ? "" : body.error;
  return htmlPage({
    title: body.ok ? "Đã gửi góp ý" : "Chưa gửi được góp ý",
    message: body.ok
      ? "Cảm ơn bạn đã góp ý. Mình đã nhận được rồi."
      : (HTML_MESSAGES[error] ?? HTML_MESSAGES.invalid_payload),
    sitePath,
    status,
    extra,
  });
}

function expectedSitePath(env: FeedbackEnv): string {
  try {
    return normalizeSitePath(env.INTRO_SITE_PATH ?? DEFAULT_SITE_PATH);
  } catch {
    return DEFAULT_SITE_PATH;
  }
}

function isSameOrigin(request: Request): boolean {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("origin");
  if (origin) {
    return origin === requestOrigin;
  }
  const referer = request.headers.get("referer");
  if (!referer) {
    return false;
  }
  try {
    return new URL(referer).origin === requestOrigin;
  } catch {
    return false;
  }
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  return value.trim();
}

function parsePayload(raw: unknown):
  | { honeypot: true }
  | { honeypot: false; data: FeedbackInput }
  | { error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "invalid_payload" };
  }

  const payload = raw as Record<string, unknown>;
  const honeypot = payload.company;
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    return { honeypot: true };
  }
  if (honeypot != null && typeof honeypot !== "string") {
    return { error: "invalid_payload" };
  }

  const idea = asTrimmedString(payload.idea);
  const intent = asTrimmedString(payload.intent);
  if (!idea || !intent) {
    return { error: "missing_choice" };
  }
  if (!IDEA_VALUES.includes(idea as IdeaValue)) {
    return { error: "invalid_choice" };
  }
  if (!INTENT_VALUES.includes(intent as IntentValue)) {
    return { error: "invalid_choice" };
  }

  let concern: string | null = null;
  if (payload.concern != null && payload.concern !== "") {
    if (typeof payload.concern !== "string") {
      return { error: "invalid_concern" };
    }
    const trimmed = payload.concern.trim();
    if (trimmed.length > MAX_CONCERN_LENGTH) {
      return { error: "concern_too_long" };
    }
    concern = trimmed === "" ? null : trimmed;
  }

  let email: string | null = null;
  if (payload.email != null && payload.email !== "") {
    if (typeof payload.email !== "string") {
      return { error: "invalid_email" };
    }
    const trimmed = payload.email.trim();
    if (trimmed.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(trimmed)) {
      return { error: "invalid_email" };
    }
    email = trimmed;
  }

  return {
    honeypot: false,
    data: {
      idea: idea as IdeaValue,
      intent: intent as IntentValue,
      concern,
      email,
    },
  };
}

async function readBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_BODY_BYTES) {
    throw new Error("too_large");
  }
  if (contentType.includes("application/json")) {
    return JSON.parse(new TextDecoder().decode(buffer)) as unknown;
  }
  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data")
  ) {
    const formRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: buffer,
    });
    const form = await formRequest.formData();
    const payload: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value !== "string") {
        throw new Error("unsupported_type");
      }
      payload[key] = value;
    }
    return payload;
  }
  throw new Error("unsupported_type");
}

export async function handleFeedbackRequest(
  request: Request,
  env: FeedbackEnv,
  siteParam: string,
): Promise<Response> {
  const sitePath = expectedSitePath(env);
  if (siteParam !== sitePath) {
    return respond(request, sitePath, { ok: false, error: "not_found" }, 404);
  }

  if (request.method !== "POST") {
    return respond(
      request,
      sitePath,
      { ok: false, error: "method_not_allowed" },
      405,
      { Allow: "POST" },
    );
  }

  if (!isSameOrigin(request)) {
    return respond(request, sitePath, { ok: false, error: "forbidden" }, 403);
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
    return respond(request, sitePath, { ok: false, error: "too_large" }, 413);
  }

  let raw: unknown;
  try {
    raw = await readBody(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "too_large") {
      return respond(request, sitePath, { ok: false, error: "too_large" }, 413);
    }
    return respond(request, sitePath, { ok: false, error: "invalid_payload" }, 400);
  }

  const parsed = parsePayload(raw);
  if ("error" in parsed) {
    return respond(request, sitePath, { ok: false, error: parsed.error }, 400);
  }
  if (parsed.honeypot) {
    return respond(request, sitePath, { ok: true }, 200);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO feedback (id, idea_rating, try_intent, concern, email, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        parsed.data.idea,
        parsed.data.intent,
        parsed.data.concern,
        parsed.data.email,
        new Date().toISOString(),
      )
      .run();
  } catch {
    console.error("feedback_store_failed");
    return respond(request, sitePath, { ok: false, error: "store_failed" }, 500);
  }

  return respond(request, sitePath, { ok: true }, 200);
}
