---
name: ui-ux-guide
description: "Project-independent UI/UX rules. Use whenever creating, editing, designing, or reviewing any user-facing surface (pages, forms, modals, components, dashboards, dialogs, panels, tables, cards, paywalls, anything that renders). Covers the reuse procedure, token discipline, dark-mode elevation (higher is lighter), type styles and casing, scannable layout (edge-locked alignment, relative emphasis, container nesting, row differentiation, spacing by relationship, control heights), tabular numbers, touch target size, optimistic-update policy, required button/input states (bordered-control hover, translucent hover and selected tints, footer action order), feedback and wait-time UX, menu motion, modern CSS (floating panels, anchor positioning, scroll-margin, scroll-snap, `:user-invalid`, `:focus-visible`, the `lh` unit, `field-sizing: content`, `text-box` trim, `corner-shape`, `color-scheme`, subgrid, container queries), rendered-UI verification, dashboard density, status color strength, behavioral design, paywall structure (one offer, annual default, trial over discount), product loops, onboarding that sets the product up instead of explaining it, purpose before pattern (every part borrowed from another product answers a question in this one, Tesler's law), premium feel (undo, error recovery, cross-screen consistency, linked records and hover previews instead of sidebar round trips, designed failure/offline/empty states, breaking the product on purpose), reading intent (when a click should wait, submenu aim triangles, tooltip warm-up, drag auto-scroll, act-then-undo over confirm modals, escalating destructive buttons, autosave, commit on release), trust around money (looking established, fees shown before payment, irreversible-loss warnings, designed transaction status screens, freeze and hide-balance switches, reachable human support), and cards (layout before the box, nested corner radius handed down from the container, padding against radius, image fallbacks, browse cards that win the click, cards versus rows, pricing-card emphasis and alignment, answering the worry beside the button). Pair with the project's `design-system` skill when one exists; it names the tokens, components and commands."
---

# UI/UX guide

These rules hold in every project. The project's own specifics (token names, component library, icon registry, verification commands, dev server) live in its `design-system` skill. Read both before touching UI. When they disagree, the project skill wins, because it describes code that actually exists. Section numbers match between the two skills, so §6 means the same topic in each.

## 0. Procedure (run every time you touch UI)

Do these in order before writing any markup:

1. **Inventory existing components.** List the project's component directory and name the candidates you'll reuse. If something close exists (modal, card, data table, empty state, async button, dropdown, action menu, spinner), reuse it instead of reinventing it.
2. **Inventory existing tokens.** Colors, radii, shadows, widths and z-indexes live in the project's token file. If a value isn't there, find the closest token or add a new one to that file. Never inline a literal in a component.
3. **Pick a canonical reference.** Find the closest existing surface that does something similar and mirror its shape (layout file, data loading, mutation pattern).
4. **Answer four questions.** Why would someone open this? What are they in the middle of when they do? What will they want to know or do next? What are you leaving out? Parts that come from the project's own canonical reference (step 3) stay, so screens stay consistent (§18 One structure per job). Depart from the reference only when it is itself poor, and say so in the plan. Every element taken from another product has to answer one of the questions in this product. One that answers none is copied form, so drop it (§15 Purpose before pattern).
5. **State the plan in one or two lines** before editing: components used, tokens used, reference file, and what you're leaving out. Then edit.

Skip 1 to 3 and you will invent duplicate components and styles. A lint hook can block a hex literal. Nothing blocks a second modal, so that part is on you. Skip 4 and you build the average of every app you've seen.

## 1. Reuse rules (hard)

- **Components.** Import shared components through the project alias. Never reimplement a modal, card or table because the existing API "almost fits". Extend the component (add a prop) before forking it.
- **Styles.** Nest selectors. Where the framework scopes CSS per component (Svelte, Vue SFCs, CSS modules), use relative selectors (`button { ... }`, `.row > .item`), because redundant class names add noise. Keep class names minimal (`.row`, `.actions`, not `.lead-detail-panel-actions-row`).
- **Icons.** One icon registry per project. No inline SVG icons in pages or ordinary components. Illustrations are drawings, not UI, and may be the exception; the project skill says where they live. One stroke style across the set; filled icons only for media controls and ratings. Size follows the control: 20px in medium fields, 16px in buttons, select triggers and compact controls. Icons rest in the subtle text color and darken to the muted text color when their control is hovered or active.
- **Subpage navigation.** Prefer breadcrumbs over a single "Back" link on detail pages and subpages. Breadcrumbs show the full path and the current item. Keep a bare back link for flows whose parent has no stable URL, like a wizard step.
- **People get faces.** Whenever you render a person who belongs to the workspace (list row, table row, detail header, assignee or owner field, comment or activity byline, a picker where one is selected), put an avatar next to their name. Never a bare name string. Show the uploaded photo when there is one and fall back to colored initials. In a selection control the avatar goes in the trigger (current selection) and in each option. Small in dense rows and options, medium in lists, large in detail headers.

## 2. Design tokens (use them, don't invent)

- Every color, radius, shadow, width, z-index and duration comes from a token. No hex, `rgb()` or `hsl()` literal in a component. If a color genuinely doesn't exist yet, add the token first.
- **Never set `z-index` to a magic number.** Use the project's layer scale. If you need a new layer, add it to the scale.
- **Dark mode comes from the tokens.** Don't hardcode a value that has to change with the theme.
- **In dark mode, higher is lighter.** Shadows barely show on a dark background, so dark mode shows height with lightness. The page is dark grey, never black. A card is one shade lighter, something sitting on a card (a selected tab) lighter again, and popovers, menus and dialogs lightest. Recessed wells inside a card (code blocks) go a shade darker than the card. Give each element the surface token for its height instead of reusing the card token everywhere. Dark-mode borders are translucent white, so one border token reads the same on every level.
- Deriving a one-off variant from a token is fine (§11 relative colors). A near-duplicate literal is not.

## 3. Typography (use existing styles, don't override)

