# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Commands

```bash
bun install          # Install dependencies
bun run dev          # Start dev server (localhost:4321)
bun run build        # Production build
bun run preview      # Preview production build
bun run db:push      # Sync schema changes to SQLite (no migrations)
bun test             # Run the test suite
bun run check        # Type-check and verify client boundaries
bun run lint         # Oxlint for code, ESLint for .astro templates
bun run fmt:check    # Oxfmt check for non-Astro files
```

Tests run with `bun test` (files in `test/`). Linting is split: Oxlint for code, ESLint for `.astro` templates; Oxfmt formats non-Astro files.

## Architecture

**Astro SSR + React islands.** Astro handles routing, SSR, and static components. React islands (`src/islands/`) provide client-side interactivity and are hydrated with `client:load` or `client:visible`. Astro components (`src/components/`) ship zero JS.

**Rendering model:** All pages are server-rendered (`output: "server"` in astro.config.mjs). The `@astrojs/node` adapter runs standalone. Pages are in `src/pages/`, API routes in `src/pages/api/`.

**Auth flow:** Better Auth handles email/password auth. Middleware (`src/middleware.ts`) resolves the session on every request and sets `Astro.locals.user` (typed in `src/env.d.ts`). API routes check `locals.user` for auth guards.

**Database:** SQLite via bun:sqlite with Drizzle ORM. DB file is `data/prepped.db`. Schema uses `drizzle-kit push` (not migrations). Ingredients and steps are stored as JSON columns (`text` with `mode: "json"`) typed as `Ingredient[]` and `Step[]`.

**Image pipeline:** Sharp converts uploads to WebP in two sizes (1600px full, 400px thumb). Stored in `data/uploads/{recipes,cook-logs}/`. Served via catch-all route `src/pages/api/uploads/[...path].ts`.

**AI features:** Vercel AI SDK with OpenRouter (`@ai-sdk/openai`). Used for recipe import (URL scraping + AI extraction), text-to-recipe parsing, and per-recipe chat. Model chain (primary + fallback) is configured in `src/lib/ai.ts`.

**i18n:** Static string map in `src/lib/i18n.ts` — English, Dutch, and Finnish. Each user picks a language in their profile (`users.locale`); `PUBLIC_UI_LOCALE` is the default for logged-out users and new accounts. `t("key")` resolves the active request/client locale; use `getLocale()` when a raw locale code is needed.

**Validation:** Zod schemas in `src/lib/validation.ts` validate all API input (recipes, cook logs, collections).

## Key Conventions

- Path alias `@/*` maps to `./src/*`
- Shadcn UI (new-york style) components live in `src/components/ui/` — add new ones via `bunx shadcn@latest add <component>`
- Tailwind CSS v4 using the Vite plugin (not PostCSS) — theme tokens defined in `src/styles/globals.css` with `@theme inline`
- Database is synchronous (bun:sqlite) — no async needed for queries
- Slugs are auto-generated from titles; duplicates get a timestamp suffix
- Linting/formatting: **Oxlint + Oxfmt** handle TS/TSX/JS/CSS; **ESLint + eslint-plugin-astro** handles `.astro` only. Oxlint/Oxfmt must ignore `*.astro`.
