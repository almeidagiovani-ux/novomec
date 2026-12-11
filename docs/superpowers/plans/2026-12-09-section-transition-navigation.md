# Fixed Full-Width Section Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep one full-width navigation bar fixed at the top and align every section destination beneath it.

**Architecture:** Wrap the current header's centered `.shell.top` grid in a full-width sticky wrapper. In the existing client `SectionNav`, measure the wrapper, use that height for document `scroll-padding-top`, and choose the active section by the section boundary at the header's lower edge.

**Tech Stack:** Next.js 16.5.1 App Router, React client component, global CSS.

**Spec:** `docs/superpowers/specs/2026-12-09-section-transition-navigation-design.md`

## Global Constraints

- Keep the existing four section IDs, nav labels, links, routes, and page content.
- Use one sticky navigation; do not add menus inside the sections.
- Keep the band full viewport width and its controls aligned to the existing 70rem shell.
- Use `scroll-padding-top` based on the measured responsive header height.
- Do not use the browser or run/add tests; review source changes statically.

## Review Focus

- Desktop and mobile header heights both align anchor destinations below the bar.
- All four anchors (`inicio`, `categorias`, `explore`, `limeira`) use the same offset.
- Manual and smooth scrolling update the active link as the next section reaches the header.
- Profile/login pages keep their existing content and the header shell alignment.
- Reduced motion disables smooth scrolling and animated nav feedback.

---

### Task 1: Make the sticky header span the viewport

**Files:**
- Modify: `src/app/layout.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: an outer `.siteHeader` sticky wrapper and the current inner `.shell.top` grid.

- [x] **Step 1: Wrap the existing controls in `.siteHeader`**

Keep brand, `SectionNav`, and `HeaderAccessLink` in the inner `.shell.top`; keep the outer header adjacent to `main.shell` for existing route-specific CSS selectors.

- [x] **Step 2: Move sticky background and full-width border to the wrapper**

Use a warm-cream background, subtle border and shadow on the full-width wrapper. Keep the current grid widths and gaps on the centered inner shell.

- [x] **Step 3: Preserve the mobile header layout and prior nav typography**

Keep the two-row mobile arrangement, uppercase bold nav links, subtle outline/shadow, gold active marker, and clear focus ring.

**Static review:** Confirm the wrapper spans its containing viewport and `.top` still uses the centered `.shell` width.

### Task 2: Align anchors and track the active section

**Files:**
- Modify: `src/app/_components/section-nav.tsx`
- Modify: `src/app/globals.css`
- Modify: `src/app/landing.module.css`

**Interfaces:**
- Consumes: `.siteHeader` from Task 1.
- Produces: `--site-header-height` on the document root and `aria-current="location"` on the link for the active section.

- [x] **Step 1: Measure the responsive header height**

Use `ResizeObserver` on `.siteHeader`, set `--site-header-height` to its pixel height, and remove the observer and CSS variable on cleanup.

- [x] **Step 2: Apply a shared anchor offset**

Set `html { scroll-padding-top: var(--site-header-height, 5rem) }`. Remove the inconsistent `7.5rem` scroll margins from `.hero`, `.demoSection`, and `.closing`; the global offset covers all four section IDs, including `categorias`.

- [x] **Step 3: Track section boundaries at the bar's lower edge**

Use the ordered existing section IDs and a request-animation-frame-throttled scroll handler. Select the last section whose top is at or above the measured header bottom; update React state only when the ID changes.

**Static review:** Confirm the link IDs match the landing section IDs, one shared offset is present, and reduced-motion rules cover smooth scrolling and link transitions.
