---
name: pro-ui
description: Design-engineering craft for building, polishing and reviewing professional UI in this repo. Use when creating or editing any component, page, animation or interaction - press and hover states, easings, durations, popover and tooltip behavior, staggered entrances, gesture and drag details, reduced-motion and performance rules. Distilled from Emil Kowalski's design engineering skills, Andrej Karpathy's coding guidelines, Benji Taylor's stageshow and the oil-ui workflow, adapted to this repo's Next.js 16 + Tailwind 4 + shadcn/ui stack. For full de-slop redesign passes of AI-looking screens use the sibling unslop skill instead; for faux product UI illustrations see references/stageshow.md.
license: MIT
metadata:
  sources:
    - https://github.com/emilkowalski/skills (MIT)
    - https://github.com/multica-ai/andrej-karpathy-skills (MIT)
    - https://github.com/benjitaylor/skills (MIT)
    - https://github.com/oil-oil/oil-ui (MIT)
---

# Pro UI

Professional UI is a craft discipline, not a coat of paint. In a world where everyone's software is good enough, taste is the differentiator: most details users never consciously notice, and that is the point. Every rule below exists because the aggregate of invisible correctness creates interfaces people love without knowing why.

Work like a design engineer. Make the interface feel right, then prove it with a review pass.

## Scope and routing

| Situation | What to do |
| --- | --- |
| Everyday component, page or interaction work | This file, then the reference that matches the task |
| Animation-specific decisions | [references/animation.md](references/animation.md) |
| Quick lookup of common UI fixes | [references/cheatsheets.md](references/cheatsheets.md) |
| New page, flow or full-screen direction | [references/design-direction.md](references/design-direction.md) first (the six-line pre-flight) |
| Faux product UI for README assets, feature cards, hero demos | [references/stageshow.md](references/stageshow.md) |
| Writing or refactoring the code behind the UI | [references/karpathy-guidelines.md](references/karpathy-guidelines.md) |
| A screen that looks AI-generated (purple gradients, glows, emoji labels, uneven spacing) | Use the sibling `unslop` skill, not this one |
| Reviewing UI code | The review protocol at the end of this file |

## The craft rules

### Chrome stays quiet, richness goes into content

Slop spreads color and effects over backgrounds, buttons, borders and labels. Craft keeps the chrome quiet and puts the richness into one or two moments of content people remember. In this repo that means: one accent (the wine `#9f1239`), tinted neutrals from the brand tokens, no glows or gradient text on chrome, and the visual energy spent on the actual content - the logo preview, the design system panel, the exported tokens.

### Should this animate at all?

Answer the frequency question before writing any animation:

| Frequency | Decision |
| --- | --- |
| 100+ times/day (keyboard shortcuts, command palette toggle) | No animation. Ever. |
| Tens of times/day (hover effects, list navigation) | Remove or drastically reduce |
| Occasional (modals, drawers, toasts) | Standard animation |
| Rare/first-time (onboarding, celebrations) | Can add delight |

Every animation needs a purpose: spatial consistency, state indication, explanation, feedback, or preventing a jarring change. "It looks cool" is not a purpose.

### Easing

- Element **entering or exiting** -> `ease-out` (starts fast, feels responsive)
- **Moving/morphing on screen** -> `ease-in-out`
- **Hover or color change** -> `ease`
- **Constant motion** (marquee, progress) -> `linear`
- **Never `ease-in` for UI.** It delays the initial movement - the exact moment the user is watching most closely.

