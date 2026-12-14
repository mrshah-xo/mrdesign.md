# MrDesign.md - Monetization Plan

> Positioning: **"Logo in, DESIGN.md out."** The only tool that turns a brand mark
> into a complete, developer-ready design system - not a mood board, not a theme
> picker: DESIGN.md, tokens, Tailwind/shadcn/Figma files, a11y report, brand sheet.
> AI stages run bring-your-own-key, so marginal AI cost per user is ~$0. That
> single fact shapes everything below: **we sell convenience, completeness and
> distribution - not compute.**

## 1. Who pays

| Segment | Pain | Willingness to pay | Priority |
| --- | --- | --- | --- |
| Indie hackers / vibe-coders shipping fast | Setting up tokens by hand wastes hours, AI output looks "slop" | Medium ($5-20/mo) | **Now** - the MCP server is aimed exactly here |
| Freelance designers / small agencies | Client brand handoff decks and token files are unpaid busywork | High ($49+/mo) | Now (Studio tier) |
| Dev shops with a design-system backlog | Consistent multi-brand theming | High (API volume) | Next - after the API product |
| Template/theme sellers | Need token-perfect starting points | Medium | Later (marketplace) |

## 2. Pricing (shipped on /pricing)

| Tier | Price | Gets | Cap |
| --- | --- | --- | --- |
| **Free** | $0 | Full pipeline, 3 projects/month, DESIGN.md + tokens.json + JSON, share link | `projectsPerMonth: 3`, no ZIP |
| **Pro** | $12/mo | Unlimited projects, the **10-artifact ZIP package** (Tailwind config, shadcn theme, tokens.css, Figma JSON, a11y report, brand sheet SVG...), API/MCP access via license key | unlimited |
| **Studio** | $49/mo | Everything in Pro + direct support from the builder + a say in what ships next + early access to new features. Code-feature claims (team seats, white-label terms, volume limits) are added ONLY when the code ships them | unlimited |

Anchoring logic: the ZIP package is the "wow, it's all done for me" artifact and is
Pro-gated; DESIGN.md alone stays free because it is the marketing asset people
paste into repos, tweets and issues (every DESIGN.md in the wild is an ad).

## 3. Revenue streams, in launch order

1. **License keys (live today, zero third-party deps).** HMAC-signed keys minted
   with `scripts/make-license.mjs`, verified locally by the server, activated on
   `/pricing`. Sell them on **Gumroad or Lemon Squeezy** (they handle VAT, cards,
   delivery; you paste keys into the delivery email or automate via webhook).
   License key == API credential (`Authorization: Bearer MRD-...`), so one SKU
   serves browser users AND API/MCP users. 30-minute path from this repo to
   collectible money: create a Gumroad product "MrDesign Pro - $12", mint 100
   keys, paste them into the license delivery.
   One rule when minting: a key only verifies on a deployment holding the SAME
   signing secret as the machine that minted it (`MRDESIGN_BILLING_SECRET` env
   var, then `.env.local`/`.env`, then the auto-created `.billing-secret` file -
   the minter prints which source it used). Mint on the machine that serves the
   app, or copy the secret to the host. A key minted elsewhere is rejected on
   activation with a signing-secret mismatch message that explains this - a
   self-diagnosing error, not a dead end.
