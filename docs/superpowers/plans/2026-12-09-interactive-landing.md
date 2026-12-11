# Interactive Freelancer Limeira Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a responsive, modern landing page with clear entry actions and an accessible role-based demo while changing only the public landing.

**Architecture:** Keep the hero, copy, local restaurant image, and page sections in the Next.js Server Component. Isolate only the demo selector in a small Client Component; use CSS for the single image zoom and short demo transition. Both CTAs point to the existing `/entrar` journey.

**Tech Stack:** Next.js 16.5.1 App Router, React 19, TypeScript, CSS, existing `next/image` and `next/link`.

**Spec:** Codex delegation from Giovanni, 2026-12-09, in the current chat.

## Global Constraints

- Change only public landing assets, `src/app/page.tsx`, a landing-only component, styles, and targeted tests.
- No backend, signup, account flow, Phase 3, external dependency, deployment, or publishing changes.
- Keep the primary page content server-rendered; client JavaScript is limited to the two-state demo.
- No dead CTA; both actions use the existing `/entrar` route. Report that job publication itself is not implemented yet.
- The supplied restaurant photo is local at project root as `LP`; preserve that source.
- Honor reduced-motion preferences for the image zoom and demo transition.
- Keep mobile CTAs before the photo and visible at 390×844.

## Review Focus

- At 390×844, both CTAs are visible before scrolling and before the photo.
- At 1440 px, text stays left and the photo stays right without text over faces.
- Tab controls retain focus and switch with keyboard arrows, Home/End, Enter, and Space.
- Role panel content changes without layout jumps and is labeled as a demonstration.
- Reduced motion removes the photo zoom and demo reveal transition.

---

### Task 1: Update landing acceptance tests

**Files:**
- Modify: `tests/landing-page.test.ts`
- Current page: `src/app/page.tsx`

**Interfaces:**
- Consumes: Node built-in test APIs and filesystem.
- Produces: regression checks for exact heading, both CTA labels/destinations, local image, and isolated demo component.

- [ ] Update the tests for the new title, two actions to `/entrar`, photo, and demo component.
- [ ] Run `npm test`; confirm the new landing assertions fail against the old page.

### Task 2: Implement the Server Component landing and keyboard-accessible demo

**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/app/_components/demo-switcher.tsx`
- Test: `tests/landing-page.test.ts`

**Interfaces:**
- Consumes: local `public/freelancer-limeira-hero.png`, existing `/entrar`, Next Image/Link.
- Produces: desktop split hero, two live entry links, and a two-tab demo whose fictional content changes without moving focus.

- [ ] Render `Diárias e vagas em Limeira e região`, concise supporting copy, CTA labels, and the photo on the server.
- [ ] Keep the photo after both CTAs in source and mobile layout; use `Image fill`, responsive sizes, and a clipped reserved-aspect-ratio frame.
- [ ] Add a client-only tablist with arrow/Home/End keyboard behavior, retained button focus, `aria-selected`, and labeled panel.
- [ ] Show one fictional worker-side daily job and two fictional contractor-side profiles, each marked `Demonstração`.
- [ ] Run `npm test`; confirm the contract tests pass.

### Task 3: Apply restrained motion and responsive styles

**Files:**
- Modify: `src/app/globals.css`
- Test: browser checks at 390×844 and 1440×900.

**Interfaces:**
- Consumes: landing and demo component classes.
- Produces: warm background, bottle-green action, high-contrast secondary action, responsive crop, one 10-second image zoom, and 180 ms opacity/transform demo transition.

- [ ] At desktop, use a left text column and right image frame; at mobile, stack the CTAs before the frame.
- [ ] Animate only image scale from 1 to 1.045 once; keep it static when reduced motion is requested.
- [ ] Limit demo content transition to opacity and transform and disable it with reduced motion.
- [ ] Verify both CTAs, keyboard selector, visible focus, and reduced-motion behavior in the local preview at the requested widths.

### Task 4: Verify and hand off preview

**Files:**
- Inspect: `src/app/page.tsx`, `src/app/_components/demo-switcher.tsx`, `src/app/globals.css`

- [ ] Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
- [ ] Check the local HTTP destinations for both CTA links.
- [ ] Report the unavailable vacancy-publication route, exact files, commands, and actual results.
- [ ] Leave the local dev preview available and stop before any Phase 3 work.

## Self-Review

- Confirm every requirement in Giovanni's delegation maps to a task above.
- Confirm the only client-side state is the demo mode and no new dependency/backend flow was added.
- Do not claim visual, keyboard, or reduced-motion checks until they are run against the local preview.
