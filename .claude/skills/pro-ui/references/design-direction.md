# Design Direction

Adapted from the oil-ui workflow (MIT, https://github.com/oil-oil/oil-ui) for this repo.

Restraint is keeping the most powerful choice and deleting what does not contribute - not averaging every style into mush. Visual quality and task success are reviewed separately.

## The six-line pre-flight

Before building a page or flow, write six lines (in the reply or a design note, not a separate doc). Each line must contain a concrete choice; a line you cannot make concrete is the part of the page that is not thought through yet.

1. **User and task** - who, on what device, doing what. Pick one primary viewport.
2. **Protagonist and primary action** - one protagonist and one primary action for the first screen and each key state; state how everything else degrades.
3. **Baseline and deviation** - the structure users already expect in this category, used as-is; then the one place this page deviates and the product reason why. No reason, no deviation.
4. **Direction** - one sentence: the first-glance feeling and what the whole page orbits around.
5. **Typography, color, hero visual** - concrete families and weight relationships; background, accent, and the selected/border colors derived from them, tied to something in the product; which image or graphic is the hero and where it comes from.
6. **Motion and states** - how the primary action feeds back, one state switch, first-entry motion; which states the main flow passes through: empty, loading, error, success.

When someone says "premium", "clean" or "elegant", convert it into a visible decision from one of the six lines - or drop it as a reason.

If the direction needs user confirmation, compress lines 2-5 into three or four sentences and stop there. If running unattended or told to proceed, continue after writing them.

## Implementation craft

- Build the main flow's primary states first, not a beautiful default and nothing behind it.
- Pick or produce the key visual asset before laying out text around it, not after the layout is filled.
- **Group with space first, lines last.** Proximity groups; gaps separate; if still unclear, raise font-size or weight contrast. Lines and boxes are reserved for clickable cards, inputs, and panels that genuinely float. No framed blocks inside framed blocks; no line where whitespace already separates; never draw the same separator twice.
- Define colors, font sizes, spacing and radii as a small set of variables first, then reference them everywhere. In existing code, use the project's existing variables and components (Tailwind theme tokens, shadcn/ui) and fix problems at the source - never mix unrelated refactoring into a visual change.
- Content written like a real product: names, numbers and times vary in length; buttons say what happens when pressed. Mock data and unconnected actions go in delivery notes, not on screen; never fake transactions, reviews or metrics.

## Verify with screenshots

Batch changes, then screenshot desktop and mobile widths. Check, in order:

- Console errors, horizontal overflow, broken images, text contrast, too-small text, too-tight line height, inputs that zoom the page on mobile focus, modal buttons requiring scroll to reach.
- After warnings are cleared, actually look: can you name the protagonist and primary action within three seconds; do multi-line headings, body text and narrow-screen wraps overlap, clip or orphan; is the primary action in the viewport on mobile.
- For anything that saves state: save, refresh, read back, then walk the failure path.
- Run type check and lint; full builds and test suites only when asked.

For a new screen or major redesign, have a fresh-context agent review the screenshots against the six lines, then fix from the highest-impact report item down.

## Delivery notes

Write five things: the chosen direction and why; what changed and what was deliberately not done; what motion was added; review results and how the main issues were handled (or why no independent review); where the evidence files are.
