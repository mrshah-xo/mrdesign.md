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
