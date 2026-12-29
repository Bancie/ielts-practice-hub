# Practice Hub intro site

Vietnamese landing page for the Practice Hub idea sketch. It is a standalone Astro static site with a Cloudflare Pages Function that stores feedback in D1.

This app is independent from `apps/web` and `apps/api`. It is not deployed by the existing Railway services.

## Local default path

The landing page is served at an unguessable path, not at `/`.

Local default path:

```text
/B78UXLHI8lrY6SpMfKcWNwJ4/
```

This repository is public, so treat the default path as a local convenience only. For a real deploy, generate a new path and pass it at build time:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(18))"
INTRO_SITE_PATH='your-new-path' npm run build
```

`INTRO_SITE_PATH` is optional. If it is unset, the build uses the local default above. Use 16-64 characters from `A-Z`, `a-z`, `0-9`, `_`, or `-`.

If you change the path, also set the same `INTRO_SITE_PATH` value in the Cloudflare Pages environment so the Function and middleware accept that prefix.

## Run locally

```bash
cd apps/intro-site
npm ci
npm test
npm run build
npx wrangler d1 migrations apply practice-hub-intro-feedback --local
npx wrangler pages dev dist --d1 DB
```

Then open `http://127.0.0.1:8788/B78UXLHI8lrY6SpMfKcWNwJ4/`.

`/` and unknown paths return a generic 404. Search engines are blocked with `noindex, nofollow` and `X-Robots-Tag`.

## Feedback form

The form posts to `/<path>/api/feedback`. Only `POST` is accepted. There is no public endpoint to read, list, or export feedback.

Read stored rows privately with Wrangler or the Cloudflare dashboard after the D1 database exists:

```bash
npx wrangler d1 execute practice-hub-intro-feedback --local --command "SELECT id, idea_rating, try_intent, concern, email, created_at FROM feedback ORDER BY created_at DESC"
```

For a remote database, drop `--local` after you have created it.

## Deploy later on Cloudflare Pages

Do not create Cloudflare resources from this repository change. When you are ready:

1. Create a D1 database, for example `practice-hub-intro-feedback`.
2. Put the real database id in `wrangler.toml` in place of `00000000-0000-0000-0000-000000000000`.
3. Apply migrations: `npx wrangler d1 migrations apply practice-hub-intro-feedback --remote`.
4. Create a Cloudflare Pages project with:
   - Root directory: `apps/intro-site`
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output directory: `dist`
5. Bind D1 as `DB`.
6. Set a new `INTRO_SITE_PATH` for the production build and the Pages environment.
7. Do not add a sitemap. Keep `robots.txt` as `Disallow: /` without writing the secret path.

No secrets are required to install, build, or test locally.
