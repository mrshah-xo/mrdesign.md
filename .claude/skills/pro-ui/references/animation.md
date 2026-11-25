# Animation Reference

Distilled from Emil Kowalski's design-engineering skill (MIT, https://github.com/emilkowalski/skills). Adapted for this repo's stack.

## The decision framework

Before writing any animation, answer in order:

1. **Should this animate at all?** (frequency table in SKILL.md - never animate keyboard-initiated actions)
2. **What is the purpose?** Spatial consistency, state indication, explanation, feedback, or preventing jarring changes. Not "looks cool".
3. **What easing?** Enter/exit -> ease-out. On-screen movement -> ease-in-out. Hover/color -> ease. Constant motion -> linear. Never ease-in for UI.
4. **How fast?** Press 100-160ms, tooltips/popovers 125-200ms, dropdowns 150-250ms, modals/drawers 200-500ms. UI stays under 300ms.

## Custom curves

Built-in CSS easings are too weak. Define once, reference everywhere:

```css
/* globals.css */
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);        /* strong ease-out for UI interactions */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);    /* strong ease-in-out for on-screen movement */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);     /* iOS-like drawer curve */
```

Find stronger variants of standard curves at easing.dev or easings.co instead of inventing from scratch.

## Springs

Springs simulate physics, have no fixed duration, and maintain velocity when interrupted - ideal for gestures that can change mid-motion.

When to use springs:

- Drag interactions with momentum
- Elements that should feel alive
- Gestures that can be interrupted mid-animation
- Decorative mouse-tracking interactions

Mouse-tracking without a spring feels artificial - interpolate with `useSpring`:

```jsx
import { useSpring, useTransform } from 'motion/react';

const rotation = useTransform(mouseX, (x) => x * 0.1);
const springRotation = useSpring(rotation, { stiffness: 100, damping: 10 });
```

Configuration - Apple's form is easier to reason about:

```js
{ type: "spring", duration: 0.5, bounce: 0.2 }   // recommended
{ type: "spring", mass: 1, stiffness: 100, damping: 10 }  // physics form
```

Keep bounce 0.1-0.3, mostly for drag-to-dismiss and playful contexts. Springs reverse smoothly from current position when interrupted; CSS keyframes restart from zero.

## Component patterns

### Press feedback

```css
.button {
  transition: transform 160ms var(--ease-out);
}
.button:active {
  transform: scale(0.97);
}
```

Applies to any pressable element. Scale subtle (0.95-0.98). `scale()` scales children too - a feature, not a bug.

### Entrances

```css
/* Bad - appears from nothing */
.entering { transform: scale(0); }

/* Good - barely-visible shape + opacity */
.entering { transform: scale(0.95); opacity: 0; }
```

### Origin-aware popovers

Popovers scale from their trigger; modals stay centered.

```css
.popover {
  transform-origin: var(--radix-popover-content-transform-origin); /* shadcn/Radix */
}
```

### Tooltip chaining

First tooltip delays to prevent accidental activation; adjacent tooltips open instantly (skip delay + skip animation) once one is open. This feels faster without defeating the initial delay.

### Interruptibility

Transitions retarget mid-flight; keyframes restart from zero. Any rapidly-triggered element (toasts, toggles) uses transitions, not keyframes.

### The blur bridge

When a crossfade feels off despite good easing/duration, add `filter: blur(2px)` during the transition - it blends the old and new states into one perceived object. Keep under 20px (Safari cost). Combine with scale-on-press for polished state changes.

### Enter states with @starting-style

```css
.toast {
  opacity: 1;
  transform: translateY(0);
  transition: opacity 400ms ease, transform 400ms ease;

  @starting-style {
    opacity: 0;
    transform: translateY(100%);
  }
}
```

Replaces the `useEffect` mounted-toggle pattern. Fall back to a `data-mounted` attribute where unsupported.

## Transforms

- `translateY(100%)` moves by the element's own height - prefer percentages over hardcoded pixels (this is how Sonner positions toasts and Vaul hides drawers).
- `rotateX()`/`rotateY()` with `transform-style: preserve-3d` give real 3D (orbits, coin flips) without JS.
- `transform-origin` defaults to center; set it to match where the trigger lives.

## clip-path techniques

`clip-path: inset(top right bottom left)` "eats" into each side:

- **Tab color transitions**: duplicate the tab list styled as active, clip to the active tab, animate the clip - a seamless color transition individual transitions can never achieve.
- **Hold-to-delete**: colored overlay `inset(0 100% 0 0)` -> on `:active` transition to `inset(0 0 0 0)` over 2s **linear**; on release snap back 200ms ease-out. Asymmetric timing: slow where the user decides, fast where the system responds.
- **Scroll reveals**: start `inset(0 0 100% 0)`, animate to `inset(0 0 0 0)` via `IntersectionObserver` or `useInView({ once: true, margin: "-100px" })`.
- **Comparison sliders**: overlay two images, clip the top with `inset(0 50% 0 0)`, drive the inset from drag position.

## Gestures

- **Velocity-based dismissal**: `Math.abs(distance) / elapsedTime > ~0.11` -> dismiss regardless of threshold.
- **Damping at boundaries** - over-drag moves less the further you go.
- **Pointer capture** during drag; ignore extra touch points after drag begins.

## Stagger

```css
.item {
  opacity: 0;
  transform: translateY(8px);
  animation: fadeIn 300ms var(--ease-out) forwards;
}
.item:nth-child(2) { animation-delay: 50ms; }
.item:nth-child(3) { animation-delay: 90ms; }
.item:nth-child(4) { animation-delay: 120ms; }
```

30-80ms between items. Long delays feel slow. Stagger is decorative - never block interaction while it plays.

## Performance

- Animate `transform`/`opacity` only.
- No `transition: all`.
- Per-frame writes go to `ref.current.style`, not React state.
- Updating a CSS variable on a parent recalculates styles for all children - update `transform` directly on the element instead.
- Motion 14.2+: `x`/`y`/`scale`/`rotate` are hardware-accelerated; before 14.2 use full `transform` strings. Layout animations and `useTransform`-driven values stay on the main thread in every version - under load, switch predetermined motion to CSS.
- WAAPI for programmatic CSS-grade animation:

```js
element.animate(
  [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }],
  { duration: 1000, fill: 'forwards', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }
);
```

## Accessibility

- `prefers-reduced-motion`: fewer and gentler, not zero. Keep opacity/color; remove movement.

```css
@media (prefers-reduced-motion: reduce) {
  .element { animation: fade 0.2s ease; }
}
```

- Gate hover animations: `@media (hover: hover) and (pointer: fine)`.
- Test touch gestures on real hardware, not only simulators.

## Debugging

- **Slow motion**: 2-5x duration or DevTools animation inspector - check colors don't show two overlapping states, easing doesn't start/stop abruptly, transform-origin is right, multiple properties stay in sync.
- **Frame-by-frame** in the Animations panel for coordinated properties.
- **Fresh eyes**: review the next day; slow-motion or frame-stepping reveals what full speed hides.

## Cohesion

Match motion personality to the component. Playful can be bouncier; a professional dashboard is crisp and fast. The whole experience should feel in harmony - easing, duration, design and name. In this repo, the wizard is a professional tool: crisp, fast, no bounce in the pipeline steps.
