# Freelancer Limeira Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the public home page as a concise Freelancer Limeira landing page that guides Limeira workers and hirers to the existing sign-in flow.

**Architecture:** Keep the page as a Next.js Server Component, use the existing `/entrar` route for each CTA, and use Next.js Image Optimization for the supplied local photo. Scope all new styling to landing-page classes and update the shared visible brand and metadata.

**Tech Stack:** Next.js 16.5.1 App Router, React 19, TypeScript, CSS, built-in `next/image`.

**Spec:** `C:\Users\Yam\.codex\attachments\908a44cb-95fe-4c94-8cbc-7a5932da3aca\Texto colado.txt`

## Global Constraints

- Keep the work local; add no new product flows, lead form, external account, or real data.
- Use the visible brand `Freelancer Limeira`; do not present `Novomec` as the landing-page brand.
- Preserve the CTA copy `Entre agora` and route it to `/entrar`.
- Use only claims and copy supplied by the spec; invent no users, jobs, testimonials, ratings, logos, or metrics.
- Keep the primary CTA visible before the image on mobile.
- Do not claim guaranteed attendance, payment, or zero risk.

## Review Focus

- Small mobile viewport: headline and primary CTA remain before the image and are not clipped.
- Keyboard navigation: both CTAs and the discreet sign-in link show visible focus.
- The asset is served locally with intrinsic dimensions and responsive optimization.
- Shared login/account routes keep their navigation usable after the landing-page brand change.
- Portuguese accents and exact approved copy survive rendering and metadata generation.

---

### Task 1: Lock the landing-page contract with a test

**Files:**
- Create: `tests/landing-page.test.ts`
- Test current: `src/app/page.tsx`

**Interfaces:**
- Consumes: Node built-in `node:test`, `node:assert/strict`, and `node:fs`.
- Produces: a regression check for required copy, `/entrar` CTA targets, and no lead form.

- [ ] Add a test asserting the exact brand, headline, supporting copy, steps, method signals, final CTA, and `/entrar` destination appear in the page source.
- [ ] Assert the public landing page contains no `<form>` or contact fields.
- [ ] Run `npm test`; confirm the new assertions fail because the existing landing page uses the old copy and has no required sections.

### Task 2: Build the landing-page content and local hero image

**Files:**
- Create: `public/freelancer-limeira-hero.png` (copy from project asset `LP`)
- Modify: `src/app/page.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/entrar/page.tsx`
- Test: `tests/landing-page.test.ts`

**Interfaces:**
- Consumes: existing `/entrar` route and static local image optimization.
- Produces: a server-rendered landing page with a local branded header, centered hero copy, the hero photo after the mobile CTA, three concise steps, method signals, and a repeated CTA.

- [ ] Copy `LP` to the public asset path; do not alter the source asset.
- [ ] Implement the specified copy and sections using semantic headings/lists, descriptive image alternative text, and `next/image` with known dimensions, responsive `sizes`, and preload only if the asset is selected as above-the-fold LCP.
- [ ] Route both `Entre agora` links to `/entrar` and change shared visible branding/metadata to Freelancer Limeira without changing authentication behavior.
- [ ] Run `npm test`; confirm the landing-page contract tests pass.

### Task 3: Style the responsive conversion flow

**Files:**
- Modify: `src/app/globals.css`
- Test: `tests/landing-page.test.ts`

**Interfaces:**
- Consumes: semantic classes from `src/app/page.tsx`.
- Produces: mobile-first warm off-white, bottle-green, amber, and graphite styling; a compact mobile hero with the CTA before the photo; spacious desktop layout; readable steps and focus-visible controls.

- [ ] Add responsive landing styles scoped to `.landing-*` classes; avoid adding competing cards, shadows, gradients, or long navigation.
- [ ] Preserve visible keyboard focus and sufficient contrast for CTA, links, body text, and amber accents.
- [ ] Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
- [ ] If the local server pattern is available, request `/` and `/entrar` over HTTP and confirm both routes return successfully and the home response contains the required brand/CTA.

## Self-Review

- Map every section and criterion in the supplied UI/UX instruction to Tasks 1–3 before closing the work.
- Confirm no downstream feature (lead capture, job search, or profile form) is added to the public landing page.
- Report any item that cannot be verified locally instead of claiming it passed.