- **Never override `font-size` on a heading.** Use `<h1>` to `<h6>` semantically and let the global ramp size them. Pick the right tag instead.
- One font family, loaded globally, never imported in a component. Prefer a self-hosted font so first paint never waits on a third-party stylesheet.
- For meta text, captions and muted text, use the project's text utilities. If you need a non-heading size that no utility covers, add a utility to the global stylesheet rather than inlining it.
- **Text styles set every property at once.** A named text style bundles size, line height, letter spacing and weight. Use it whole, and never stack a separate font-size, line-height, letter-spacing or weight utility on top of it. Letter spacing tightens as size grows (slightly negative on large text, zero on small), and line heights land on the 4pt grid (§4).
- **Numbers people compare use tabular figures** (§14 Numeric columns).
- `text-wrap: balance` on headings and `text-wrap: pretty` on paragraphs belong in global CSS. Don't re-declare them per component, and don't fight them with manual `<br>` or fixed widths.
- **Buttons use sentence case** ("Save changes"). **Titles use title case** ("Lead Details").
- **No all-caps text.** Never set words or sentences in capitals, typed or through `text-transform: uppercase`. That includes eyebrows, badges and table headers. Acronyms, codes and initials (API, LAX, #FFFFFF) keep their normal form.

## 4. Layout & spacing

Nobody reads a screen top to bottom. A user arrives with one question ("when is this due?", "who owns this?", "what do I owe?") and hunts until they find it, then acts. Layout's job is to make that answer reachable in one scan, not to look tidy. Every rule below serves the hunt.

- **4pt grid.** Every padding, margin, gap, offset and size is a whole multiple of `0.25rem`: `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.25rem`, `1.5rem`, `2rem`, `2.5rem`, `3rem`. Never `0.3rem`, `0.375rem`, `13px`. Only 1 or 2px hairlines (borders, rings, underlines) sit off the grid.
  - **Pick the gap by how related two things are.** Inside a control (icon to label, control padding): `0.5rem` to `1rem`. Between related items or fields: `1rem` to `1.5rem`. Card padding: `1.25rem` to `1.5rem`. Between page sections: `2rem` to `3rem`.
  - **Control heights come from one scale**: `2.5rem`, `2.25rem`, `2rem`, `1.75rem` (40, 36, 32, 28px). The default control takes one size and compact controls step down from it. Touch screens get taller controls (§6).
- **Edge-lock, don't center.** Read a receipt: item names flush left, prices flush right, nothing floating in the middle. Do the same for any row that pairs a thing with its value (list item + status, field + amount, name + timestamp, label + count): `display: flex; justify-content: space-between`, or a grid whose trailing column is `text-align: right`. Two hard edges give the eye two reliable scan columns, which is exactly why a receipt needs no dividers, leader dots or boxes. Centered text inside a row or card body destroys both edges and makes the user re-find the start of every line. Center only genuinely standalone content: an empty state, a modal's single confirm action, a marketing hero.
- **Alignment instead of decoration.** When a block reads as unstructured, the fix is almost always alignment, not a divider, border, or extra padding. Line up the left edges, line up the right edges, share a baseline. Add a rule line only when two adjacent groups must be separated and spacing genuinely cannot do it.
- **Hierarchy via size and weight**, not color. Primary actions are larger or filled; secondary ones are smaller or outlined. The one exception is a selection state: the recommended or selected card in a set may carry an accent border and the lighter background, next to the only filled button (§21 Pricing cards).
- **Emphasis is relative, never absolute.** An element stands out only by contrast with its immediate neighbors. A filled accent button among five other filled buttons is invisible; the same button beside plain text links is unmissable. To emphasize something, demote what surrounds it (sibling actions become ghost or text buttons, sibling weight drops to normal, sibling color drops to the muted text color) rather than piling more weight onto it. One primary emphasis per view: if two things shout, neither does.
- **Whitespace groups.** Related items sit together (small gap); groups are separated (larger gap or divider).
- **Dissolve containers.** A card inside a card inside a panel is borders on borders, and every nesting level costs padding and adds a line to parse. Prefer one container whose internal structure comes from rows and columns: a single border divider between rows, or a column gap, does the job a nested card was doing. Rule of thumb: at most one level of visible container (border, background, or shadow) at a time, and inside it, structure with alignment, spacing, and dividers. A nested card that exists only to group two fields should be deleted and grouped with spacing.
- **Container widths** come from width tokens. Don't pick an arbitrary `max-width: 980px`.

## 5. Optimistic updates (default for all mutations)

Optimistic is the default. The UI shows the result of a mutation immediately, then reconciles with the server. On success real data replaces the placeholder. On failure the placeholder rolls back and the user gets an error (§7).

- Use the framework's built-in optimistic mechanism when it has one; the project skill names it. Don't build a local state mirror with a hand-written rollback, and don't reload the whole page after a mutation when you can refresh the queries it touched.
- Refresh every view that reads the changed data, not only the one the user acted in (§17 Multiplayer).

### When NOT to use optimistic

- **Money-affecting actions** (payments, invoice send, refund): show a deliberate spinner; see §6 reassurance delay.
- **Multi-step flows** where the user waits on confirmation (auth, MFA enrollment).
- **Server-generated IDs the user immediately needs**: the placeholder holds fake data, so if the next interaction depends on the real ID, race conditions follow. Use a real spinner.
- **Irreversible actions** (hard delete, bulk send, anything with no undo): deliberate, behind a confirm step (§19). A soft-deleted item is reversible, so it can disappear at once with an undo toast.

### Forms

Prefer forms that submit without JavaScript and enhance when it loads. Express validation as native constraints first (§11 Validation styling).

## 6. Buttons & inputs: required states

Every interactive element has all four states. Use the project's async button component for async actions; a plain `<button>` is only for instant actions. Global button styles give you the base, so don't reset them.

- **Default**: resting.
- **Hover**: `:hover` change (background, brightness).
- **Active/pressed**: `:active` feedback.
- **Disabled**: `disabled` attribute plus a visible `cursor: not-allowed; opacity: 0.6`.

Inputs additionally need:

- **Focus**: a visible ring, never removed. Buttons, links, triggers, cards and other click targets style `:focus-visible` only, never bare `:focus`, so Tab draws the ring and a mouse click does not (§11 Focus rings). Text inputs, textareas and selects may keep `:focus`, since browsers treat every text-field focus as visible anyway.
- **Error**: danger-colored border, danger-colored text, and a descriptive message below the field.
- **Warning**: warning-colored border for soft issues.

**Bordered controls keep their fill on hover.** Text fields, selectable tiles, select triggers and outline buttons stay their resting color on hover, and only the border darkens one step. A grey fill on a field reads as disabled, so hover never uses one. Borderless controls (ghost buttons, menu items, rows) take the hover tint (§11 Hover and selected tints).

**Touch-size controls.** On a coarse pointer, buttons, fields and select triggers grow to at least 44px tall, and icon buttons to 44px square. Key it on `@media (pointer: coarse)`, not on viewport width: a narrow desktop window still has a mouse, and a tablet in landscape still has a finger.

**Validation errors look the same everywhere.** Error styling lives in the global stylesheet, keyed on `:user-invalid` and `aria-invalid="true"`, plus one message class. Express the rule as a native constraint first (`required`, `type="email"`, `pattern`, `min`/`max`, `minlength`) and the border needs no JS at all. For a rule no constraint can express (slug availability, cross-field checks) and for the message text itself:

- Set `aria-invalid="true"` on the input and render the message right below it.
- Gate the JS error on a `touched` flag set on blur (plus a submit attempt), so errors never appear while the user is still typing a first-pass field. That is the timing `:user-invalid` gives native constraints for free.
- Derive the message from validity instead of storing it.
- Local error styles in a component are a smell. Add the rule to the global stylesheet so every form matches.

**Reassurance delay**: critical confirmations (payment submit, "delete account") hold the loading state for at least 1s even if the response is faster, because instant success on a big action feels wrong.

**Footer actions sit on the right.** In a dialog or card footer the actions are right-aligned. Cancel is a neutral outline button, and the confirm is the filled primary, furthest right, where the eye finishes the row. A standalone dialog with a single action may center it (§4 Edge-lock).

## 7. Feedback (every action gets a response)

- **Toasts** for errors, high-stakes successes, and Undo after an action that ran without a confirm step (§19).
- **Inline confirmation** (e.g. "Saved" near the field) for low-stakes saves.
- **Empty states** carry a clear next action. Never an unexplained blank panel.
- **Loading**: skeleton shimmer that matches the final layout, then spinner, then text, in that order of preference.

## 8. Wait-time UX

- **Predictive load**: start fetching as soon as intent is clear (hover, focus, route prefetch). Request deduplication keeps an early start cheap.
- **Streaming reveal** for AI or generated content, word by word or block by block. It builds trust; instant output feels untrustworthy for generative work.
- **Progress that accelerates**: bias the progress bar so it feels faster near the end.
- **Occupy the wait**: status text that changes ("Connecting…" → "Loading messages…" → "Almost done…") beats a static spinner on waits over 2s.
- **Explain the wait.** An unexplained wait feels longer than an explained one (Maister, 1985). Say why it's waiting and what comes next, and show countable progress as a count ("2 of 8 confirmations") instead of an indeterminate spinner. Money states get their own screens (§20).

## 9. Depth & overlays

- **Shadows sparingly.** The small shadow for cards, the medium one for menus, the large one only for top-of-stack modals. Higher blur with lower opacity reads as subtle.
- **Card depth via a lighter background**, not a bigger shadow. The card the user acts on gets it; a box that only separates information gets a thin border (§21). In dark mode lightness carries all of the depth (§2 higher is lighter).
- **Text over images**: a gradient (`linear-gradient(to top, <overlay token>, transparent)`) or progressive blur. Never a flat black tint, and use overlay tokens, not raw rgba.

## 10. Micro-interactions

- The default transition token (around 150ms) for state changes. Slower (200 to 350ms) for entrance and exit, faster (around 60ms) for hover.
- Confirm actions with motion: a chip slides in, a row briefly highlights in the light accent color, a checkbox checks with a tick animation.
- Don't animate everything. Animate the thing the user just changed.
- Wrap decorative motion in `prefers-reduced-motion: no-preference`, or the project's motion mixin, so reduced-motion users don't get it.
- **Menus grow from their trigger.** A popover, menu or select panel opens from the trigger's side (`transform-origin` set from the anchor), starting at scale 0.97 and transparent, in about 150ms. It closes faster, about 120ms, because the user has already decided and is waiting on what's underneath. Under reduced motion the panel fades instead of scaling. Removing the transition altogether makes it blink in and out.
- **Staggered reveal plus hover.** When an element has both a staggered scroll-reveal and `:hover` transitions (a card that fades in and lifts on hover), carry the stagger delay only on the entrance properties. Putting it on `transition-delay`, or on the whole shorthand, delays hover by the entrance delay and makes it feel laggy:
  ```scss
  transition:
    border-color var(--tt) ease-in-out,
    box-shadow var(--tt) ease-in-out,
    transform var(--tt) ease-in-out,
    opacity var(--tt-large) var(--stagger-delay, 0ms) ease-out,
    translate var(--tt-large) var(--stagger-delay, 0ms) ease-out;
  ```

## 11. Modern CSS & HTML (prefer native, high support)

These have broad browser support, so reach for them before JS or extra markup. They cut bundle size, remove layout-shift JS, and stay consistent with the token system.

### Floating panels: one shared mechanism

Every dropdown, listbox, action menu and autocomplete list hangs off its trigger through one shared mechanism: the project's popover utility when it has one. Whatever it is, it must:

- escape clipping ancestors (portal to `<body>` or the top layer)
- place under the anchor, flipping above and clamping to the viewport when it would not fit
- follow the anchor on scroll and resize
- dismiss on outside click and Escape, and cooperate with modals (Escape closes the panel, not the modal underneath)
- keep a submenu open while the pointer travels toward it along the aim triangle (§19)

Never hand-roll `position: absolute` plus a window click listener in a component. Without a shared utility, CSS anchor positioning is the native starting point, with no `getBoundingClientRect` and no scroll listeners:

```scss
button {
  anchor-name: --row-trigger;
}
.menu {
  position: fixed;
  position-anchor: --row-trigger;
  position-area: bottom span-right;
  position-try-fallbacks: flip-block;
}
```

Test it inside a modal before adopting it. The native `popover` attribute renders in the top layer, which puts the panel above an open modal and can change dismissal order.

### Tooltips: labels you can see

Every icon-only button, and every truncated or abbreviated label, has an `aria-label`, and that label is also visible on hover and focus through the project's tooltip mechanism. A bare `aria-label` is invisible to mouse and keyboard users, so pair the two. Add tooltips liberally on icon buttons. An unlabeled icon button, or one whose label never shows, is a defect.

Never use the native `title=""` attribute for this: it is slow to appear, unstyled, invisible to keyboard focus, and useless on touch. Prefer a tooltip that reads its text from `aria-label`, so one string labels the control for screen readers and for sighted users.

### `currentColor`: sync borders and icons to text

`currentColor` resolves to the element's `color`. Use it for borders and SVG strokes or fills that should track the text color, so you don't thread a second token through. Icons that inherit `currentColor` match adjacent text automatically: set `color`, not `fill`.

```scss
.tag {
  color: var(--accent);
  border: 1px solid currentColor;
}
```

This reduces token plumbing; it doesn't replace tokens. The source `color` still comes from a `var(--*)`.

### Relative colors with OKLCH: derive variants from a token

When you need a one-off variant of an existing token (a slightly lighter hover, a faded fill), derive it instead of adding a near-duplicate literal:

```scss
.card:hover {
  background: oklch(from var(--accent) calc(l + 0.05) c h);
}
```

Prefer an existing light/dark variant token when one fits. Derive only when none does, and if you derive the same variant repeatedly, promote it to a real token.

### Hover and selected tints: translucent, one step apart

Draw hover and selected backgrounds as a translucent tint of the text color, not a solid grey. A solid grey picked for a white card turns muddy on the page background and vanishes on a popover. A tint darkens whatever sits under it in light mode and lightens it in dark mode, so one token works on every surface level.

```scss
:root {
  --hover: color-mix(in srgb, var(--fg) 4%, transparent);
  --selected: color-mix(in srgb, var(--fg) 8%, transparent);
}
```

Dark mode usually needs a slightly higher percentage (around 6% and 12%). Selected stays a step stronger than hover, so a hovered row never looks chosen, and in a menu the highlighted item stays a step below the chosen one. Bordered controls don't take the tint (§6).

### Native controls follow the theme: `color-scheme`

Set `color-scheme` on the root to match the active theme. Without it a dark page keeps light scrollbars, light native form controls and date pickers, and a white default canvas that flashes before the styles load.

```scss
html {
  color-scheme: light;

  &.dark {
    color-scheme: dark;
  }
}
```

An app that follows the OS with no theme toggle sets `color-scheme: light dark` once.

### Fragment jumps: `scroll-margin` on the target

An anchor link (`href="#invoices"`, a docs TOC, a "See how it works" button) scrolls its target flush to the top edge, underneath any sticky header. Offset the target, not the scroll: set `scroll-margin-block-start` on the element the fragment points at. A global `:target { scroll-margin-block: 5ex }` is a good fallback; a surface with a sticky bar sets a larger value on its own anchorable elements, sized from the bar.

```scss
section[id] {
  scroll-margin-block-start: calc(var(--header-height, 3.5rem) + 1rem);
}
```

`scrollIntoView()` honors `scroll-margin` too, so the same rule covers programmatic jumps. Never subtract a header height in JS (`window.scrollTo(top - 64)`). Style the arrival with `:target` (`li:target { color: var(--fg) }`) rather than a class toggled by a hash listener.

### Scroll snapping: `scroll-snap-type` + `scroll-snap-align`

A horizontally scrolling strip (tab bar, filter chips, card carousel) should come to rest on an item edge, not mid-item. The scroll container takes `scroll-snap-type`, each item takes `scroll-snap-align`, and `scroll-padding` keeps the snapped item clear of the container's own padding or a fade mask.

```scss
.strip {
  overflow-x: auto;
  scroll-snap-type: x proximity;
  scroll-padding-inline: 0.5rem;

  > * {
    scroll-snap-align: start;
  }
}
```

- **`proximity`** for tab and chip strips, and for full-width columns the user may want to stop between. It snaps only when the user stops near an edge, so a long fling still lands freely.
- **`mandatory`** only for one-item-per-view carousels, with `scroll-snap-stop: always` so a fast swipe advances one item.
- Skip snapping on a strip whose JS scrolls a child into view with `block/inline: "nearest"`: the snap re-aligns the child to its start edge and fights the script.

### Validation styling: `:user-invalid`, never `:invalid`

`:invalid` matches on first paint, so an empty `required` field is red before the user has typed anything. `:user-invalid` (and `:user-valid`) match only after the user has changed the value and left the field, or tried to submit.

```scss
input:user-invalid {
  border-color: var(--danger);
}
```

Put the constraint in the markup (`required`, `type`, `pattern`, `min`/`max`) and the border follows with no `touched` state. Keep `aria-invalid` plus the message class for the message text and for rules that are not native constraints (§6). Never style bare `:invalid` or `:valid`.

### Focus rings: `:focus-visible`

`:focus-visible` matches when the browser judges the focus should be shown: keyboard navigation, programmatic focus after a key press, and every focus on a text field. A mouse click on a button does not match. Style rings there, and a click never flashes an outline while Tab always shows one.

```scss
.trigger {
  outline: 0 solid color-mix(in srgb, var(--accent) 50%, transparent);

  &:focus-visible {
    outline-width: 3px;
  }
}
```

`outline: none` is allowed only when a `:focus-visible` rule on the same element, or a `:has()` rule on its wrapper, draws a replacement indicator. `&:focus, &:focus-visible` on a button is the old workaround; drop the `:focus` half.

### Line-based sizing: the `lh` unit

`1lh` is the element's own computed line height. Size anything measured in lines with it (a textarea's minimum, a clamped preview, a button's minimum height), so the box follows font-size and line-height changes instead of drifting from a hard-coded `rem`.

```scss
button {
  min-height: calc(1lh + 1rem + 2px); /* one line + block padding + border */
}
.preview {
  max-height: 3lh;
  overflow: hidden;
}
```

Controls use `box-sizing: border-box`, so add the block padding and border to the line count, as above. Never approximate lines with `em` (`min-height: 5em` is neither five lines nor any stable number of them).

### Auto-growing fields: `field-sizing: content`

`field-sizing: content` sizes a textarea (or input) to its value as the user types, with `min-height`/`max-height` as the bounds; past the max it scrolls. Baseline since Firefox 152 (June 2026); an older browser ignores it and shows a normal fixed textarea.

```scss
textarea {
  field-sizing: content;
  min-height: calc(3lh + 1rem + 2px);
  max-height: calc(16lh + 1rem + 2px);
}
```

- `rows` is ignored under `field-sizing: content`. Set the minimum with `min-height`. A one-line field sets `min-height: 1lh` or turns the minimum off, and an inline editor lifts the cap with `max-height: none`.
- Never write a resize script (`style.height = scrollHeight + "px"` on input).

### `:has()`: style a parent from its children

Style a container based on what it contains, with no extra class threaded from JS. Keep selectors relative (§1).

```scss
.card:has(.badge) {
  border-color: var(--accent);
}
```

### `:not()`: exclude from a selector

Drop the special-case override. Instead of bordering every item and then resetting the last, exclude it up front:

```scss
.row:not(:last-child) {
  border-bottom: var(--border);
}
```

Combine with `:has()` for precise targeting (`.list:not(:has(.item))` means empty), though a real empty state should use the empty-state component (§7).

### Offscreen sections: `content-visibility: auto`

`content-visibility: auto` tells the browser to skip style, layout and paint for an element while it is offscreen, and to render it just before it scrolls into view. On a long page built from independent chunks (feed items, blog stories, docs sections, settings groups), it cuts the rendering cost of initial load by 50% or more, the figure the [web.dev article](https://web.dev/articles/content-visibility) expects. Its travel-blog example dropped rendering time from 232ms to 30ms. Less rendering work on the main thread can also help INP. Baseline Newly available since September 15, 2025, in all three major engines (Chrome 85, Firefox 125, Safari 18). A browser without it renders everything, as before.

```scss
.story {
  content-visibility: auto;
  contain-intrinsic-size: auto 600px;
}
```

- **Always pair it with `contain-intrinsic-size`.** An offscreen element lays out as if it were empty, so with no placeholder size it collapses to 0 height and the scrollbar jumps as sections render in. `auto 600px` starts from the estimate, then remembers each section's last rendered size, so scrolling back up doesn't snap it back to the estimate. Pick the estimate from the typical rendered height.
- **Chunks, not rows, and nothing above the fold.** Put it on the repeating section. Content that is on screen at load has nothing to skip.
- **It contains the element.** It always gets layout, style and paint containment. Descendants can't paint outside its box, and absolutely positioned children anchor to it. A menu, tooltip or badge that overflows a section gets clipped unless it renders in the top layer through the shared floating-panel mechanism.
- **Don't measure skipped subtrees.** Reading `getBoundingClientRect()`, `offsetHeight` or similar on content inside a skipped section forces the browser to render it, which throws away the saving.
- **Accessibility.** Offscreen content stays in the DOM and the accessibility tree, so find-in-page, fragment links (§11 Fragment jumps) and screen readers still reach it. The flip side is that a landmark hidden with `display: none` or `visibility: hidden` inside a skipped section shows up in the accessibility tree until the section renders. Give it `aria-hidden="true"` as well.
- **It is not virtualization.** Every node still exists, so DOM size and memory stay the same. It fits hundreds of heavy sections. For thousands of rows, use the project's virtual list.

`content-visibility: hidden` keeps an element unrendered even when it is on screen, and keeps its rendering state cached. Use it for inactive SPA views and tab panels that stay mounted. Showing one again skips the full re-render that `display: none` forces, because `display: none` throws the rendering state away. Facebook measured back navigations up to 250ms faster this way. `visibility: hidden` is no substitute, since the element still takes up space and the browser keeps updating its rendering while hidden.

### Optical padding: `text-box`

Every line of text sits in a box taller than its letters, and half the leading lands above the first line and below the last. Give a card equal padding on all four sides and the top and bottom still look larger than the sides. `text-box: trim-both cap alphabetic` trims the first line down to the cap height and the last line to the baseline, so the padding you set is the padding you see. Baseline 2026, newly available since August 2026. An older browser keeps the leading, which is how the card looks today.

```scss
.card > .body {
  padding: var(--pad);
  text-box: trim-both cap alphabetic;
}
```

Put it on the padded block whose edges you want even, not globally. On every paragraph it would also shrink the gaps between stacked blocks.

### Smoother corners: `corner-shape`

`corner-shape: squircle` draws a corner whose curve eases in, like Apple's app icons, instead of a circular arc. `border-radius` still sets the size, so the radius token stays the source. As of December 2026 Chrome and Edge 139+ ship it, Safari has it in beta and Firefox doesn't. Every other browser draws the normal round corner, so it is a safe enhancement. It is a brand decision like the radius itself (§21), so set it in the global layer beside the radius tokens, never per component.

### Shared rows across sibling cards: `subgrid`

When cards in a row must line up internally (plan name, price, button and features at the same heights in every pricing card), let each card borrow its parent's row tracks. `margin-top: auto` only pushes the last element down. Subgrid aligns every row.

```scss
.plans {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 1rem; /* between cards and between wrapped lines */

  > .plan {
    display: grid;
    grid-row: span 4; /* name, price, button, features */
    grid-template-rows: subgrid;
    row-gap: 0.75rem; /* inside the card, overrides the parent's */
  }
}
```

Each wrapped line of cards gets its own four tracks, so this keeps working when the grid drops to one column. Baseline since 2023.

### Components that fit their slot: container queries

A card that changes layout with the viewport breaks when the same card sits in a sidebar on a wide screen. Query the space the card was given instead. `container-type: inline-size` on the card makes it the container, and its children respond to its width. Baseline since 2023.

```scss
.card {
  container-type: inline-size;

  > .body {
    display: grid;
    gap: 0.75rem;

    @container (min-width: 32rem) {
      grid-template-columns: 2fr 3fr;
    }
  }
}
```

An element can't query its own size, so style the card's children, not the card.

## 12. After editing

1. Run the project's checks once, at the end of the task. The project skill names them.
2. **Look at the rendered UI.** Never claim a surface works from the code alone.
   - Take an accessibility snapshot first. It proves structure, labels and states as text without spending an image, and its element ids drive hover, click, fill and keypress, so interaction states (hover, open menu, filled form, error) are reachable in the same session. Check the console for runtime errors.
   - Then one screenshot per size: `1920x1080` desktop, `1280x800` laptop, `390x844` mobile with touch. **Read all three.** Nothing clipped or overflowing on mobile, no awkward whitespace on desktop, nav behaving. Compare against the rules above: alignment, spacing, contrast, hierarchy, and whether the change reads as intended.
   - Size the viewport with device emulation, never by resizing the window. Window managers clamp window sizes (a 390px request can land at 848px), and the screenshot silently records the clamped size.
   - Pages that scroll inside an inner container defeat full-page screenshots, which capture only the visible box. Emulate a tall viewport instead (e.g. `1600x2600`). Clear the emulation when you finish.
   - If you cannot see the page (dev server down, browser tools missing), say so explicitly rather than claiming the UI works.
3. **Break it on purpose** (§18). Go offline, fail the payment, empty the lists, then look at what renders. A surface checked only on the happy path is not verified.

## 13. Anti-patterns (will be rejected)

- Inventing a class for a one-off layout instead of composing existing tokens and utilities.
- Hardcoded colors (`color: #333`, `background: rgb(20, 20, 20)`).
- Inline SVG icons outside the icon registry.
- Reimplementing a modal, card or spinner because the existing API "almost fits".
- A local state mirror with a hand-written rollback where the framework has an optimistic mechanism (§5).
- Reloading the whole page after a mutation when the touched queries can be refreshed.
- Spinner-then-success for a trivial mutation that should be optimistic.
- Optimistic updates on payment, auth or irreversible destructive actions that should be deliberate.
- A font, color, radius, or shadow that has a near-equivalent token already.
- **Overriding heading `font-size` in a component** instead of picking the right heading tag.
- Magic z-index numbers instead of the layer scale.
- Buttons missing one of: hover, active, disabled.
- Removing `:focus-visible` outlines for "cleanliness".
- A hand-rolled `position: absolute` plus window click listener for a floating panel instead of the shared mechanism (§11).
- `title=""` as a tooltip (§11).
- Re-declaring `text-wrap: balance`/`pretty` or fighting them with manual `<br>` (§3).
- A separate color variable for a border or icon that should track its text with `currentColor`.
- A new literal for a one-off lighter or darker shade of an existing token, instead of deriving it with `oklch(from var(--token) ...)`.
- A special-case override (border-all-then-reset-last) where `:not(:last-child)` is cleaner.
- A first-run tutorial modal or slide-through feature tour that explains the app instead of setting it up (§17).
- An onboarding question whose answer the signup, invite, SSO profile or browser already supplied, or whose answer changes nothing that gets built (§17).
- Sending a user who hit a locked feature off to the pricing page instead of rendering the gate in place (§16, §17).
- A mutation that refreshes only the acting user's view of a row several people edit (§17 Multiplayer).
- One-off purchases (credit packs, single unlocks) sitting beside the plans on the main subscription paywall (§16 Paywalls).
- Monthly and annual shown as equal side-by-side cards with nothing preselected (§16 Paywalls).
- Centered text in a dense row or card body where a left label and right value would scan (§4).
- A divider, border, or nested card papering over content that is simply misaligned (§4).
- Making the primary action louder instead of making its neighbors quieter (§4).
- A long list of identical text rows with no avatar, chip, icon, or grouping for the eye to land on (§14).
- A sentence or tooltip explaining something a small diagram, icon, or preview would show outright (§14).
- An element copied from another product that answers no question in this one, such as an email in a single-account menu (§15).
- Three selects (day, month, year) for a date the user picks relative to today (§15).
- A sticky header subtracted in JS on an anchor jump instead of `scroll-margin-block-start` on the target (§11).
- A horizontally scrolling tab or chip strip with no snap points, or `mandatory` snapping on a strip of many small items (§11).
- Styling `:invalid`/`:valid`, which paints required fields red before the user has typed (§11).
- A bare `:focus` ring on a button, link or trigger, which flashes on every mouse click; use `:focus-visible` (§11).
- Line-count heights written in `em`/`rem` instead of `lh` (§11).
- A JS textarea resizer where `field-sizing: content` does the job (§11).
- `content-visibility: auto` with no `contain-intrinsic-size`, so offscreen sections collapse to zero height and the scrollbar jumps as they render (§11).
- `display: none` on a mounted view or tab panel the user switches back to often, where `content-visibility: hidden` would keep its rendering cached (§11).
- A happy-path-only screen whose error, offline, empty and expired states fall through to framework defaults (§18).
- Clearing the user's input after a failed submit (§18).
- One concept or action named two ways on two screens ("workspace" here, "team" there; "Delete" here, "Remove" there) (§18).
- "Something went wrong" with no cause and no next step (§18).
- A flow that ends in a bare redirect with no word on what was saved or what comes next (§18).
- A detail page that names a related record (project, owner, customer) in plain text when that record has its own page (§18).
- A hover preview that dumps every field of its target instead of what the current page needs to know about it (§18).
- A double-click or long-press action that competes with the single action and fires without waiting, or a wait added where the second input only extends the first (§19).
- A submenu that closes when the pointer cuts diagonally toward it, or one held open by a plain close timeout instead of the aim triangle (§19).
- A confirm modal on a reversible action where acting at once plus an Undo toast would do (§19).
- A Save/Cancel footer on a settings page whose fields could each save on change (§19).
- An action button that fires on `pointerdown` or `mousedown` instead of `click` (§19).
- A fee, exchange rate or minimum that first appears at the last step of a payment flow (§20).
- A transaction state that says only "Pending" or "Processing", with no reason, no next step and no way to reach a person (§20).
- A risk of irreversible loss (wrong network, wrong account number) explained only in a tooltip, help page or the terms (§20).
- Freeze, spending limits or balance hiding buried in settings instead of one tap from the main view (§20).
- Reward promos scattered across screens instead of one rewards history (§20).
- A box holding together a group whose layout has no hierarchy, where fixing the layout would make the box unnecessary (§21).
- The same radius on a rounded element and the rounded container around it, so the gap swells at the corners (§21).
- A large radius with padding smaller than it, so content pokes into the curve (§21).
- A browse card that is the detail page shrunk down, carrying fields nobody needs to decide on the click (§21).
- A rating shown as zero, or hidden, for an item that has no reviews yet instead of saying it is new (§21).
- An icon over a photo with no fill or edge, so it disappears on light or dark images (§21).
- An interactive element inside another: a button inside a card's link, a Reset action inside an accordion trigger (§21).
- Equal row and column gaps in a card grid with text under each image (§21).
- A card grid for items the user compares by number or name (§21).
- Pricing cards with identical buttons and no recommended plan, or with prices and buttons that drift out of line across cards (§21).
- A pay, book or signup button with nothing under it to answer the worry the user has at that click (§21).
- Prices, stats, table numbers or timers in proportional figures, so columns drift and live values jitter (§14).
- Touch screens getting the same 32 to 36px controls as the mouse layout, or touch sizing keyed on viewport width (§6).
- A pure black dark-mode page, or the card surface token reused for every level in dark mode (§2).
- A solid grey hover color that works on one surface and vanishes on another, or hover and selected drawn the same (§11).
- A large solid status fill (a red banner, a green panel) where a pale tint with dark status text would do (§14).
- A text field, tile or outline button that fills grey on hover (§6).
- A solid danger button that only opens the confirm dialog, so the first click looks as final as the last (§19).
- Left-aligned footer actions, or the confirm placed left of Cancel (§6).
- A menu that scales from its center instead of its trigger, closes slower than it opens, or drops all transition under reduced motion (§10).
- Spacing off the 4pt grid, or control heights outside the scale (§4).
- Outline and filled icons mixed in one UI, icon sizes picked per screen, or icons at full text color by default (§1).
- `text-transform: uppercase` on labels, eyebrows, badges or table headers (§3).
- A named text style with a separate font-size, line-height, letter-spacing or weight utility stacked on it (§3).
- A dark theme without `color-scheme`, so scrollbars and native controls stay light (§11).
- A grey box, stock photo or empty frame where an item has no image (§21).
- Child radii hand-computed per component instead of derived from the container's `--radius-parent` (§21).

## 14. Dashboard design principles

Three principles for dashboards, tables, and dense data surfaces. They assume the scanning behavior in §4: the user is hunting for one value, and density is a problem only when everything looks the same. Violations read as amateur work.

### Data-driven design (let the data dictate the form)

- Match the UI pattern to the data type. Categorical values (status, department, employment type) become chips or badges, not plain text. Sequential events become a timeline, not a time-sorted table. Don't default everything to rows of text.
- **Numeric columns**: right-align by place value so digits line up (the receipt rule, §4), and format consistently (fixed decimals, thousands separators). Never left-align money or counts.
- **Tabular figures for numbers people compare.** In proportional figures a 1 is narrower than an 8, so right-aligned columns still drift and a ticking timer jitters as its digits change width. Set `font-variant-numeric: tabular-nums` once on the table, stat card or chart container, not on every cell. It belongs on tables, stats, prices, deltas, chart axes and tooltips, timestamps, durations and counters. Numbers in running text ("3 new messages") keep proportional figures. Monospace text is already tabular.
- **Long text**: truncate with an ellipsis and expose the full value on hover and focus through the tooltip mechanism (§11), not `title`. Don't let one long cell blow out row height or column width.
- **Semantic color, not decoration**: color encodes a data state (overdue = danger, healthy = success, pending = warning). Never color for visual flourish. Pull states from tokens (§2). Match the strength to the size. Inline messages and alerts get a pale status background, dark status text and a status-colored icon. Solid status fills are only for small marks that must catch the eye, like a badge or a dot. A large solid red or green area reads as an alarm.
- **Differentiate, don't thin out.** Dense is fine; uniform is not. A wall of same-size, same-weight text has no landmarks, so every lookup restarts at the top. Give each row at least one non-text anchor the eye can lock onto: an avatar for a person (required anyway, §1, and recognized faster than a name), a color-coded status chip, a leading icon, or the one number that matters set in a heavier weight. Then **group rows under headers by whatever the user is hunting by** (due today / this week / later, by stage, by assignee, by location), so one long list becomes several short ones. Anchors and grouping buy scannability without removing information (§15).
- **Show, don't tell.** A stop sign is recognized before the word "stop" is read. Where a value has a shape, draw it: a layout option renders a miniature of that layout, a route shows a map thumbnail, a color setting shows the color, a status shows its chip, a file shows its thumbnail. Reserve prose for things with no visual form. Recognition beats reading, so a diagram or icon removes the tooltip or paragraph that would otherwise explain it. This never replaces the accessible name: icon-only controls still carry an `aria-label` and a visible tooltip (§11).

### Progressive disclosure (reveal by importance)

- **Hierarchy of actions**: keep the primary action visible and inline. Tuck secondary and infrequent actions (share, remove, duplicate, export) into a hover-revealed menu or an overflow (`⋯`) button (§11 Floating panels). Don't line up ten equal-weight buttons per row.
- **Spectrum of explicitness**: reveal functionality as the user explores or triggers it (hover, focus, expand) instead of showing everything at once.
- **Onboarding**: sequence complex functionality. Don't dump a fully loaded dashboard or a dense modal on a first-time user. Introduce key actions with progressive tooltips, and set the workspace up rather than explaining it (§17 Implicit onboarding).
- **Bushnell's Law: easy to learn, difficult to master.** The first screen exposes one obvious path. Depth stays reachable but out of the way, so power users find keyboard shortcuts, bulk actions, saved filters and advanced settings by exploring rather than by being shown them on day one. Depth nobody discovers is wasted work; depth on the first screen is a wall. Ship both layers, ordered.

### Invisible UI (the hidden half is the craft)

- A finished dashboard needs a lot of hidden UI to feel complete: hover-state row actions, copy buttons that appear on hover, comment and attachment indicators, tooltips on ambiguous labels and icon-only buttons, and empty, loading and error states.
- Every icon-only control and every abbreviation gets an `aria-label` **and** a visible tooltip (§11 Tooltips). No unlabeled icon buttons, and no label that only screen readers can see.
- The value is in **orchestration**: states, drawers, popovers and hover affordances working together so the surface stays usable at scale. Assembling the visible pieces is the easy part; budget for the invisible ones.

## 15. Value over minimalism (don't strip for its own sake)

The test for every element is **"Does this add value, or is it a distraction?"**, not "how minimal can I make this?" Empty space is not automatically better, and removing a useful affordance to chase a clean look is a regression.

- **Hierarchy over minimalism.** Don't delete elements just to gain white space. Use typography, color and spacing to build a clear hierarchy so the eye knows where to land first. A crowded but ordered screen beats a sparse but flat one. Browse cards are the exception: their only job is winning the click, so fields that don't change the click move to the detail page (§21).
- **Context matters.** When a user searches or acts, give context (snippet previews, search suggestions, a helpful empty state with next steps) instead of a bare list or a naked "No results found".
- **Design for utility.** Sometimes more is better. Tooltips on charts, progress indicators during loads, inline hints: if an element carries information the user needs, it improves usability regardless of element count.
- **Structure complex information.** For data-heavy surfaces or walls of text, group related items rather than deleting them; §4 (edges, grouping, dissolved containers) and §14 (row anchors, grouping headers) have the mechanics. Drop redundant labels when the value is self-evident, and keep critical actions consistently styled so they stay findable.
- **Add depth and delight.** Use depth (shadow tokens, highlights) and subtle gradients so surfaces don't look soulless. Logical grouping plus subtle visual cues turn a basic UI into a finished one, always within the token system (§2).

### Purpose before pattern

AI is good at copying what a component looks like and bad at knowing why it's there. Herman Miller's Action Office of the 1960s set its panels at 120° so people could stand, sit and rearrange. Offices turned the panels to 90° to fit more desks on a floor, and the cubicle kept the parts but lost the reason. A screen assembled from other products' parts goes the same way. If you don't bring an opinion about what this product is for, you get the average of everything you've seen. This test applies to parts borrowed from other products. The project's own canonical reference is copied on purpose, for consistency (§0 step 3).

- **Every element answers a question in this product.** Notion's account menu shows the email because more accounts and workspaces sit below it, so the email tells you which one you're in. Copied into a single-account app, the email repeats what the user knows, because their name on the trigger already says they're signed in. Fill the menu from what this product's users do there. In a task tracker that means setting an away status, pausing notifications and switching workspace. Leave out anything already one click away, such as help when the help icon is on screen.
- **Some copied parts keep their meaning.** The down chevron came from dropdowns that really did open downward. It now just says there's a menu here, so a down chevron on an account button whose menu opens upward is fine, and so is the chevrons-up-down icon. The email above is different, because its meaning depended on the accounts listed below it.
- **The system carries the complexity (Tesler's law).** Larry Tesler, credited with cut, copy and paste, argued that a task's complexity can't be removed, only moved. The code carries it or the user does. Three day/month/year selects are easy to build, and they make the user work out that this Friday falls on the 12th. A calendar grid plus a typed field shows the week and still accepts a typed date. Date pickers moved from selects to calendars around the 2010s for exactly this reason. When two designs differ in who does the work, pick the one that costs the builder more and the user less. The same rule picks a typed field over a calendar for a birth date, because nobody should page back thirty years.

## 16. Behavioral design (design for how people decide)

Good UX also means making the next action feel obvious, valuable, and worth completing, by working with how people actually decide. Apply these to forms, onboarding flows, upgrade prompts, and pricing surfaces.

- **Smart defaults.** Pre-fill forms with the most common choice. Users read a default as an expert recommendation, so the task feels like an adjustment rather than a chore. Select the likely option (plan, quantity, notification setting) over an empty field, keep it easy to change, and never default destructive or billing-increasing choices. The one exception is a paywall the user opened to buy, where the annual plan is the default (Paywalls, below).
- **Goal-gradient effect.** Never start a user at 0%. Count steps already taken (account created, first contact added) as progress, so a multi-step flow opens at around 20%. Visible momentum motivates completion. Use progress bars or step indicators on onboarding, setup checklists, and multi-step forms.
- **Reciprocity.** Give value before asking for a signup or upgrade. Something useful first (a real quote, a usable report, a working preview) creates a pull to return the favor. Let the user reach a genuine result before hitting a wall.
- **IKEA effect.** Let users invest effort or personalize before a signup or paywall. People value what they helped build and abandon it less. Preserve their work across the wall: carry a drafted document or configured widget through signup instead of discarding it.
- **Loss aversion.** Losing hurts about twice as much as gaining pleases (Kahneman). Frame upgrade and retention prompts around what the user stands to lose ("you'll lose access to your saved routes"), not only what they'd gain. Use it for trial expiry, downgrade and cancellation flows, honestly, never with fake scarcity.
- **Contrast effect.** People judge prices relative to each other. Show a high-value, high-price item first so secondary costs read as small ("+$19/mo" next to the annual plan feels negligible). Order tiers and add-ons so the anchor comes first.
- **Icebreaker (small first commitment).** The hard conversion is the first payment, not the largest one. A cheap, obviously worthwhile first purchase (one add-on, a metered top-up, a low-tier month) turns a non-payer into a payer, and every purchase after that is easier. When a gate blocks one specific paid capability, offer the smallest real unit for it alongside the plan jump, and deep-link the call to action straight to it. This applies to that gate only. The main subscription paywall carries no one-off units (Paywalls, below).
- **Monetize at the moment of need.** A prompt converts when the user has just felt the need, not on a static pricing page they have to go find. Render the gate where the action was attempted, in place of the locked surface. A quota wall belongs on the blocked action, not in settings. Never redirect a blocked action to a billing page, and never let a page load die on a bare 402 when the client could explain it: loads render, mutations enforce.

**Core takeaway:** apply these honestly. They should surface real value and reduce friction, not manipulate. No dark patterns, no fake scarcity, no defaults that cost the user money without clear consent.

### Paywalls: structure before price

When a paywall underconverts, change its structure before you cut the price. Which options appear, which one is preselected, and whether the offer is a discount or a trial often move revenue more than a price change does.

- **One offer per paywall.** The subscription paywall sells the subscription and nothing else. A credit pack or one-off unlock next to the plans gives the user one more choice to weigh and an escape hatch toward the smaller purchase. Mojo pulled AI credit packs off its main paywall and subscription revenue rose 14%. Small one-off units still have a place at the gate for that one capability (icebreaker, above), never next to the plan picker.
- **Lead with annual, keep monthly one tap away.** Show and preselect the annual plan. Put monthly behind a "See all plans" link instead of beside annual as an equal card. People stick with whatever is preselected. Built with Science made this change and annual share went from 60% to 75-80%. Print the billed total next to the per-month figure ("$59.99 billed yearly") so the default never hides what gets charged.
- **Trial over discount.** A full-access free trial lets the user own the product before paying for it, and people value what they already have. That is the endowment effect. Pregnancy Plus tested a discounted intro price against a free trial, and the trial earned 140% more revenue, with trial users also staying longer. State the trial end date and the charge on the paywall, remind the user before the first charge, and frame the end of the trial around what they lose (loss aversion, above).
- **Test structure before price.** Remove or reorder plans, change the default, swap a discount for a trial. Change one thing per test. Judge the result by revenue and retention, not conversion rate, because a cheaper default can raise conversion and lower revenue.

## 17. Product as a game loop

Games get one shot at teaching a stranger a system with no manual, so their tools for onboarding, feedback and difficulty transfer directly. Four lenses, in the order they matter when designing a module.

### Name the loop before you design the screen

Every module is a loop. Write it in one line before touching markup:

1. **Input** the user gives: a prompt, a form, a drag on a calendar, a shape traced on a map.
2. **Response** the system returns. Immediate, and legible as a change the user caused (§5, §7).
3. **Rules** that constrain the input: permissions, plan features, feature flags, quotas, required fields. Rules are part of the design, not an error path. A blocked input reads as a rule with a way forward (§16 moment of need), never a dead end.
4. **Context metaphor**, the mental model the user borrows: a document editor as a sheet of paper, files as a folder tree, a pipeline as stages on a board, availability as a calendar. Pick the metaphor first, then make every affordance obey it. A mixed metaphor costs more than a missing feature.
5. **Polish** that makes the loop pleasant to repeat (§10, plus Juice below).

If you cannot state the loop, the surface is a form, not a feature. A missing step 4 is the usual reason a screen technically works and still confuses people.

### Implicit onboarding: teach with constraints, not text

Teach through what the interface allows, not through instructions. Narrow early choice until the core mechanic is unmissable, then widen.

- **Restrict the first path.** An account with no data shows one primary action, not the full toolbar (an empty state with a single call to action, §7). Reveal filters, bulk actions and secondary tabs as real rows appear.
- **Make the valuable action the cheapest one.** Order, size and default the option you want learned so the user stumbles into it (§16 smart defaults). Charging friction for the correct path teaches the wrong lesson.
- **Copy is the fallback, not the mechanism.** A tour modal or a wall of onboarding text is what you write when the interface failed to teach. Prefer the constrained first path, then progressive tooltips on the few controls that are genuinely non-obvious (§14). In an NN/g study of four iOS apps ([Kendrick, 2020](https://www.nngroup.com/articles/mobile-tutorials/)), people who read the slide-through tutorial completed the task 91% of the time against 94% for those who skipped it, were no faster, and rated the task harder.
- **Set the product up instead of explaining it.** A tour explains the app. Good onboarding builds the workspace this user needs, and it fills in what it can before asking anything. Name, company and avatar come from the signup or SSO profile, the team from the invite or email domain, timezone and locale from the browser, and the use case from the template or link the user arrived through. Ask only when the answer changes what gets built and nothing else can supply it. Preselect the likely answer and allow a skip (§16 smart defaults). A question whose answer changes nothing is a survey, so cut it. Notion and Canva both ask one question, what you'll use them for, because that answer reshapes the whole workspace. Then walk the user through creating their first real object, such as a project with their own name on it, and say that every choice can be changed later so nobody feels locked in. The hard part is choosing which features the first run shows and which it drops, and that choice is why generated apps rarely get onboarding right.

### Juice: feedback that makes the loop feel alive

Juice is disproportionate feedback for a small action. It separates a surface that works from one that feels crafted, and it is cheap: the same mutation, plus motion that confirms it.

- Attach the effect to the exact thing the user changed: the row being deleted fades and collapses, a saved field flashes the light accent color, a menu springs open, a counter ticks instead of jumping.
- Keep it short and interruptible: the default transition for state changes, 150 to 300ms for entrance and exit (§10). Juice that outlasts the user's next click is lag.
- Compounding beats spectacle. Several small confirmations on a loop someone runs fifty times a day are worth more than one elaborate animation on a page they see once.
- Respect `prefers-reduced-motion` (§10).
- No UI sound unless the project skill says the product has any.

### Multiplayer: shared state is the default

Workspace data is multiplayer. Every row one member edits is visible to other members, and often to a customer on a public page, so design for concurrent actors rather than one user at a time.

- **Refresh what the other person is looking at.** After a mutation, refresh every query that reads the changed row, or some view keeps serving stale data (§5). An optimistic placeholder only repairs the acting client.
- **Expect boundary pushers.** Double submits, two open tabs, a form posted an hour late, an id belonging to another account. Disable in-flight submits and validate on the server; a client-only guard is not a rule.
- **Build the safety net.** Destructive actions go through soft delete so a mistake is recoverable. With that in place the delete runs at once and offers Undo, which beats a second confirm dialog (§19). Only a hard delete with no way back stays deliberate (§5).
- **Show who.** When state is shared, attribution is part of the UI: who changed it and when, with an avatar (§1). An "Assigned to" field with no face is a multiplayer surface pretending to be single player.

## 18. Premium feel lives in the unglamorous states

AI-generated screens look finished on the happy path and come apart everywhere else. The gap between a fast product and a premium one is the work nobody screenshots: feedback, undo, recovery, consistency between screens, and the moment something breaks. Give those states the same design care as the primary success screen. They cut the user's mental effort, and they are where trust gets built or lost.

### The unglamorous parts first

- **Every action answers.** A click with no visible result makes the user wonder whether it worked, and that doubt is mental load (§7).
- **Undo beats confirm.** A reversible action with an undo toast costs one click. A confirm dialog costs a decision every single time, and people learn to click through it (§17 safety net).
- **Recovery keeps the user's work.** A failed submit leaves the form filled, names the field or the cause, and offers the next step (retry, edit, contact). Never clear input on failure.
- **Endings are screens too.** Session end, logout, timeout, task complete, cancel: say what was saved, what happens next, and how to pick up again. A bare redirect at the end of a flow throws away the trust the flow earned. The app Undertone raised retention by fixing nothing more than an unhelpful session-end flow.

### Connective tissue between screens

Users experience the app as one product, not a stack of screens. Screens generated one at a time drift apart in wording, layout and behavior, and the drift reads as carelessness even when each screen is fine alone.

- **One name per concept.** Nav, headings, buttons, toasts and emails use the same term for the same thing, and the same verb for the same action. "Workspace" never turns into "team" two screens later.
- **One structure per job.** List pages share a layout, detail pages share a layout, settings pages share a layout: header, primary action placement, filter bar, empty state. Copy the canonical reference (§0 step 3) instead of generating a fresh arrangement.
- **One pattern per interaction.** Deleting a row, editing inline and opening a detail drawer behave the same on every screen that offers them.
- **Hand-offs carry context.** Breadcrumbs show where the user is (§1). The item they came from stays highlighted. Back restores scroll position. A success toast names what was created and links to it.
- **Link every noun.** A generated app tends to get one page per prompt (tasks, projects, members, sprints), each wired to the sidebar and none to each other. Checking who works on a task's project then means remembering the project name, opening Projects, finding it and opening it. That's four clicks, and the task is gone. Wikipedia has a navigation menu almost nobody uses, because nearly every noun in an article links to its own page. Wherever a record names another record that has a detail page (project, owner, assignee, customer, invoice), render the name as a link to that page. The sidebar holds starting points. Moving between related records happens through links.
- **Preview on hover, navigate on click.** A quick answer shouldn't cost the user their place. Hovering a record link opens a preview card after a short dwell (§19 tooltip warm-up), as Wikipedia's page previews do, through the floating-panel mechanism (§11). The card shows what the current page needs to know about the target, not everything about it. From a task, a project card shows its assignees, status and team. It opens on mouse hover only, never on keyboard focus or tap. The card is a shortcut, never the only route. The link still opens the full page, which is how keyboard and touch users get the same answer.
- Before shipping a new screen, open it beside its two closest siblings and compare copy, structure and action placement.

### Worst-case moments

The service recovery paradox: a user whose problem gets resolved well often ends up happier than one who never hit a problem. That makes failure states some of the highest-leverage screens in the product, and the ones most often left to defaults.

- **Payment failure.** Say what failed in plain words (declined, expired, insufficient funds, as the processor reports it). Keep the plan choice and form intact, offer another method, and state what the user keeps in the meantime ("Your access continues until March 3").
- **Connection loss.** Show the offline state persistently but quietly, keep or queue unsent input, retry on reconnect, and confirm when back online. A typed message must never vanish.
- **Empty data.** Distinguish the cause (nothing yet, filters excluded everything, no permission) and offer the action that fixes that cause (§7, §15).
- **Server errors and missing pages.** Plain-language cause, what the user can do, and a way back. No stack traces, and no "Something went wrong" standing alone.
- **Error copy owns the problem and names the next step.** "We couldn't save your changes. Your edits are still here. Retry" beats "Error 500".

### Break it on purpose

Open the product and break it before calling a surface done. Each break below produces a state; design that state with intent instead of accepting whatever renders.

- Go offline (devtools network throttling set to offline) mid-load and mid-submit.
- Fail a payment with the processor's decline test card.
- Empty every list: a fresh account, a filter that matches nothing, a user without permission.
- Submit invalid data, double-click submit, and let the session expire with unsaved work open.

## 19. Intent: wait, infer, or act first

Every input is ambiguous until the software decides two things: what the user meant, and how sure they were. There are three ways to settle it, and each has a price. Waiting costs time. Inferring costs certainty, because the guess can be wrong. Acting first costs trust, because the user has to believe there is a way back. Pick the cheapest one the interaction allows, and pick it on purpose.

### Wait only when actions compete

One input that can start two different actions has to wait to find out which. A press on an AirPod stem takes about 700ms to pause the music, because a second or third press means skip. The phone pauses in under 300ms, since play, next and previous are separate buttons and nothing is ambiguous.

- **Compete or extend.** Delay only when the first action would be wrong if a second input follows. A task row where one click opens the detail page and a double-click renames inline competes. Navigating on the first click makes the rename impossible. A table cell that selects on the first click and edits on the second extends. The selection is right whether or not a second click comes, so it fires instantly. Design double-click and long-press as extensions of the single action wherever you can, and no delay is needed.
- **How to wait.** Schedule the single-click action and cancel it when a second click arrives (`event.detail === 2` on the next `click`, or `dblclick`). Raymond Chen documented this for Windows in 2009. No web API exposes the OS double-click time. Windows defaults to 500ms, so a window much shorter than that turns a slow double-click into a navigation.
- **Is the shortcut worth the delay?** Every single click now pays the wait. The alternative is to remove the competition: rename only on the detail page, and the row opens instantly. Keep the delay when the shortcut earns it, as skipping without reaching for the phone or renaming in place in a list does.

### Infer from movement

Ohio State paved its quad in 1914 along the paths students had already worn into the grass. Pointer movement is the UI's worn path. Read where the cursor is heading and how fast, then act on the likely target without asking the user to wait.

- **Submenu aim triangle.** When the pointer leaves an item whose submenu is open, draw a triangle from the pointer to the submenu's near top and bottom corners. Keep the submenu open while the pointer stays inside that triangle and keeps moving. If it slows down or stops, the user is aiming at the item under the pointer, so switch to that item's submenu. Linear, Notion and Attio all do this, and Ben Kamens documented it in 2013. Use the floating-panel mechanism's version (Floating UI `safePolygon()`, Radix submenus) instead of a close timeout. A timeout makes moving down the list sluggish and still closes on a slow diagonal.
- **Tooltip warm-up.** The first tooltip waits (around 500 to 700ms) so a cursor passing over the toolbar doesn't trigger it. Once one has shown, neighboring triggers show theirs instantly as long as the pointer moves between them within a short skip window (around 300ms). The user has shown they want labels, so stop making them wait for each one (§11 Tooltips).
- **Dwell before an edge reveal.** A collapsed sidebar that peeks out on hover opens only after the pointer rests at the edge for a moment, as Notion's does. A pointer sweeping past on its way to the browser tabs or a scrollbar should not open it.
- **Show the guess when it can be wrong.** A row dragged near the bottom of a list might be meant to drop there, or the user might want the list to scroll so they can drop it further down. Don't make that a binary switch. Draw the drop indicator where the row will land, and make the edge zone a gradient where scroll speed grows the closer the pointer gets to the edge. A visible guess is corrected by moving a few pixels; a hidden one is discovered after the drop.

### Act first, then offer the way back

Most of the time the user meant it. A confirm modal makes the 99% confirm what they already intended to protect the 1% who slipped, and the 99% learn to click through it without reading (§18).

- **Delete, then undo.** Remove the item at once and show a toast with Undo (§7). Back it with a soft delete: the item moves to a "Recently deleted" list and a job purges it after 30 days, so recovery outlives the toast. The user only touches the toast when they made a mistake.
- **Delay the side effect, not the feedback.** Gmail says the message is sent right away and holds the actual send for 5 seconds (configurable up to 30) with Undo in the toast. That is seven times the AirPod delay and nobody notices it, because the UI already reported success. Use this for anything that leaves the system and can't be recalled once it has (an email, a notification to other people, an outgoing webhook).
- **Autosave instead of Save.** Settings save each field on change and confirm inline with "Saved" (§7). Editors save on their own, periodically or on change. Autosave needs a way back to replace Cancel: undo within the session, and version history for documents. A user might save a file a hundred times for every once they need an old version, so the history can live behind a menu.
- **Keep the confirm for the irreversible and the unusual.** Moving money, a bulk send (an email to 10,000 recipients), a hard delete with no soft delete behind it, an action the user rarely performs. These keep a confirm step and stay deliberate (§5, §6 reassurance delay). Undo works only when there is something to undo.
- **Destructive emphasis climbs with commitment.** The button that opens the confirm is an outline or soft danger button. Only the final confirm inside the dialog is solid danger. A solid red trigger makes the first click look as final as the last.

### Commit on release, so every press can be cancelled

Waiting, inferring and acting first all guess how sure the user is. Committing on release lets the user say so.

- **Buttons fire on release.** Bind actions to `click`, which fires only when press and release land on the same element. Pressing, sliding off and releasing cancels. That is a built-in cancel on every button, and an action bound to `pointerdown` or `mousedown` throws it away. A camera shutter works the same way: half press focuses and shows the shot, full press takes it.
- **Menu triggers open on press.** A button that opens a menu, select or popover opens on `pointerdown`, so the user can press, drag to an item and release on it in one motion. Releasing over the trigger leaves the menu open. These look like buttons but behave as toggles, which is why the two follow opposite rules. Check that the open menu commits the item under the pointer on release.
- **Gestures show how close they are to committing.** Pull to refresh and swipe to delete track the finger and show progress toward the threshold (the spinner fills, the row reveals its red action). Released short of the threshold, they spring back and nothing happens. Cmd-Tab on macOS shows the switcher while held, commits on key release, and Escape cancels before that. Any press-and-hold interaction follows the same rule: show the pending outcome, commit on release, and let Escape or moving back cancel.

## 20. Trust with money: real, safe, in control

Someone deciding whether to hand an app their paycheck asks three questions, in this order. Is this company real? What happens if something goes wrong? Once my money is in, am I still in control? Every screen of a money product (signup, deposit, checkout, wallet, payout, billing) answers one of them. Zipzap redesigned the crypto neobank Soulcard around these questions. Afterwards users loaded 79% more money onto their cards and successful card deposits rose 71%. None of this is specific to crypto. A payroll tool, a marketplace payout screen and a SaaS billing page face the same three questions at lower stakes.

### Is it real? The surface is the evidence

A first-time visitor can't check your licenses from a landing page, so they judge by how it looks. The question they're asking is whether the company will still exist in a year, not whether the design is fun.

- **Finished beats playful.** A rushed or dated surface reads as a company that might fold. One brand, one type system and one set of components across site, onboarding and app (§18 connective tissue) are the cheapest proof of permanence.
- **Answer objections before they're asked.** The first screen ends on plain, checkable promises: "Card issued in seconds. No annual fees. Refund anytime." Stating terms unprompted reads as having nothing to hide. Write only promises the product keeps, because one broken promise discredits the rest.
- **Show ordinary life.** Picture the product where money actually moves: groceries, rent, a taxi, a restaurant bill. A product shown only inside its niche reads as a side account, not a place for a salary.
- **Give ownership before asking for money.** Pick the one object the user will own (the card, the account, the workspace) and make it the thread. It appears on the landing page, choosing it is the first onboarding step, and the app puts it front and center. By the time the deposit form appears, it already feels like theirs. In the mug study (Kahneman, Knetsch and Thaler, 1990), people handed a mug asked more than twice what others would pay for it. That is the same endowment effect a free trial uses (§16 Paywalls).

### What if it goes wrong? Design out the surprises

The first deposit is the first time the user hands over real money, and their worry is simple: what if I send it, something breaks, and I can't get it back? Each surprise turns a natural next step into a gamble. A bare form and a spinner do nothing for that worry.

- **Fee and received amount before the pay button.** Show what leaves, the fee, and what arrives ("You send $100.00, fee $1.50, card receives $98.50"), right-aligned (§4) and updated as the amount changes. Never reveal a fee, rate or minimum at the last step. Hiding fees until checkout made StubHub buyers 14% more likely to purchase, because walking away after the effort feels like a loss. That wins one purchase. A fee found at the end reads as a trick, and nobody makes a second deposit with an app that tricked them.
- **Put the irreversible risk beside the field that causes it.** When one wrong input can lose money for good (wrong network, wrong account number, wrong IBAN), state the consequence in plain words next to that input: "Send on the wrong network and your money may be lost or take weeks to recover." Never only in a tooltip, a help page or the terms. People stress more over an uncertain outcome than over a certain bad one (de Berker et al., UCL, 2016), so a definite warning calms more than a vague maybe. Where code can prevent the mistake, prevent it too: validate the address format for the selected network, and preselect the network when only one works.
- **Status screens are the product.** Many users pay through Apple Pay or Google Pay and open the app only to check on their money. Did my deposit land? Where did that payment go? Give every transaction state its own designed screen. Soulcard has 15, among them processing, on hold and declined. Each one says what happened, why, what comes next and roughly when, and links to a person (below). "Pending" alone is not a status. "Your transfer is temporarily on hold while we complete routine checks", with a Contact support button, is one. Count the progress where it's countable (§8). Get these screens right and people wait instead of flooding the support inbox.
- **Break the money path on purpose** (§18). Decline the card, put a transfer on hold, send on the wrong network in a test environment, and look at every screen that renders.

### Am I still in control? Off switches within reach

Once the money is in, the worry changes. In Glass and Singer's 1972 noise study, people given a button that stopped the noise mostly never pressed it, yet knowing it was there made the noise hurt their work less. Most users never freeze their card either. The switch still has to be one tap away.

- **Controls on the main view, not in settings.** Freeze card, lock online payments, set spending limits, reveal PIN: each is one tap from the home screen, and on web freezing sits on the dashboard. Freezing is reversible, so it takes no confirm dialog (§19). It is also not optimistic (§5). Show "Frozen" only after the server confirms, since a card that displays frozen while it still works is worse than a half-second spinner.
- **Let the user hide the balance.** One toggle masks every balance and amount, and the choice persists across sessions. Render a mask ("••••") rather than a CSS blur over the real figure, so the number stays out of the DOM, the clipboard and screen reader output. On mobile, hiding when the phone is laid face down is a cheap extra. A large balance on screen in a café is a real risk: 2025 set a record for wrench attacks, where criminals physically coerce crypto holders into handing over their coins.
- **Rewards get one home.** When payment runs through a phone wallet, the app and its reward are invisible at the moment of purchase. Plastering rewards over every screen to compensate reads as a scam. Give them one history that lists what each purchase earned ("$0.85 back on Uber"), so every visit shows a quiet reason to keep using the card.
- **A person one message away.** Support is reachable from every status screen and from the account menu, in channels users already use (email plus a chat app such as WhatsApp or Telegram), and answered by people. Like the noise button, most users never press it. Knowing it's there is what lets them leave the money in.

## 21. Cards: everything about one thing

A card groups everything about one thing: a listing, a plan, a video, a metric. The box around it is the least important part.

### What makes a card

- **Fix the layout before you add a box.** A box makes anything look organized, including a list of same-size labels with equal gaps, so it can hide a layout that is still broken. If a group needs its border to hold together, build the hierarchy and grouping first (§4), then ask whether it still needs a box. YouTube's video cards have none. The thumbnail has its own edge and the title, channel and views sit in a tight layout under it, so each one still reads as a card.
- **A card makes sense on another page.** Paste the chunk somewhere else. A listing, a plan or a booking form still means something there. A menu doesn't, even with rounded corners, a different shade, a border and a shadow. Card styling doesn't make something a card, and menus and panels follow their own rules (§9, §11 Floating panels).
- **The strongest card goes on what the user acts on.** When a page has several boxes, the one the user works with (the booking form, the checkout) gets the lighter background and the card shadow so it lifts off the page (§9). A box that only separates information gets a thin border and nothing more. These sit side by side, never one inside another (§4 Dissolve containers).
- **A box doesn't fix weak hierarchy.** A stat card of four same-weight lines is still four same-weight lines with a border. Make the number the user came for the largest thing on the card and give it context ("+12% vs last month"). Set the secondary numbers in columns with their own emphasis, draw progress as a bar where there is progress to show, and add depth and corners last.

### Radius and padding, picked together

- **Radius is a brand choice, not a function of size.** Vercel uses 6px on most cards, a wide Stripe card uses 8px, and an Apple tile less than half that width uses 28px. Sharper corners read as serious, rounder ones as friendly. Pick the radius once in the tokens (§2) and use it at every card size. Squircle corners are the same kind of decision (§11 Smoother corners).
- **Padding at least as large as the radius.** A big corner cuts into the space the content sits in, so a 28px radius with 12px padding lets text poke into the curve. Choose the two together and start with padding no smaller than the radius.
- **Nested corners share a center.** Each corner is part of a circle. When a rounded element sits inside a rounded container (an image, an input, an inner tile, a button), the gap between them stays even only if both circles share a center. That happens when inner radius = outer radius minus the gap. Same radius on both makes the gap swell at the corners. The formula breaks once the gap exceeds the outer radius: 12px radius with 24px padding gives -12px, so square corners. At that distance the eye can't compare the two curves anyway, so fall back to a small radius token. `max()` covers both cases:

  ```scss
  .card {
    --pad: 1rem;
    padding: var(--pad);
    border-radius: var(--radius-lg);

    > img {
      border-radius: max(var(--radius-sm), calc(var(--radius-lg) - var(--pad)));
    }
  }
  ```

  This is for rounded content inside one container. It doesn't license a card inside a card (§4).
- **Let the container hand its radius down.** When several children hug one container (menu items in a popover, segmented tabs in their tray, tiles in a group), set the radius once on the container as a custom property and let each child subtract the padding. Changing the container's radius or padding token then keeps every child concentric.

  ```scss
  .menu {
    --radius-parent: var(--radius-2xl);
    --pad: 0.5rem;
    border-radius: var(--radius-parent);
    padding: var(--pad);

    > .item {
      border-radius: max(0px, calc(var(--radius-parent) - var(--pad)));
    }
  }
  ```

  Children this close to the edge rarely push the result below zero, so clamping at `0px` is enough here.
- **Equal padding has to look equal.** Line height adds space above the first line and below the last, so the top padding looks bigger than the sides. Trim it with `text-box` (§11 Optical padding).

### Browse cards: built to win the click

A browse card sits next to five others while the user compares them. Its job is to win the click. Describing the item is the detail page's job.

- **Cut every field the click doesn't need.** For each field, ask whether the user would still click without it. If yes, cut it. Shrinking the detail page into a card keeps all of it, and nobody reads that while comparing six rooms. The cut fields stay on the detail page (§15).
- **Let the image be the edge.** A box around a photo-led card pads the photo and shrinks it. Run the photo to the card's edge and pad only the text, or drop the box entirely. The photo's edge already marks the card, and the text gets the full width, as on YouTube.
- **Reserve the image's space.** Give media an `aspect-ratio` so long text can't squeeze it and it doesn't collapse while loading. Show the skeleton while it loads (§7). When the item has no image, show a designed fallback: a fill from a small fixed palette of gradients or tints built from the tokens, picked by hashing the item's ID so the same item always gets the same fill. Never a flat grey box, an empty or squashed frame, or a stock photo standing in for the real thing.
- **Tell the truth about missing data.** A listing with no reviews says "New". A zero claims something went badly, and a blank where the rating should be looks like a bug (§18 Worst-case moments).
- **Icons over media work on any image.** A bookmark or heart laid on a photo vanishes on a light image or a dark one. Give it a dark fill with a light edge, or the reverse, or put it in a filled circle. Check it on the brightest and the darkest image you have.
- **Whole card clickable, buttons on top.** No interactive element goes inside another: a button can't sit inside a link, and an accordion's row action (Reset) sits beside its trigger, never inside it. Make the title the link and stretch its hit area over the card with `::after { content: ""; position: absolute; inset: 0 }`, with the card as the positioned ancestor. Then place the bookmark or menu button as a sibling of the link, raised above the stretched area with `position: relative` and a z-index from the layer scale (§2).
- **Row gap larger than column gap.** In a grid where text sits under each image, equal gaps leave every title as close to the image below it as to its own. Make the row gap about double the column gap, as YouTube does, so the text groups with its image (§4 Whitespace groups).
- **Size sets the reading order.** Four equal cards give no starting point. Make one larger, the newest post or the featured item, and it gets read first (§4 Emphasis is relative). A larger card can also rearrange its content for the room it gets (§11 Container queries).

### Cards or rows: what is the user doing right now?

Picking with the eyes, use cards. Comparing numbers or reading names, use rows. Finding the cheapest flight in a card grid means hunting each card for its price. In rows the prices share one right-aligned column and the answer takes a glance (§14 Numeric columns). YouTube shows the same videos both ways: a grid on the home feed, where thumbnails do the selling, and rows in search results, where people read titles. Spotify puts both on one artist page, because people pick an album by its cover and a song by its name. Choose by what the user is doing on this screen, not by what the data is.

### Pricing cards: decide before reading

- **One filled button, on the recommended plan.** With equal buttons the user reads every price, then every heading, then every feature list. One filled button says which next step is expected. Give the same card an accent border and the lighter background and it reads as the chosen one before the user reads a word (the selection-state exception in §4). Every other plan stays outlined and plain. One offer and annual by default still apply (§16 Paywalls).
- **Line up the rows across cards.** One longer description pushes that card's price and button down, and nothing aligns. `margin-top: auto` on the button fixes it only when the button is the last element. When features sit under the button, make the cards share rows with `subgrid` (§11).

### Answer the worry beside the button

Right before a click, users hesitate. Am I paying the second I press this? Answer it in one line directly under the button: "You won't be charged yet" on a booking form, "Cancel anytime" on a pricing card, "No card needed" on a signup form. The other common worry is fees and taxes showing up later, so put the total with taxes above the button (§20). Find what this user worries about at this click and write that line. It costs one line of text.

On a long detail page, keep the booking or checkout card on screen so the button is there the moment the user decides:

```scss
.booking {
  position: sticky;
  top: calc(var(--header-height, 3.5rem) + 1rem);
  align-self: start;
}
```

`align-self: start` matters in a grid or flex column. A stretched item fills the column and has no room to stick.
