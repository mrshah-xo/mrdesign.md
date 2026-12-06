# Agent Skills

This repository bundles two AI-agent skills in `.claude/skills/`:

| Skill | Path | Purpose |
| --- | --- | --- |
| **unslop** | `.claude/skills/unslop/SKILL.md` | Turns vibecoded, AI-looking UI into a designed interface with its own character. Use for full de-slop passes: audits the screen, sets a direction from the product, then fixes spacing, color, icons, copy, type, layout, details, visuals and motion in that order. CC BY 4.0 by Damir Sokolovsky ([heydamir/unslop](https://github.com/heydamir/unslop)) - keep the credit. |
| **pro-ui** | `.claude/skills/pro-ui/SKILL.md` | Everyday design-engineering craft: animation decisions, press/hover states, easings and durations, popover/tooltip behavior, gesture details, reduced-motion and performance rules, and a Before/After/Why review protocol. Adapted for this repo from Emil Kowalski's, Karpathy's, Benji Taylor's and oil-ui's MIT skill packs (see its `NOTICE.md`). |

## When to use which

- A screen looks AI-generated (purple gradients, glows, emoji labels, uneven spacing) -> run **unslop** for the redesign pass.
- Building or reviewing a component, page, animation or interaction -> follow **pro-ui**.
- Both can compose: unslop sets the direction and de-slops; pro-ui governs the daily craft that keeps it professional.

## Host setup

- **Claude Code**: the skills are auto-discovered from `.claude/skills/` in this repo.
- **Codex and other agents**: copy or symlink the skill folders into your host's skill directory (for example `.agents/skills/`), or read the `SKILL.md` files directly - they are host-neutral markdown.
- Platform runtime skills (the git-ignored `skills/` directory) are managed separately and are unrelated to these project skills.

## Repository layout notes

- `cli/` - the zero-dependency `mrdesign` command line that drives the app's REST pipeline (logo + product blurb in, design system out). Its own docs live in `cli/README.md`; user-facing install instructions in the root `README.md` under "CLI". Pure Node, no build step - keep `cli/index.js` self-contained.

<!-- ASTRYX:START -->
Astryx v0.7.19 · 174 components
CLI: run every command as `bunx @astryxdesign/cli@0.7.19 <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.

RULES:
- For new popup and dialog surfaces, prefer Astryx primitives (Stack, HStack, Text, Heading); elsewhere plain JSX with Tailwind classes is fine - the app uses divs and spans throughout.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then Tailwind utilities backed by tokens. No raw hex/px.
- Palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app, never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page. Run `astryx theme add <slug>` to import; in code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any style={{…}}, raw <div>/<span>, imported .css/@apply, or hardcoded/arbitrary value (bg-[#fff], p-[13px]) with the component or a token-backed utility.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
