import {
  defineRailway,
  github,
  group,
  preserve,
  project,
  service,
} from "railway/iac";

export default defineRailway(() => {
  const api = service("api", {
    source: github("Bancie/ielts-practice-hub", {
      branch: "main",
      rootDirectory: "apps/api",
    }),
    build: {
      builder: "RAILPACK",
      watchPatterns: ["apps/api/**"],
    },
    start:
      "uv run uvicorn ielts_api.main:app --host 0.0.0.0 --port ${PORT:-8000}",
    preDeploy:
      "uv run alembic upgrade head && uv run python -m ielts_api.seed",
    healthcheck: "/health",
    healthcheckTimeout: 300,
    env: {
      DATABASE_URL: preserve(),
      AUTH_SECRET: preserve(),
      AUTH_PASSWORD_HASH: preserve(),
      AUTH_TOKEN_EXPIRE_MINUTES: "720",
      GOOGLE_CLIENT_ID: preserve(),
      ALLOWED_EMAILS: preserve(),
      BOT_API_TOKEN: preserve(),
      CORS_ORIGINS: preserve(),
      AWS_ACCESS_KEY_ID: preserve(),
      AWS_SECRET_ACCESS_KEY: preserve(),
      AWS_ENDPOINT_URL_S3: preserve(),
      AWS_REGION: preserve(),
      NEON_STORAGE_BUCKET: preserve(),
      TOGGL_API_TOKEN: preserve(),
      TOGGL_ORGANIZATION_ID: preserve(),
      TOGGL_WORKSPACE_ID: preserve(),
      TOGGL_PROJECT_ID: preserve(),
      LINEAR_API_KEY: preserve(),
      LINEAR_PROJECT_ID: preserve(),
      LINEAR_TEAM_ID: preserve(),
      WEB_APP_URL: preserve(),
      RAILPACK_PYTHON_VERSION: "3.12",
    },
  });

  const web = service("web", {
    source: github("Bancie/ielts-practice-hub", {
      branch: "main",
      rootDirectory: "apps/web",
    }),
    build: {
      builder: "RAILPACK",
      watchPatterns: ["apps/web/**"],
    },
    healthcheck: "/health",
    healthcheckTimeout: 300,
    env: {
      VITE_API_BASE_URL: preserve(),
      RAILPACK_NODE_VERSION: "22",
      RAILPACK_SPA_OUTPUT_DIR: "dist",
    },
  });

  return project("ielts-practice-hub", {
    variables: { ignore: ["RAILWAY_*"] },
    resources: [group("Phase 1", [api, web])],
  });
});
