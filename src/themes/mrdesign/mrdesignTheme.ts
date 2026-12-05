// MrDesign.md theme for the Astryx design system (welcome guide popup).
//
// Extends the installed `neutral` package theme - muted warm grays close to
// the app's zinc scale - and re-points the accent family at the app's shared
// ink fill (#0d0d0d, static across modes, matching btn-ink and the venom CTA)
// so Astryx primary buttons read exactly like the app's solid CTAs. Type and
// radius follow the app's Apple tracking curve stack and its 12px element
// radius; the welcome dialog overrides its container radius to the popup's
// 24px card corner.
//
// Built artifacts (mrdesign.css / mrdesign.js) sit beside this file; run
// `bunx @astryxdesign/cli@0.7.19 theme build ./src/themes/mrdesign.ts` after
// editing, then `theme add mrdesign` keeps src/astryx-themes.ts current.

import { defineTheme } from '@astryxdesign/core'
import { neutralTheme } from '@astryxdesign/theme-neutral'

// The app's body font: SF Pro on Apple devices, self-hosted Inter (next/font
// variable --font-inter, defined on <html>) as the closest open substitute.
// Family and fallbacks are set separately inside defineTheme below.

export const mrdesignTheme = defineTheme({
  name: 'mrdesign',
  extends: neutralTheme,
  // One ink for primary actions in both modes, like the app's btn-ink.
  // Direct token overrides: `color: { accent }` seeds are ignored when
  // extending a pre-resolved package theme, so the accent pair is set
  // explicitly (on-accent stays white text on ink in both modes).
  tokens: {
    '--color-accent': 'light-dark(#0d0d0d, #0d0d0d)',
    '--color-on-accent': 'light-dark(#ffffff, #ffffff)',
  },
  typography: {
    body: {
      family: '-apple-system',
      fallbacks:
        'BlinkMacSystemFont, var(--font-inter), system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
    },
    heading: {
      family: '-apple-system',
      fallbacks:
        'BlinkMacSystemFont, var(--font-inter), system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
    },
    code: {
      family: 'ui-monospace',
      fallbacks:
        "'SF Mono', SFMono-Regular, Menlo, var(--font-geist-mono), Consolas, monospace",
    },
  },
  radius: { base: 12, multiplier: 1 },
  components: {
    dialog: {
      base: { borderRadius: '24px' },
    },
  },
})

export default mrdesignTheme
