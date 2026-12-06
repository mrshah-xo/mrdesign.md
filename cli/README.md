# mrdesign CLI

Run the whole [MrDesign.md](https://github.com/mrshah-xo/mrdesign.md) pipeline from a terminal — built for AI agents (Claude Code, Cursor, Codex, any assistant that can run commands). A logo plus one line about the product goes in; palette, typography, tokens and `DESIGN.md` come out.

Zero dependencies. Node 18+.

## Install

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

## The agent workflow

Paste your logo and a line about the product into your agent, and ask it to run:

```bash
mrdesign generate --logo ./logo.png --about "LedgerMate - invoicing and expense tracking for solo freelancers"
```

One command drives every stage: upload → logo analysis → audience → research → research approval → design generation, then writes the result to disk:

```text
mrdesign-out/ledgermate/
├── DESIGN.md       the agent-ready design spec
├── tokens.json     structured design tokens
├── metadata.json   project, audience, analysis, match score
├── logo.*          the original logo
└── brand-sheet.svg palette and type samples
```

For a richer brief, have your agent fill the template from `mrdesign brief` (a `<<<MRDESIGN_BRIEF>>>` block), save the reply to a file, and run `mrdesign generate --logo ./logo.png --brief reply.txt`.

## Pull a shared design

Every project can expose a public read-only share link (the web app's share button, or `POST /api/projects/:id/share`). Anyone with the link - or just the token after `/share/` - can pull the whole package with the CLI, no account and no key needed:

```bash
# the full package into ./mrdesign-<token>/
mrdesign pull https://ltd-xo.vercel.app/share/Ab3xY_9kQm2pLd0R

# just the token (the server comes from --server / .mrdesign.json)
mrdesign pull Ab3xY_9kQm2pLd0R

# only DESIGN.md
mrdesign pull Ab3xY_9kQm2pLd0R --md --out ./brand
```

The command stores the archive's STORED entries directly (zero dependencies). When a server sends the package deflated, it falls back to the `format=md` / `format=json` share endpoints and writes `DESIGN.md` + `tokens.json` instead, so one command always lands something on disk.

## Commands

| Command | Purpose |
| --- | --- |
| `mrdesign generate --logo <file\|url> --about "<text>"` | Full pipeline in one command |
| `mrdesign generate --resume <id> ...` | Continue an interrupted run |
| `mrdesign status <id>` | What stage a project is at |
| `mrdesign refine <id> <unslop\|pro_ui>` | One-click design review passes (Before/After/Why) |
| `mrdesign export <id> [--zip] [--out dir]` | Write the export package to disk |
| `mrdesign pull <share-url\|token> [--md] [--out dir]` | Download a shared design (read-only, no auth) |
| `mrdesign projects` | List projects on the server |
| `mrdesign brief` | Print the agent brief template |
| `mrdesign parse [--file f]` | Parse a brief block to JSON (offline) |
| `mrdesign init [--server url]` | Write the AGENTS.md section + `.mrdesign.json` so agents discover the flow |

## Configuration

| Precedence | Source |
| --- | --- |
| 1 | Flags `--server`, `--key` |
| 2 | Env `MRDESIGN_SERVER`, `MRDESIGN_KEY` (or `ZAI_API_KEY`) |
| 3 | `.mrdesign.json` in the working directory (written by `mrdesign init`) |
| 4 | Default: the public live app |

On public servers the AI stages are **bring-your-own-key**: grab a free key at [z.ai](https://z.ai/manage-apikey/apikey-list) and pass it with `--key` — it is sent per request and never stored.

## Docs

Full documentation: [github.com/mrshah-xo/mrdesign.md#cli](https://github.com/mrshah-xo/mrdesign.md#cli)
