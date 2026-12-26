---
name: conversion-optimization
description: Conversion rate optimisation for Anthariksha Trekkers — booking and enquiry funnel review, BookingModal and PlanTrip forms, CTAs, WhatsApp handoff, trust signals (verified reviews, policies, safety), mobile UX, accessibility and A/B test design. Use when bookings or enquiries are low, redesigning a booking step, improving trek or campaign landing pages, or planning experiments.
---

# Conversion Optimisation — Anthariksha Trekkers

## Purpose

Make it easier and safer for visitors to book a trek or send an enquiry, using evidence-based changes that respect the existing design system and privacy rules.

## Project context

- Booking entry points: `src/components/BookingModal.jsx`, `src/components/Batches.jsx`, `src/components/PlanTrip.jsx`, `src/components/SearchWidget.jsx`, campaign popup `src/components/CampaignPopup.jsx`, floating CTAs `WhatsAppFloat.jsx` / `ContactUsFloat.jsx`.
- Booking logic: `src/lib/bookingService.js`, `src/lib/bookingRequest.js`, `src/lib/pricing.js`, `src/lib/pricingRules.js`, coupons/campaign rules in `src/lib/campaignPackageRules.js`; payments via `supabase/functions/payment-gateway` (Razorpay).
- Customer auth: `src/components/CustomerAuthModal.jsx`, `/login`, `/my-bookings`.
- Trust: moderated reviews (`src/components/Testimonials.jsx`, `/review`), policies (`/booking-policy`, `/cancellation-refund-policy`, `src/config/cancellationPolicy.js`), `TrekGuidelines.jsx`, certificate verification `/verify-certificate`.
- Known issue (docs/seo/SEO_06): the campaign popup opens automatically and hurts LCP and mobile UX — an owner decision is pending.
- Design system: Tailwind tokens and components in `src/design/`; Framer Motion animations.

## Hard limits

- Do not change prices, discounts, coupon rules, cancellation terms, consent text or legal copy — these are owner/legal decisions.
- Never add dark patterns: fake scarcity or countdowns, pre-ticked consent boxes, hidden fees, confirm-shaming, forced account creation where not required, deceptive urgency.
- Do not weaken validation, rate limits, consent capture, authentication or payment verification to "reduce friction".
- Do not fabricate baseline conversion rates or uplift predictions. Use owner-supplied data or say "not measured".
- Experiments that need analytics tooling go through `digital-marketing-analytics` (consent, CSP, subprocessors).
- Code changes are proposals: show diffs, run tests, no commit or deploy without approval.

## Workflow

1. **Define the conversion** — booking request submitted, payment completed, WhatsApp enquiry clicked, review submitted. Agree the definition with the owner.
2. **Map the funnel** — landing page → trek page/modal → batch selection → details form → consent → payment/confirmation. Note each step's file.
3. **Heuristic audit** (run the app locally with `npm run dev`; test on a 360–414 px wide mobile viewport):
   - Clarity: price, dates, inclusions, difficulty, pickup point visible before the form.
   - Friction: number of fields, input types (`tel`, `email`), autofill, error messages next to fields, preserved input after errors.
   - Trust: verified reviews, safety and policy links near the CTA, contact options.
   - Distraction: popups, competing CTAs, autoplay media.
   - Accessibility: labels, focus order, keyboard use in modals, contrast, tap targets ≥ 44 px.
   - Performance: slow LCP/INP on the step (see `web-performance`).
4. **Evidence** — combine audit findings with owner data (booking counts per step, drop-off, customer feedback). Label each finding: observed / measured / hypothesis.
5. **Prioritise** — impact × confidence ÷ effort; quick fixes first (copy, field order, error states).
6. **Experiment design** (if traffic allows) — hypothesis, primary metric, guardrail metrics (refund requests, support load), minimum sample/duration, stop rules. With low traffic, prefer sequential before/after with clear caveats over underpowered A/B tests.
7. **Implement as a proposal** — minimal diff in existing components; run `npm run test:site`, `npm run test:hardening` and relevant suites; report exact results.

## Quality checklist

- [ ] Conversion definition agreed and written down
- [ ] Each finding labelled observed / measured / hypothesis with evidence
- [ ] No dark patterns; consent and legal text untouched
- [ ] Prices, policies and payment flows unchanged unless owner-approved
- [ ] Mobile and keyboard tested; accessibility issues listed
- [ ] Tests run and results reported exactly
- [ ] No invented baselines or uplift figures
- [ ] No commit or deployment without approval