2. **Stripe subscriptions (code shipped, needs Stripe keys).** Set
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MRDESIGN_STRIPE_PRICE_PRO`,
   `MRDESIGN_STRIPE_PRICE_STUDIO`, `MRDESIGN_PUBLIC_URL` on the deployment
   (ltd-xo.vercel.app) and `/pricing` upgrades go live end to end: checkout
   session -> webhook flips the plan. Zero SDKs; signature verified in-process.
3. **API / MCP metered access.** The MCP server (`mcp/server.mjs`) is the
   productized API surface: agents (Claude, Cursor, Claude Code) drive the whole
   pipeline. Sell Pro/Studio keys as "MCP access"; later add per-call packs
   (`exportsUsed` / a new `apiCallsUsed` counter in `OwnerBilling` - the schema
   already has the column). Distribution edge: every MCP listing (Claude
   connectors, Cursor directory, mcp.so, Smithery) is free acquisition.
4. **Template marketplace (later).** `TemplateStat` already tracks installs/saves.
   Creators submit token-perfect starting themes; 70/30 split, paid via
   license-key credit packs first, real payouts after Stripe Connect.
5. **Sponsorship of the OSS core.** The free tier + CLI stay genuinely useful;
   GitHub Sponsors badge on the repo. Not income - credibility that feeds 1-4.

## 4. Cost structure

- AI: ~$0 marginal (BYOK default; if "managed AI" is later offered on Pro, cap it
  per month and route through `ai.ts` owner-credential mode with a strict limiter).
- Hosting: Vercel hobby/pro + a Postgres. The SQLite self-heal makes tiny
  deployments free; move to Postgres when `Project` rows exceed a few thousand.
- Payment rails: Gumroad/LemonSqueezy take ~10% - fine at launch; Stripe at
  2.9% once volume justifies the setup.

## 5. 30 / 60 / 90 days

**Days 0-30 - first dollar**
- Deploy this branch to ltd-xo.vercel.app with `MRDESIGN_BILLING_SECRET` set.
- Gumroad product "MrDesign Pro $12/mo" (or $99/yr - offer both, yearly first);
  mint keys in batches of 50, deliver by email automation.
- Ship the repo with MCP + pricing docs; post the MCP server on X/Product Hunt
  ("give Claude your logo, it ships the design system").
- Target: 10 paying users, $120 MRR. KPI: activations, not signups.

**Days 31-60 - subscriptions + content**
- Stripe keys on; switch /pricing checkout live; keep keys as the fallback
  channel for non-card markets.
- 3-4 SEO'd demos: "DESIGN.md for <framework>" using real exports from the tool
  (every export is a screenshot and a repo ready to paste).
- Add a `mrdesign` CLI prompt at the end of every export: "Made with MrDesign.md".
- Target: $500 MRR, 50 paying users, first 2 MCP-directory listings live.

**Days 61-90 - API product**
- Metered API tier (per-export packs) with the same license identity.
- Template marketplace private beta with 10 seed creators (70/30).
- Studio case study with one real agency.
- Target: $1.5-2k MRR combined; marketplace GMV $200.

## 6. What is already shipped vs. what this plan assumes

| Piece | Status |
| --- | --- |
| Plans, monthly quota on project creation, ZIP gating | shipped (`src/lib/server/plans.ts`, routes gated 402) |
| HMAC license keys: mint/verify/activate | shipped (`license.ts`, `/api/license/activate`, `scripts/make-license.mjs`) |
| Pricing page with usage + both upgrade channels | shipped (`/pricing`) |
| Stripe checkout + webhook (signature-verified, zero SDK) | shipped; needs Stripe env vars on the deployment |
| License key == MCP/API identity | shipped (`owner.ts` Bearer channel, `mcp/server.mjs`) |
| Metered per-call API billing | schema column exists (`exportsUsed`); counter wiring is the next commit |
| Template marketplace payouts | not built - `TemplateStat` is the seed |

## 7. Honest risks

- **Anonymous identity = no email capture.** Buyers get keys by email anyway
  (Gumroad); subscriptions are keyed by owner cookie, so a cookie wipe loses a
  subscription's binding. Mitigation on the roadmap: activation code emailed on
  Stripe receipt that rebinds the plan to a new cookie (same mechanism as
  license activation - the plumbing exists).
- **Free-tier abuse of BYOK key entry** is self-limiting (the abuser spends
  their own credits).
- **License keys are bearer secrets.** A leaked key can be revoked only by
  rotating the billing secret (breaks all keys) - per-key revocation needs a
  server-side denylist; add `OwnerBilling.revokedAt` when the first customer
  exists.
