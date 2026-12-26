---
name: playwright-testing
description: >-
  Use this skill when planning, authoring, or executing cross-browser and mobile
  end-to-end UI tests (desktop 1280x800, mobile 375x812) against Anthariksha
  Trekkers local/staging builds.
---

# Playwright Testing

## Purpose
Provide reliable real-browser E2E coverage across anonymous, customer, Trek Lead, and Admin journeys without risking Production data or protected package files.

## When to Activate
- Setting up Playwright E2E scenarios, verifying nested modals/scroll-lock, checking mobile overflow, or testing auth/review/booking UI flows in Chrome/Edge/WebKit/Firefox.

## Required Inspection Steps
1. Check whether Playwright and browser binaries exist locally (`Get-Command playwright`, `%LOCALAPPDATA%\ms-playwright`, `chrome.exe`, `msedge.exe`).
2. Confirm target server points strictly to Staging (`uygidabjpzbcmmgwnrku`) or local preview — never Production for write scenarios.
3. Verify test accounts exist safely on Staging without exposing passwords in code or logs.

## Engineering Standards
- Test key viewports: `375×812` (mobile), `768×1024` (tablet), `1280×800` (desktop), `1440×900` (wide).
- Cover 5 actor roles: unauthenticated visitor, unauthorized customer, authorized customer, Trek Lead, MFA-verified Admin.
- Assert accessibility roles/labels, Escape/focus restoration on stacked modals (`TrekModal` → `BookingModal` → `TermsModal`), and zero uncaught `pageerror`/console errors.

## Security Requirements
- Never commit test credentials, storageState JSONs, or session cookies; load via CI/env secrets only.
- Never submit real payments or send emails/WhatsApp messages to real customers.
- Block or stub third-party analytics/external payment hosts during smoke runs.

## Validation Procedures
1. Run `npm.cmd run build:staging` and serve `dist/` locally on `127.0.0.1:4173`.
2. Execute Playwright specs (once owner approves installing `@playwright/test` + browser binaries) or delegate interactive smoke checks when available.
3. Capture failure screenshots/traces strictly inside git-ignored test output directories.

## Common Failure Patterns
- Running Playwright against Production URLs with write actions.
- Modifying `package.json`/`package-lock.json` without owner approval when those files are protected.
- Relying on brittle CSS class selectors instead of `getByRole`/`getByLabel`.

## Acceptance Criteria
- Primary customer, admin, Trek Lead, modal, and mobile overflow journeys pass against local/staging preview with zero `pageerror`s.
- Unrun browser tests are explicitly reported as `NOT RUN` (never falsely passed).

## References to Official Documentation
- Playwright Docs: https://playwright.dev/docs/intro
- Playwright Best Practices: https://playwright.dev/docs/best-practices
- Playwright Accessibility Testing: https://playwright.dev/docs/accessibility-testing
