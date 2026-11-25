# Stageshow - Faux Product UI

Distilled from Benji Taylor's stageshow skill (MIT, https://github.com/benjitaylor/skills/stageshow). Relevant in this repo whenever a README asset, feature card, hero demo or marketing shot needs a miniature product UI.

## The one idea

**It reads as a real product, simplified to what the viewer needs, framed with intent, and every motion has a cause.**

Five ways it fails:

- **Too much.** Real text in every row, numbers everywhere. The more detail, the more it looks generated.
- **Wireframe.** Two gray blobs and a button - stripped of what made it recognizable.
- **Boxed.** A whole window shrunk into a card with even margins: a screenshot pasted in, not a product shot.
- **Flat.** Every object the same weight in the same bordered card. The eye has nowhere to land.
- **Bland.** A gray window with a cursor, whatever the brief said. The brief's look and energy are the point.

The fix: a full, structured screen in quiet grays, real words only where the story is, placeholder lines elsewhere, room to breathe, a crop that puts the eye where the story is. **Simplify the words, not the context.**

## Restraint

Count the real strings - usually 3 to 7. That is a budget for words, not elements. Filler (bars/placeholder lines) belongs at the edges; gray bars where the eye lands is a fault. An empty corner, a void under a list, rows spread to fill a pane, a window floating on a plate: unfinished, not calm.

## Framing

- One gutter - a full one or well past; only filler bleeds.
- What opens stays in; windows keep their shape.
- The page is the ground: no plate/backdrop behind a hero on a white or dark page, and no window floating whole with air on four sides.
- The window or phone fills at least two thirds of the stage and runs off an edge.
- No dead corners. `unframed` only when explicitly asked.
- Design at the size it will be seen: about 720 x 340 for a hero beside copy, 900-1100 for a full-width hero, 400 x 300 for a card. Never under ~320 wide for a demo. Phone-column demos get a compact redesign at the column's width, not a squeeze.

## Look

Map the product's tokens (from its code or site) to the illustration: light/dark theme, one accent, a fidelity level - `minimal` (all bars), `standard` (words where they carry meaning, bars elsewhere), `realistic` (real content everywhere; at hero scale, or when the subject is a list or page). Use the product's own icons and real chrome. A brief with a style gets that style in full, still built to these rules.

## Motion and choreography

- The story: how it feels to use, a flow, or what the system does. Three to five beats and a payoff, 10-16 seconds. No cursor move you cannot explain.
- Animate the **relationship**, not just the object: a new row carries the rows below it; a surface that resizes never stretches its text.
- Keep exits animating (toggle mounted state, explicit handoffs between elements).
- Beats overlap, groups stagger, the payoff holds, the loop ends where it began or resets with a visible cause.
- Data never rewinds in view without a cause.
- Content **moves**, it does not swap - changing text and values transition, they do not jump.
- Set the poster frame first: most people see only that frame (thumbnail, reduced motion, screenshot). Never a frame caught mid-change; leave the result on screen.

## Quality bar

Build it the way a product designer builds a launch page they will be judged on. Film the loop, not just the still, and step through every press, menu and morph. Fix the largest visible fault first: framing, then hierarchy, then motion, then polish.

Faults that come back every round - check before handover:

- Content that swaps instead of moving.
- Gray bars where the eye lands.
- A plate behind the window, or a window floating with air on four sides.
- Empty bands, cut controls and orphaned shadows.
- Stock AI tells and made-up logos: sparkles, purple, a letter in a colored square.
