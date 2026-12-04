/**
 * The Master Unsloper - one self-contained prompt that any coding agent
 * can execute on any UI project: it inventories the slop, then redesigns
 * layer by layer until the interface reads as one coherent system.
 *
 * The same ten steps are exported structured (UNSLOP_STEPS) so the page
 * can render them as a checklist a human can follow by hand - each step
 * carries its "why", because steps you don't understand get skipped.
 */

export const UNSLOP_PROMPT = `You are a senior design engineer doing a rescue pass on this codebase's UI.

Your goal is NOT to add new things. Your goal is to remove inconsistency until the whole interface reads like one system, built by one person, on purpose. Work through the steps IN ORDER. Never skip a step, and never fix two layers in the same pass.

STEP 0 - INVENTORY FIRST (you cannot fix what you have not counted)
List every font size, weight and family in use; every distinct button style; every border radius; every spacing value; every color that is not a token; every icon set. Output the list, then continue to Step 1.

STEP 1 - PICK ONE DIRECTION FROM THE PRODUCT ITSELF
Write one sentence: who uses this, and should it feel calm-and-precise or bold-and-expressive? Pin that sentence - every later decision answers to it. Do not invent a brand the product does not have.

STEP 2 - SPACING (before colors: rhythm first, paint later)
Collapse all spacing to one scale (for example 4 / 8 / 12 / 16 / 24 / 32). Related things must sit closer than unrelated things. Fix cramped padding and arbitrary gaps.
WHY: rhythm is what makes a page feel designed instead of assembled.

STEP 3 - COLOR
One accent color, chosen once, used everywhere it matters. No default blue/purple unless the brand owns it. Neutral surfaces for everything else. Delete gradients that are not doing structural work - if two gradients appear on one screen, one dies.
WHY: competing colors and gradients fight the content for attention; that fight is the core of slop.

STEP 4 - BUTTONS
ONE solid fill, ONE height, ONE radius, ONE label style for all primary actions. Demote every secondary action to outline or ghost. Delete any button whose only difference from its siblings is decoration.
WHY: if ten buttons look important, zero do. The primary action must be findable in half a second.

STEP 5 - TYPOGRAPHY
One type scale (for example 12 / 13 / 14 / 17 / 24 / 32). Two weights per surface (400 body, 600 emphasis). One tracked-out uppercase label style where truly needed - nowhere else. Line-height 1.5 for body copy.
WHY: weight chaos reads as noise. Hierarchy comes from size plus weight discipline, not from more weights.

STEP 6 - CARDS, RADII, BORDERS
Same radius family everywhere. Same padding per card size. Same shadow strength. Same border treatment. If two card styles must coexist, that must be a decision - give each one a one-line justification.
WHY: alignment is the cheapest credibility signal a UI can send.

STEP 7 - ICONS AND DETAILS
One icon set, one stroke weight, one size per context. Delete: pulsing blobs, glossy gradient orbs, "New" badges with sparkle emoji, emoji inside labels, uppercase letter-spaced body text, decorative motion with no purpose.
WHY: these are the fastest tells of a generated UI, and they age the fastest.

STEP 8 - COPY
Plain names for things. Kill filler ("Loading your awesome dashboard..."), exclamation marks, and marketing speak inside UI chrome. Empty states say what to do next, not how excited the app is.
WHY: words are interface. Filler copy is slop too.

STEP 9 - INTERACTION STATES
Hover, focus and press states on everything clickable. 150-200ms ease-out transitions; springs only where something physically moves. Touch targets at least 44px on mobile. Re-check contrast (WCAG AA) after every recolor - after, not before.
WHY: a design system that feels dead, or fails contrast, is still slop - just quieter slop.

STEP 10 - VERIFY
Re-run the Step 0 inventory. The delta must be: fewer unique values everywhere, one accent, one button system, one type scale, one radius family. If a change cannot be justified in one sentence, revert it - decoration you cannot explain is slop you just added.

Report what you changed per step, in step order.`;

export interface UnslopStep {
  n: number
  title: string
  action: string
  why: string
}

/** The same ten steps, structured for the human-followable checklist. */
export const UNSLOP_STEPS: UnslopStep[] = [
  {
    n: 0,
    title: 'Inventory first',
    action: 'Count every font, button style, radius, spacing value, non-token color and icon set before touching anything.',
    why: 'You cannot fix what you have not counted.',
  },
  {
    n: 1,
    title: 'Pick one direction',
    action: 'One sentence: who uses this, calm-and-precise or bold-and-expressive? Every later decision answers to it.',
    why: 'A direction taken from the product survives; a borrowed mood board does not.',
  },
  {
    n: 2,
    title: 'Fix spacing',
    action: 'Collapse spacing to one scale (4/8/12/16/24/32). Related things sit closer than unrelated things.',
    why: 'Rhythm is what makes a page feel designed instead of assembled.',
  },
  {
    n: 3,
    title: 'Fix color',
    action: 'One accent, used everywhere it matters. Neutral surfaces otherwise. Gradients that do no structural work die.',
    why: 'Competing colors fight the content for attention - that fight is the core of slop.',
  },
  {
    n: 4,
    title: 'Fix buttons',
    action: 'ONE fill, height, radius and label style for primary actions; everything else demotes to outline or ghost.',
    why: 'If ten buttons look important, zero do.',
  },
  {
    n: 5,
    title: 'Fix typography',
    action: 'One type scale, two weights per surface, line-height 1.5 for body. No twelfth weight.',
    why: 'Weight chaos reads as noise; hierarchy comes from discipline, not variety.',
  },
  {
    n: 6,
    title: 'Line up cards',
    action: 'Same radius family, same padding, same shadow strength, same borders - everywhere.',
    why: 'Alignment is the cheapest credibility signal a UI can send.',
  },
  {
    n: 7,
    title: 'Clean details',
    action: 'One icon set and stroke weight. Delete pulsing blobs, glossy orbs, sparkle badges, emoji labels, purposeless motion.',
    why: 'These are the fastest tells of a generated UI - and they age fastest.',
  },
  {
    n: 8,
    title: 'Fix copy',
    action: 'Plain names, no filler, no exclamation marks. Empty states say what to do next.',
    why: 'Words are interface. Filler copy is slop too.',
  },
  {
    n: 9,
    title: 'Wire states, verify',
    action: 'Hover/focus/press everywhere, 150-200ms ease-out, 44px touch targets, WCAG AA after recoloring.',
    why: 'A system that feels dead or fails contrast is still slop - quieter slop.',
  },
  {
    n: 10,
    title: 'Verify the delta',
    action: 'Re-run the inventory. Fewer unique values everywhere. Any change you cannot justify in one sentence gets reverted.',
    why: 'Decoration you cannot explain is slop you just added.',
  },
]
