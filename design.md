# GSTR-9 Desk · Design system

Taken from the tool's own CSS (`:root` variables in `index.html`), so new screens match the old ones. Use the variables, never raw values. A dark theme overrides the same variables, so anything built on them works in both themes.

## Colours
| Role | Variable | Light value | Use |
|---|---|---|---|
| Page | `--bg` | #F4F6FA | page background |
| Surface | `--card` | #FFFFFF | cards, panels |
| Text | `--ink` / `--ink2` | #0F172A / #334155 | headings / body |
| Muted text | `--mut` / `--mut2` | #556275 / #5E6A7C | hints, labels, sources |
| Lines | `--line` / `--line2` / `--rule` | #E8ECF2 / #F1F4F8 / #CBD5E1 | borders, dividers |
| Sidebar | `--rail` / `--rail2` / `--rail-ink` | #0F172A / #1E293B / #94A3B8 | left rail |
| Accent | `--acc` (hover `--acc-hover`, edge `--acc-edge`, text on it `--on-acc`) | #4F46E5 | the ONE primary action, "you are here" |
| Accent tint | `--acc-bg` / `--acc-border` | #EEF0FF / #C7CBFB | selected step, focus areas |
| Info | `--info` / `--info-bg` | #2563EB / #EFF5FF | neutral notes |
| Done | `--ok` / `--ok-bg` | #047857 / #ECFDF5 | done, agrees |
| Check | `--warn` / `--warn-bg` | #A14A07 / #FFF7E8 | needs your look |
| Fix | `--bad` / `--bad-bg` | #BE123C / #FFF1F3 | wrong or missing; a difference |
| Inputs | `--inp` / `--inp-line` | #FFFFFF / #D6DCE5 | input fields |

Rules: one accent per screen region. Status colours mean status only (Fix = red, Check = amber, Done = green), never decoration. No gradients, no glows.

## Typography
Font: `--font` (Geist, embedded, then Inter, Segoe UI, system-ui) for body; `--font-head` (Space Grotesk, embedded) for headings; `--font-mono` (Geist Mono, embedded) only for codes such as GSTIN, HSN, ARN and file paths. All three are SIL OFL 1.1, Latin subsets with the ₹ sign.
Primary accent: `--acc` #3525CD (light), #818CF8 (dark). The Stitch theme block (`<style id="stitchTheme">`, last in `<head>`) holds these overrides.
Scale for new elements: 11.5 (labels, sources) · 12.5 (secondary text) · 13 (body) · 14 (emphasis, buttons) · 16 (card titles) · 20 (page titles). Weights 400 / 600 / 700.
Amounts: `font-variant-numeric: tabular-nums`, ₹ with Indian grouping (12,34,567.00), right-aligned in tables.

## Spacing
Scale: 4 · 6 · 8 · 10 · 12 · 16 · 24 · 32 px. Inside cards 12–16; between cards 16; between a label and its value 4–6.

## Shape and depth
Radius: `--radius` 10px (inputs, buttons, small cards) · `--radius-lg` 14px (cards, panels) · 999px (pills, counters).
Shadow: `--shadow` for cards; `--shadow-hi` only on the primary button on hover. Focus ring: `0 0 0 2px var(--card), 0 0 0 4px var(--acc)`.
Borders: 1px `--line`.

## Motion
Easing `--ease` (cubic-bezier(.4,0,.2,1)). Hover and colour 150–200 ms; panels and steps sliding in 250–300 ms; number changes 200 ms. Always honour `prefers-reduced-motion` (no movement, instant changes).

## Components (existing; reuse before making new ones)
Buttons: primary (accent, one per step), secondary (outline), ghost, small (`.sm`). Cards (`.card`, `.card-title`). Hints (`.hint`). Pills/tags (`.pill`, `.tag-o`). Tables (`.g9`). Checks list items (fix / check / info). Details/summary for "Why?".

## Writing
Purpose first: open with why, in one or two short sentences. Then the figure, then what to do.
Short sentences (aim under 20 words, never over 25). Plain words; a tax term is underlined with its meaning on hover.
Every legal point names its section, rule or notification. Never show a figure the tool did not read or compute; say what is missing instead.

## Not allowed (anti-slop)
Emoji as icons; decorative gradients or glows; stock filler text; cards inside cards inside cards; centred paragraphs; more than one accent colour; animation that delays the user; vague buttons ("Submit", "Click here") — say what happens ("Download GSTR-9 JSON").

## Shared parts (the block marked "One component set" in `index.html` has the last word)
One primary button (flat indigo), one secondary (white, 1px line), quiet links in indigo. Pills are flat: no dot, no border, no capitals. Tables sit in a 1px rounded box with a shaded head. Cards have a line and no shadow. Never add a second style for any of these.
