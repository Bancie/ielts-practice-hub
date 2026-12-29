import { describe, expect, it, vi } from "vitest";
import {
  handleFeedbackRequest,
  type FeedbackEnv,
} from "../functions/_lib/feedback";
import { DEFAULT_SITE_PATH } from "../src/lib/site-path";

type StoredRow = {
  id: string;
  idea_rating: string;
  try_intent: string;
  concern: string | null;
  email: string | null;
  created_at: string;
};

function createDb(options?: { fail?: boolean }) {
  const rows: StoredRow[] = [];
  const db = {
    rows,
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          return {
            async run() {
              if (options?.fail) {
                throw new Error("d1 unavailable");
              }
              if (!sql.includes("INSERT INTO feedback")) {
                throw new Error("unexpected sql");
              }
              rows.push({
                id: String(values[0]),
                idea_rating: String(values[1]),
                try_intent: String(values[2]),
                concern: (values[3] as string | null) ?? null,
                email: (values[4] as string | null) ?? null,
                created_at: String(values[5]),
              });
              return { success: true };
            },
          };
        },
      };
    },
  };
  return db;
}

function envWith(db: ReturnType<typeof createDb>): FeedbackEnv {
  return {
    DB: db as unknown as FeedbackEnv["DB"],
    INTRO_SITE_PATH: DEFAULT_SITE_PATH,
  };
}

function post(
  body: unknown,
  init?: {
    origin?: string | null;
    contentType?: string;
    path?: string;
    accept?: string;
  },
) {
  const path = init?.path ?? `/${DEFAULT_SITE_PATH}/api/feedback`;
  const headers = new Headers({
    "content-type": init?.contentType ?? "application/json",
  });
  if (init?.accept) {
    headers.set("accept", init.accept);
  }
  if (init?.origin !== null) {
    headers.set("origin", init?.origin ?? "https://intro.example");
  }
  return new Request(`https://intro.example${path}`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function formBody(fields: Record<string, string>) {
  return new URLSearchParams(fields).toString();
}

const validBody = {
  idea: "great",
  intent: "yes",
  concern: "Mình hơi băn khoăn phần chấm bài.",
  email: "ban@example.com",
  company: "",
};

describe("feedback Pages Function", () => {
  it("stores a valid submission in D1", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post(validBody),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0]).toMatchObject({
      idea_rating: "great",
      try_intent: "yes",
      concern: "Mình hơi băn khoăn phần chấm bài.",
      email: "ban@example.com",
    });
  });

  it("rejects a submission missing a required choice", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post({ ...validBody, idea: "" }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(400);
    expect(db.rows).toHaveLength(0);
  });

  it("rejects an invalid choice", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post({ ...validBody, intent: "maybe" }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(400);
    expect(db.rows).toHaveLength(0);
  });

  it("rejects an invalid email", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post({ ...validBody, email: "not-an-email" }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(400);
    expect(db.rows).toHaveLength(0);
  });

  it("rejects a concern longer than 1000 characters", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post({ ...validBody, concern: "a".repeat(1001) }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(400);
    expect(db.rows).toHaveLength(0);
  });

  it("accepts a honeypot hit without storing the row", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post({ ...validBody, company: "spam-bot" }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(db.rows).toHaveLength(0);
  });

  it("rejects GET and other methods with 405", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      new Request(
        `https://intro.example/${DEFAULT_SITE_PATH}/api/feedback`,
        { method: "GET" },
      ),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(db.rows).toHaveLength(0);
  });

  it("returns 500 when D1 fails to save", async () => {
    const db = createDb({ fail: true });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handleFeedbackRequest(
      post(validBody),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(500);
    expect(db.rows).toHaveLength(0);
    expect(consoleError).toHaveBeenCalled();
    const logged = consoleError.mock.calls.flat().join(" ");
    expect(logged).not.toContain("ban@example.com");
    expect(logged).not.toContain("băn khoăn");
    consoleError.mockRestore();
  });

  it("rejects a cross-origin POST", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post(validBody, { origin: "https://evil.example" }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(403);
    expect(db.rows).toHaveLength(0);
  });

  it("returns 404 when the site path does not match", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post(validBody, { path: "/not-the-secret/api/feedback" }),
      envWith(db),
      "not-the-secret",
    );

    expect(response.status).toBe(404);
    expect(db.rows).toHaveLength(0);
  });

  it("returns Vietnamese HTML after a successful form POST", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post(formBody(validBody), {
        contentType: "application/x-www-form-urlencoded",
        accept: "text/html",
      }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await response.text();
    expect(html).toContain("Cảm ơn bạn đã góp ý. Mình đã nhận được rồi.");
    expect(html).toContain(`href="/${DEFAULT_SITE_PATH}/"`);
    expect(html).not.toContain('{"ok":true}');
    expect(db.rows).toHaveLength(1);
  });

  it("returns Vietnamese HTML when a form POST is missing a choice", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post(formBody({ ...validBody, idea: "" }), {
        contentType: "application/x-www-form-urlencoded",
        accept: "text/html",
      }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("Bạn chọn giúp mình hai câu bắt buộc nhé.");
    expect(html).toContain(`href="/${DEFAULT_SITE_PATH}/"`);
    expect(db.rows).toHaveLength(0);
  });

  it("returns Vietnamese HTML after a multipart form POST", async () => {
    const db = createDb();
    const form = new FormData();
    for (const [key, value] of Object.entries(validBody)) {
      form.set(key, value);
    }
    const response = await handleFeedbackRequest(
      new Request(`https://intro.example/${DEFAULT_SITE_PATH}/api/feedback`, {
        method: "POST",
        headers: {
          origin: "https://intro.example",
          accept: "text/html",
        },
        body: form,
      }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain("Cảm ơn bạn đã góp ý. Mình đã nhận được rồi.");
    expect(db.rows).toHaveLength(1);
  });

  it("keeps JSON for fetch clients that send application/json", async () => {
    const db = createDb();
    const response = await handleFeedbackRequest(
      post(validBody, { accept: "text/html" }),
      envWith(db),
      DEFAULT_SITE_PATH,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});
