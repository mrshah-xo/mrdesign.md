<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png" />
  <img src="assets/logo-light.png" alt="MrDesign.md" width="720" />
</picture>

### Your logo is all the brand you need. Let the design system prove it.

**Upload a logo → get a verified color palette, typography, component tokens and a
`DESIGN.md` your AI editor actually obeys. No blank canvas, no purple-gradient AI slop.**

<a href="https://ltd-xo.vercel.app"><img src="assets/live-link.svg" align="absmiddle" alt="Open the live app at ltd-xo.vercel.app" /></a>

<br />

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat&logo=prisma&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-tooling-FBF0DF?style=flat&logo=bun&logoColor=000)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat&logo=vercel&logoColor=white)
![PRs welcome](https://img.shields.io/badge/PRs-welcome-3fb950?style=flat)
![License](https://img.shields.io/github/license/mrshah-xo/mrdesign.md?style=flat&logo=github&color=383838)

[Why](#why-mrdesignmd) · [Demo](#demo) · [The AI-agent hook](#the-thing-your-ai-editor-is-missing) · [Screenshots](#screenshots) · [Pipeline](#pipeline) · [Getting started](#getting-started) · [CLI](#cli) · [Deployment](#deployment) · [API](#api) · [Troubleshooting](#troubleshooting)

<br />

<img src="docs/screenshots/2026-12/design-preview.png" alt="MrDesign.md live preview — a generated design system applied to real hero, buttons and token rows" width="920" />

</div>

---

## Why MrDesign.md

Most design systems begin with a blank page and a guess at a color palette. MrDesign.md begins with the one asset a brand already has — its logo — and works outward from it:

1. The logo is analyzed for its color signature, style and mood.
2. You describe the product's audience, platform and trust requirements.
3. The system researches the audience's domain and trust psychology. You review and approve the findings before anything is generated.
4. A fit report scores how well the logo suits that domain and suggests changes if it does not.
5. A color-theory palette, typography and component tokens are generated and shown in a live preview.
6. Everything is exported as a portable package — including a `DESIGN.md` that drops straight into your editor.

**What makes it different**

- **Analysis you can verify.** Pixel-level palette extraction is combined with VLM naming of colors, style tags, mood and trust signals — every claim is traceable to the pixels.
- **Research with a review gate.** Generation never starts until you approve the research. Edit any section inline before approving.
- **Logo fit report.** A match score, detected issues and suggestions — plus a ready-to-paste image-tool prompt for upgrading a logo that clashes with the domain.
- **Live preview with style directions.** The generated tokens drive real components (hero, buttons, badges, forms) in light and dark variants, with optional style features like Liquid Glass, ambient finishes and cursor packs.
- **Template library.** 84 prebuilt DESIGN.md systems from real brands, organized by category and "best for" (SaaS, e-commerce, user-focused products) — drop in a logo and the library scores every system against its palette so you start from a proven design instead of a blank canvas. Every file is a byte-exact mirror of [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) with a provenance comment + `X-Template-Source` headers any AI agent can trace, shown next to the brand's official logo mark.
- **A built-in product tour.** First visit opens a two-page welcome guide — announcement plus a looping product demo — so nobody has to read docs to start. Replayable anytime from the footer.
- **Visual and spec editing.** Adjust tokens in a visual editor or edit the `DESIGN.md` spec directly — both stay in sync.
- **Bring-your-own-key.** On public deployments every visitor uses their own AI key, stored only in their browser. Strangers never spend your credits.
- **Works without an AI key.** The "Want a prompt?" flows generate a copy-paste prompt block; an external assistant fills it in and you paste the result back.
- **Runs from any agent.** The bundled `mrdesign` CLI drives the whole pipeline from a terminal — paste a logo and a one-liner into any agent and it does the rest (see [CLI](#cli)).

---

## Demo

<div align="center">

<img src="docs/demo/demo.gif" alt="MrDesign.md demo: a logo is dropped in, analyzed for its color signature, researched, previewed live and exported as a design package" width="760" />

<br />

<sub>Logo → verified palette → research you approve → live preview → export, in 12 seconds.
Prefer real pixels? Watch the <a href="docs/demo/walkthrough.mp4">real screen recording of the app</a> (MP4, ~47s)
or <a href="https://ltd-xo.vercel.app">open the live app</a>.</sub>

</div>

---

## The thing your AI editor is missing

Every AI-built interface drifts toward the same look — purple gradients, glow edges, emoji labels — because the model has no brand to obey. MrDesign.md fixes the input, not the output: it writes **`DESIGN.md`**, a spec your agent reads *before* it builds.

```markdown
# LedgerMate — Design System

## Color
| Primary | `#0F766E` Deep Teal | Primary actions, active states |
| Accent  | `#F59E0B` Warm Amber | Balance highlights, paid badges |

## Typography
- Headings: Inter 600/700, -0.02em tracking. H1 2.5rem.
- Money values: tabular numerals, ink on paper, never red.

## Trust patterns
1. Bank-level encryption named in plain words on every money screen.
...
```

- Point Claude Code, Cursor or Codex at the file and every screen it generates inherits the palette, type scale, radius, shadows and voice — on every commit, not just the first prompt.
- `tokens.json` carries the same system in structured form for scripts and CI.
- No key? No problem: the export, the template library and the CLI all work offline, and the "Want a prompt?" flows hand you a paste-ready brief for any external assistant.

---

## Screenshots

Every image ships with smooth rounded edges — no hard-cropped corners anywhere in this README.

| | |
| --- | --- |
| ![Start from a logo — upload, name and describe the project](docs/screenshots/2026-12/landing.png) | ![Logo analysis — color signature, style tags, mood and trust signals](docs/screenshots/2026-12/analysis.png) |
| **Start from a logo** | **Color signature, style tags and mood** |
| ![Research review — audience psychology and trust factors to approve](docs/screenshots/2026-12/research.png) | ![Design system — theme directions and style features](docs/screenshots/2026-12/design.png) |
| **Audience research you approve** | **Theme directions and style features** |
| ![Live preview — generated tokens applied to a real hero, nav and buttons](docs/screenshots/2026-12/design-preview.png) | ![Export — the full brand package with match score and contents](docs/screenshots/2026-12/export.png) |
| **Every token applied to real components** | **Download the full brand package** |
| ![Template library — 84 proven DESIGN.md systems scored against your palette](docs/screenshots/2026-12/templates.png) | ![Skills library — design-engineering skills with live previews](docs/screenshots/2026-12/skills.png) |
| **Start from a proven system** | **Skills the app practices itself** |
| ![Welcome guide — first-visit product tour, page one](docs/screenshots/2026-12/welcome-guide.png) | ![Welcome guide — looping product demo on page two](docs/screenshots/2026-12/welcome-guide-demo.png) |
| **A guided tour on first visit** | **With a looping product demo** |

---

## Pipeline

```mermaid
flowchart LR
    A[Upload logo] --> B[Logo analysis]
    B --> C[Audience profile]
    C --> D[Automatic research]
    D --> E{Review}
    E -- approve --> F[Logo fit report]
    E -- revise --> D
    F --> G[Design system]
    G --> H[Export]
```

| Step | Stage | Description |
| :-: | --- | --- |
| 1 | Upload logo | Pixel-extracted palette and VLM naming (colors, style tags, mood, trust signals) |
| 2 | Logo analysis | Review the color signature and style interpretation |
| 3 | Audience | Category, audience, platform, monetization and trust need, saved to the database |
| 4 | Research review | Automatic web research on the audience's domain and trust psychology; approve before generation |
| 5 | Logo fit report | Match score, issues and suggestions if the logo clashes with the domain |
| 6 | Design system | Tokens (palette scale, typography, radius, shadows, buttons), `DESIGN.md`, live preview, visual and spec editing |
| 7 | Export | Full package as a `.zip` |

### Refine passes (Unslop + Pro UI)

Step 6 adds two one-click design reviews over the finished system, each producing a Before / After / Why changelog that is saved into `DESIGN.md`:

- **Unslop pass** — audits the design for the AI-slop tells (RGB glow edges, gradient hero washes, saturated AI-purple primaries, emoji labels, ALL-CAPS shouting, hype wording like "seamless" or "unleash"), replaces them with brand-derived, quiet choices, and rewrites the preview copy in the brand voice when AI credentials are available. Works keyless — the deterministic rules always apply.
- **Pro UI pass** — applies the professional interaction-craft spec: `-0.02em` display tracking, comfortable body leading, ordered radius scale, soft layered shadows, and a full motion & interaction spec section (easing tokens, duration table, press states, popover origins, reduced-motion policy, tabular numerals).

Both passes are codified from the bundled agent skills (see [Agent skills](#agent-skills)) — unslop by Damir Sokolovsky and the pro-ui craft from Emil Kowalski's design-engineering work.

### What the export contains

```text
<project>-design-package.zip
├── DESIGN.md           Agent-ready design system spec (+ measured WCAG contrast appendix)
├── tokens.json         Structured design tokens
├── metadata.json       Project, audience, research and analysis metadata
├── logo.*              Original logo file
├── brand-sheet.svg     Palette and type samples as SVG
├── tailwind.config.ts  Drop-in Tailwind theme.extend from the tokens
├── shadcn-theme.css    shadcn/ui CSS variables (:root + .dark, HSL triplets)
├── tokens.css          Plain CSS custom properties (light + derived dark)
├── figma-tokens.json   Tokens Studio (Figma) export, light and dark sets
└── a11y-report.md      WCAG 2.1 contrast report for both themes
```

The WCAG appendix measures every critical token pair (body text, buttons, muted text, CTAs) in both the light theme and the deterministic dark derivation, with AA / AAA / large-text verdicts. The same table renders on the public share page.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org/) (App Router), [TypeScript](https://www.typescriptlang.org/) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com/), [shadcn/ui](https://ui.shadcn.com/) |
| Product-tour UI | [Astryx Design UI](https://www.npmjs.com/package/@astryxdesign/core) — `@astryxdesign/core` + `@astryxdesign/theme-neutral` + [@stylexjs/stylex](https://stylexjs.com/) |
| Database | PostgreSQL ([Prisma Postgres](https://www.prisma.io/postgres)) through [Prisma ORM](https://www.prisma.io/orm) |
| AI | [Z.AI Open Platform](https://z.ai/) (GLM models) through a small in-house REST client — VLM logo analysis, LLM design and research, web search |
| Tooling | [Bun](https://bun.sh/) |
| Hosting | [Vercel](https://vercel.com/) |

---

## Getting started

### Prerequisites

- [Bun](https://bun.sh/)
- A PostgreSQL database, such as [Prisma Postgres](https://www.prisma.io/postgres)
- A Z.AI API key (free tier available on the [Z.AI Open Platform](https://z.ai/manage-apikey/apikey-list))

### Run locally

```bash
git clone https://github.com/mrshah-xo/mrdesign.md.git
cd mrdesign.md

cp .env.example .env     # add your Prisma Postgres credentials
bun install
bun run db:push          # sync the schema to the database
bun run dev              # http://localhost:3000
```

Locally you can skip the environment variables by putting your AI credentials in a gitignored `.ai-credentials.json` at the project root:

```json
{ "baseUrl": "https://api.z.ai/api/paas/v4", "apiKey": "..." }
```

The file can also point at a mounted secret — `{ "credentialsFile": "/run/secrets/ai_gateway.json" }` — which is re-read on rotation, so long-running servers pick up fresh tokens without a restart.

> [!TIP]
> No AI key at all? The app still works end-to-end for free: the "Want a prompt?"
> flows on the brief and research steps generate a copy-paste prompt block, an
> external assistant fills it in, and you paste the result back.

---

## CLI

`mrdesign` is a zero-dependency command line that runs the entire pipeline for you — built for AI agents. Paste your logo and a line about your product into any agent (Claude Code, Cursor, Codex, ...), and the agent turns them into a complete design system from the terminal. No browser needed.

### Install

Requires Node 18+. Pick one:

```bash
# the one-liner (no npm needed)
curl -fsSL https://raw.githubusercontent.com/mrshah-xo/mrdesign.md/main/cli/install.sh | sh

# or as an npm package from GitHub Packages (needs any github token with read:packages)
npm config set @mrshah-xo:registry https://npm.pkg.github.com
npm config set //npm.pkg.github.com/:_authToken YOUR_GITHUB_TOKEN
npm install -g @mrshah-xo/mrdesign

# or run it straight from the web without installing
curl -fsSL https://raw.githubusercontent.com/mrshah-xo/mrdesign.md/main/cli/index.js | node - --help

# or from a clone
git clone https://github.com/mrshah-xo/mrdesign.md.git
cd mrdesign.md/cli && npm i -g .
```

### The agent workflow

Tell your agent where the logo is and what the app does. One command drives every stage — upload, logo analysis, audience, research (web), research approval, design generation:

```bash
mrdesign generate --logo ./logo.png --about "LedgerMate - invoicing and expense tracking for solo freelancers"
```

```text
==> composing the brief - LedgerMate
    Invoicing and expense tracking built for solo freelancers.
    category fintech / platform web / monetization subscription / trust critical
==> uploading the logo (logo.png, 34 KB)
==> analyzing the logo (palette extraction + vision pass)
    palette: #134E4A  #5EEAD4  #F1F5F9
==> researching the domain (web search + synthesis)
==> approving the research (the agent review gate)
==> generating the design system (tokens + DESIGN.md)
==> done - design system written to mrdesign-out/ledgermate
```

Everything lands on disk, ready for the agent to keep building with:

```text
mrdesign-out/ledgermate/
├── DESIGN.md       the agent-ready design spec
├── tokens.json     structured design tokens
├── metadata.json   project, audience, analysis, match score
├── logo.*          the original logo
└── brand-sheet.svg palette and type samples
```

For a richer brief, have your agent fill the template from `mrdesign brief` (a `<<<MRDESIGN_BRIEF>>>` block), save the reply to a file, and run:

```bash
mrdesign generate --logo ./logo.png --brief agent-reply.txt --refine unslop
```

### Commands

| Command | Purpose |
| --- | --- |
| `mrdesign generate --logo <file\|url> --about "<text>"` | Full pipeline in one command |
| `mrdesign generate --resume <id> ...` | Continue an interrupted run |
| `mrdesign status <id>` | What stage a project is at |
| `mrdesign refine <id> <unslop\|pro_ui>` | One-click design review passes (Before/After/Why) |
| `mrdesign export <id> [--zip] [--out dir]` | Write the export package to disk |
| `mrdesign pull <share-url\|token> [--md] [--out dir]` | Download a shared design (public, read-only) |
| `mrdesign projects` | List projects on the server |
| `mrdesign brief` | Print the agent brief template |
| `mrdesign parse [--file f]` | Parse a brief block to JSON (offline) |
| `mrdesign init [--server url]` | Write the `AGENTS.md` section + `.mrdesign.json` so agents in that directory discover the flow |

### Configuration

| Precedence | Source |
| --- | --- |
| 1 | Flags `--server`, `--key` |
| 2 | Env `MRDESIGN_SERVER`, `MRDESIGN_KEY` (or `ZAI_API_KEY`) |
| 3 | `.mrdesign.json` in the working directory (written by `mrdesign init`) |
| 4 | Default: the public live app |

On public servers the AI stages are **bring-your-own-key**, same as the web app: grab a free key at [z.ai](https://z.ai/manage-apikey/apikey-list) and pass it with `--key`. The key is sent per request and never stored. Project creation and audience steps work without any key.

#### Pull a shared design

Projects can expose a public read-only share link (`POST /api/projects/:id/share`, or the app's share button). The token after `/share/` is all `pull` needs - no account, no key:

```bash
mrdesign pull https://ltd-xo.vercel.app/share/Ab3xY_9kQm2pLd0R   # full package into ./mrdesign-<token>/
mrdesign pull Ab3xY_9kQm2pLd0R                                   # bare token: uses --server / .mrdesign.json
mrdesign pull Ab3xY_9kQm2pLd0R --md --out ./brand                # DESIGN.md only
```

### How it talks to the server

The CLI is a thin, honest client over the public REST API (see [API](#api)) — the same endpoints the web app uses. If you prefer not to install anything, every step is a plain HTTP call; `mrdesign init` documents the exact sequence in your `AGENTS.md` so any agent can drive the pipeline with or without the CLI.

---

## MCP server

`mcp/server.mjs` is a zero-dependency [Model Context Protocol](https://modelcontextprotocol.io)
server that lets AI agents (Claude Desktop, Claude Code, Cursor, any MCP host) drive the
whole pipeline as tools: create a project from a local logo file or URL, run the AI
analysis, read the generated DESIGN.md, download the 10-artifact export package, pull
shared packages and mint public share links.

```bash
# Claude Code
claude mcp add mrdesign -- node /absolute/path/to/mrdesign.md/mcp/server.mjs
```

Claude Desktop / Cursor (`claude_desktop_config.json` / MCP settings):

```json
{
  "mcpServers": {
    "mrdesign": {
      "command": "node",
      "args": ["/absolute/path/to/mrdesign.md/mcp/server.mjs"],
      "env": { "MRDESIGN_SERVER": "http://localhost:3000" }
    }
  }
}
```

| Env var | Purpose |
| --- | --- |
| `MRDESIGN_SERVER` | Base URL of a running instance (default `http://localhost:3000`; point it at your deployed URL to drive production) |
| `MRDESIGN_OWNER_TOKEN` | Force a specific anonymous owner token (otherwise one is minted on first call and persisted in `~/.mrdesign-mcp.json`) |
| `MRDESIGN_LICENSE` | Pro/Studio license key - sent as `Authorization: Bearer`, works as the API identity |
| `MRDESIGN_KEY` / `ZAI_API_KEY` | Bring-your-own-key for AI stages on BYOK servers |

Tools: `mrdesign_status`, `mrdesign_list_projects`, `mrdesign_create_project`,
`mrdesign_get_project`, `mrdesign_analyze`, `mrdesign_get_design_md`, `mrdesign_export`,
`mrdesign_share`, `mrdesign_pull_shared`, and a raw `mrdesign_api` escape hatch for
endpoints without a dedicated tool. Nothing but JSON-RPC goes to stdout; logs go to stderr.

---

## Monetization

The app ships with a complete, dependency-free monetization layer - see
[docs/monetization.md](docs/monetization.md) for the full plan and
[the pricing page](https://ltd-xo.vercel.app/pricing) for the buyer-facing view.

- **Plans**: Free (3 projects/month, DESIGN.md + tokens + JSON), Pro $12/mo
  (unlimited + the full 10-artifact ZIP package), Studio $49/mo (everything in
  Pro + direct support from the builder + a say in what ships next + early
  access). Quotas are enforced server-side (`402` + `upgrade: true`).
- **License keys**: HMAC-signed, minted offline, verified in-process - sell them
  through Gumroad/Lemon Squeezy with zero extra infrastructure:

  ```bash
  node scripts/make-license.mjs --plan pro --count 10        # mint 10 Pro keys
  node scripts/make-license.mjs --verify "MRD-..."           # check any key
  ```

  Buyers activate on `/pricing`, or use the key directly as an API credential
  (`Authorization: Bearer MRD-...` from the CLI/MCP server).

  **Mint keys on the machine that runs the app that will accept them.** The
  signature is HMAC over that deployment's signing secret, resolved in this
  order by BOTH the server and the minter: `MRDESIGN_BILLING_SECRET` in the
  environment, then `MRDESIGN_BILLING_SECRET=` in `.env.local`/`.env`, then
  the auto-generated `.billing-secret` file beside `package.json` - and the
  minter prints which source it used. A key minted anywhere else (another
  machine, another clone, another deployment) is rejected on activation with
  a signing-secret mismatch message that says exactly this.
- **Stripe subscriptions**: set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
  `MRDESIGN_STRIPE_PRICE_PRO`, `MRDESIGN_STRIPE_PRICE_STUDIO`, `MRDESIGN_PUBLIC_URL`
  and the checkout buttons on `/pricing` go live end to end (signature-verified
  webhook flips the plan; no SDK dependency).
- Server env: `MRDESIGN_BILLING_SECRET` - the HMAC secret for license keys. REQUIRED
  in production (otherwise a `.billing-secret` file is generated beside `package.json`,
  which is fine for local dev but not for real deployments).

---

## Deployment

### Vercel

1. Push the repository to GitHub and import it in Vercel.
2. Under **Project > Settings > Environment Variables**, set:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Pooled Prisma Postgres URL (`pooled.db.prisma.io`), recommended for serverless |
   | `DATABASE_URL_POOLED` | Same pooled URL (reference) |
   | `POSTGRES_URL`, `PRISMA_DATABASE_URL` | Direct URL (reference) |
   | `ZAI_BASE_URL` | `https://api.z.ai/api/paas/v4` |
   | `ZAI_API_KEY` | Your Z.AI API key |
   | `ZAI_CHAT_ID`, `ZAI_USER_ID`, `ZAI_TOKEN` | Optional gateway fields |
   | `ZAI_TEXT_MODEL` | Optional. Set `glm-4.5-flash` to run research/DESIGN generation on the **free** text model |
   | `ZAI_VISION_MODEL` | Optional. Overrides the logo-analysis vision model (default `glm-4.6v`) |
   | `ZAI_ALLOW_OWNER_KEY` | Optional. Set `1` to let public visitors use your `ZAI_API_KEY`. **Default is off** |

   **Bring-your-own-key (default on production):** visitors paste their own Z.AI API key
   through the "API keys" panel in the header (generate one free at
   [z.ai/manage-apikey/apikey-list](https://z.ai/manage-apikey/apikey-list)). The key is stored
   only in the visitor's browser (localStorage), sent per-request in the `x-user-key` header,
   and used exclusively for that visitor's generations — it is never persisted server-side.
   Your `ZAI_API_KEY` then serves **only** local development, unless you set
   `ZAI_ALLOW_OWNER_KEY=1`. Requests without a key receive `401 { requiresUserKey: true }`
   and the UI opens the panel automatically.

   **Notes:**
   - Live web search uses the platform's function bridge. Endpoints without a
     `functions/invoke` route still work — research degrades gracefully and
     generates the report without live citations.
   - Long pipelines run through `after()` (post-response work kept alive) with
     DB-backed job state, so polling survives serverless instance switches.
     Research needs a duration cap of at least 90s and design generation at
     least 120s (defaults exported in each route; Fluid compute supports this
     on all current plans).

3. Apply the schema to the database once, from your machine or a CI step:

   ```bash
   bun run db:push
   ```

4. Deploy. The app reads only `DATABASE_URL` at runtime.

Use the pooled URL for `DATABASE_URL` on Vercel. The direct URL is intended for long-running servers.

### Database provider auto-sync

`prisma/schema.prisma`'s datasource `provider` is synced to the protocol of the effective
`DATABASE_URL` automatically (scripts/sync-prisma-provider.mjs, runs before `dev`, `build`
and `db:push`): a SQLite `file:` URL selects `sqlite`, a `postgres://` / `postgresql://`
URL selects `postgresql`. Local development therefore runs on `db/custom.db`, while
Vercel builds automatically compile the client for Prisma Postgres — no manual schema edits.
To point a local checkout at the cloud database again, put the real
`DATABASE_URL=postgres://…` in `.env.local` (gitignored, survives redeploys and restarts) and
restart; the provider flips back to `postgresql` on the next `bun run dev` or `bun run db:push`.

---

## API

All endpoints answer the standard envelope `{ ok, data }` or `{ ok: false, error }`. Project routes are scoped to the anonymous owner cookie; the share routes are public and strictly read-only. Paid plans add server-side quotas: hitting a limit answers `402 { ok: false, error, upgrade: true }`.

| Method | Route | Purpose |
| :-: | --- | --- |
| `GET` | `/api/projects` | List projects |
| `POST` | `/api/projects` | Create a project (multipart logo upload) |
| `GET` | `/api/projects/:id` | Full project state |
| `POST` | `/api/license/activate` | Bind a purchased license key to the caller (Pro/Studio) |
| `GET` | `/api/billing/status` | Current plan + monthly usage for the caller |
| `POST` | `/api/billing/checkout` | Start a Stripe Checkout session (when Stripe env is configured) |
| `DELETE` | `/api/projects/:id` | Delete the caller's own project |
| `POST` | `/api/projects/:id/analyze` | Run logo analysis |
| `PUT` | `/api/projects/:id/audience` | Save audience profile |
| `POST` | `/api/projects/:id/research` | Run automatic research |
| `POST` | `/api/projects/:id/research/approve` | Approve research |
| `POST` | `/api/projects/:id/design` | Generate design (async job) |
| `GET` | `/api/projects/:id/design?jobId=` | Poll a design job |
| `PUT` | `/api/projects/:id/design` | Update tokens (visual and spec editor) |
| `GET` | `/api/projects/:id/design/versions` | Refine-pass history (10 newest, payload-free) |
| `POST` | `/api/projects/:id/design/versions/:versionId/restore` | Restore a snapshot (snapshots the current state first) |
| `GET` | `/api/projects/:id/export` | Download the full package (`.zip`) |
| `GET` | `/api/projects/:id/export?format=md\|tokens\|json` | DESIGN.md / tokens.json / full JSON export (incl. `a11y.pairs`) |
| `POST` | `/api/projects/:id/share` | Create (or reuse) the public share token - owner only |
| `GET` | `/api/share/:token` | Public read-only share payload (no research, no audience) |
| `GET` | `/api/share/:token/export` | Public package download - `format=zip` (default), `md` or `json` |

The share payload carries the sanitized design system: name, status, logo, analysis summary (palette, style tags, mood, description), tokens + DESIGN.md + match score + last changelog, theme variants, and the computed WCAG contrast pairs. Nothing writable exists under `/api/share/**`.

---

## Data migration

To move a legacy local SQLite database (`db/custom.db`) into the cloud database:

```bash
bun scripts/migrate-sqlite-to-pg.ts --sqlite db/custom.db
```

---

## Troubleshooting

<details>
<summary><code>Error validating datasource db: the URL must start with the protocol file:</code></summary>

<br />

The deployment was built from a commit before the PostgreSQL migration, so its Prisma client was generated with `provider = "sqlite"`. Trigger a redeploy on the latest commit. The build runs `prisma generate`, so the client always matches the committed schema.

</details>

<details>
<summary><code>Environment variable not found: DATABASE_URL</code></summary>

<br />

Set `DATABASE_URL` in the Vercel project settings, using the pooled URL (`pooled.db.prisma.io`).

</details>

<details>
<summary>AI features fail on Vercel but work locally</summary>

<br />

On serverless there is no credentials file, so the AI variables must be set in the environment. Add `ZAI_BASE_URL` and `ZAI_API_KEY` (plus any optional `ZAI_*` fields) in the Vercel project settings and redeploy.

</details>

---

## Security

Secrets are never committed. `.env` and `.ai-credentials.json` are git-ignored; use `.env.example` as the template and keep real credentials in your host's environment settings. Visitor keys live only in the visitor's browser.

## Agent skills

The repository bundles two AI-agent skills in `.claude/skills/`, so any coding agent working in this repo shares the same design standards:

| Skill | What it does | Source |
| --- | --- | --- |
| **unslop** | Audits AI-looking screens (purple gradients, glows, emoji labels, uneven spacing), sets a direction from the product and fixes spacing, color, icons, copy, type, layout, details, visuals and motion in that order. | [heydamir/unslop](https://github.com/heydamir/unslop) — CC BY 4.0, verbatim copy with credit kept |
| **pro-ui** | Everyday design-engineering craft: animation decision framework, easings and durations, press states, popover/tooltip behavior, gesture details, reduced-motion and performance rules, and a Before/After/Why review protocol — adapted to the Next.js 16 + Tailwind 4 + shadcn/ui stack. | Synthesized from [emilkowalski/skills](https://github.com/emilkowalski/skills), [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills), [benjitaylor/skills](https://github.com/benjitaylor/skills) and [oil-oil/oil-ui](https://github.com/oil-oil/oil-ui) — all MIT, see its `NOTICE.md` |

Use **unslop** when a screen looks AI-generated and needs a full de-slop pass; follow **pro-ui** for component, animation and review work. Claude Code discovers both automatically; other agents can read the `SKILL.md` files directly (see [`AGENTS.md`](AGENTS.md)).

### Design Director Brief — paste your design into any agent

[`DESIGN-DIRECTOR.md`](DESIGN-DIRECTOR.md) is the outbound companion to the "Want a prompt?" flows: a self-contained prompt you paste into any coding agent (Claude Code, Cursor, Codex CLI, Gemini CLI, ...) together with your links — a DESIGN.md (raw file or share URL), GitHub repos, a live site. The agent fetches everything, deep-reads the DESIGN.md against the canonical 11-section outline, checks the repo and its prompts, classifies the product (SaaS, hackathon project, portfolio, ...), runs an anti-generic ("AI slop") audit, and returns a scorecard plus an ordered list of next actions with concrete elements and techniques — ending in a ready-to-paste build prompt.

## Contributing

Issues and pull requests are welcome. For larger changes, please open an issue first to discuss the approach.

## License

MIT — see [`LICENSE`](LICENSE).

---

<div align="center">
<br />
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/mark-dark.png" />
  <img src="assets/mark-light.png" alt="MrDesign.md mark" width="120" />
</picture>
<br />
<sub> Design without compromise.<br> If it saved you a blank canvas or a purple gradient, give it one ⭐ — it genuinely keeps the project alive.</sub>
</div>