Use strong custom curves as CSS variables (defined once in `globals.css`):

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
```

### Duration

| Element | Duration |
| --- | --- |
| Button press feedback | 100-160ms |
| Tooltips, small popovers | 125-200ms |
| Dropdowns, selects | 150-250ms |
| Modals, drawers, sheets | 200-500ms |
| UI animations in general | Under 300ms |

Exit faster than enter (e.g. enter 250ms, exit 200ms). A fast-spinning spinner makes the app *feel* faster even when load time is identical - perceived speed matters as much as actual speed.

### Component details

- **Every pressable element** gets `scale(0.97)` on `:active` with a 160ms ease-out transition. Subtle (0.95-0.98).
- **Never animate from `scale(0)`.** Nothing in the real world appears from nothing. Start at `scale(0.95)` + `opacity: 0`.
- **Popovers are origin-aware**: `transform-origin` at the trigger, not center. Exception: modals stay centered - they are not anchored to a trigger. Radix/shadcn already expose `--radix-popover-content-transform-origin`; use it.
- **Tooltips**: delay the first one, then open adjacent tooltips instantly with no animation.
- **Transitions over keyframes** for anything triggered rapidly - transitions retarget mid-flight, keyframes restart from zero.
- **Blur bridges imperfect crossfades**: `filter: blur(2px)` during the transition blends the two states into one perceived object. Keep animated blur under 20px (Safari cost).
- **Stagger group entrances** 30-80ms between items, non-uniform, never blocking interaction.
- **`@starting-style`** for enter states instead of the `useEffect` mounted dance, where browser support allows.

### Gestures and drag

- **Velocity-based dismissal**: `Math.abs(distance) / elapsedTime > ~0.11` dismisses regardless of distance. A quick flick is enough.
- **Damping at boundaries** - the more you over-drag, the less it moves. Things in real life slow down before they stop.
- **Pointer capture** once dragging starts; ignore additional touch points mid-drag.
- Springs for momentum, interruption and drag: `{ type: "spring", duration: 0.5, bounce: 0.2 }`. Keep bounce subtle (0.1-0.3) and mostly for playful or drag-to-dismiss contexts.

### Accessibility

- `prefers-reduced-motion` means fewer and gentler animations, not zero. Keep opacity/color transitions that aid comprehension; remove movement.
- Gate hover animations behind `@media (hover: hover) and (pointer: fine)` - touch devices fire hover on tap.

### Performance

- Animate `transform` and `opacity` only - they skip layout and paint.
- Never `transition: all`; list exact properties.
- Write per-frame values to `ref.current.style`, not React state.
- CSS animations of transform/opacity run on the compositor and keep running smoothly while the main thread loads - prefer them for predetermined motion; use JS (springs) for dynamic, interruptible motion.
- WAAPI (`element.animate(...)`) gives JS control with CSS performance.

### In this stack (Next.js 16 + Tailwind 4 + shadcn/ui)

- shadcn/ui components are Radix under the hood: drive animation states from `data-state="open|closed"` and `data-starting-style`/`data-ending-style` attributes rather than custom mount logic.
- Define the three easing variables and the duration scale once in `globals.css`; reference them with Tailwind arbitrary values (`duration-200`, `ease-[var(--ease-out)]`).
- `tailwindcss-animate` defaults are decent starting points but override durations per the table above.
- Match motion personality to the component: the wizard is a professional tool, so crisp and fast - no bounce in the pipeline steps.

## New screens: the six-line pre-flight

Before building a page or flow, write six concrete lines (see [references/design-direction.md](references/design-direction.md)): user and task, protagonist and primary action, baseline and deviation, one-sentence direction, typography/color/hero visual, motion and states. If a line cannot be made concrete, the screen is not thought through yet. Words like "premium" or "clean" are not decisions - convert them into a visible choice or drop them.

## Review protocol (required format)

When reviewing UI code, output a markdown table with Before/After/Why columns - one row per issue, never a list:

| Before | After | Why |
| --- | --- | --- |
| `transition: all 300ms` | `transition: transform 200ms var(--ease-out)` | Specify exact properties; avoid `all` |
| `transform: scale(0)` | `transform: scale(0.95); opacity: 0` | Nothing in the real world appears from nothing |
| `ease-in` on dropdown | `ease-out` with custom curve | `ease-in` feels sluggish; `ease-out` gives instant feedback |
| No `:active` state on button | `transform: scale(0.97)` on `:active` | Buttons must feel responsive to press |
| `transform-origin: center` on popover | `transform-origin` at trigger | Popovers scale from their trigger (modals stay centered) |

Then fix the largest visible fault first, re-check, and only hand over when the golden path has been exercised in the running app, not just in code.

## Sources

Pro UI is an adaptation built for this repo from four MIT-licensed skill packs - see [NOTICE.md](NOTICE.md) for full attribution. The sibling `unslop` skill is CC BY 4.0 by Damir Sokolovsky and must keep its credit.
