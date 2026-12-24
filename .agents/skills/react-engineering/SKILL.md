---
name: react-engineering
description: >-
  Use this skill when building, fixing, or reviewing React 18 components, hooks,
  routing, error boundaries, forms, accessibility, modals, or async state inside
  Anthariksha Trekkers src/.
---

# React Engineering

## Purpose
Ensure resilient, accessible, leak-free, and responsive React 18.3.1 + React Router 6 + Framer Motion + Lenis code across all Anthariksha Trekkers portals.

## When to Activate
- Editing any `.jsx` or `.js` component, hook, context, router, modal, or form under `src/`.
- Fixing crashes, refetch loops, uncancelled timers/listeners, or accessibility defects.

## Required Inspection Steps
1. Check `src/app/AppRouter.jsx`, `src/app/ScrollManager.jsx`, and `src/design/scrollLock.js` for boundary, route, and overlay rules.
2. Check for existing shared utilities (`src/components/Modal.jsx`, `src/lib/authFlow.js`, `src/lib/imageValidation.js`, `src/lib/resilience.js`).
3. Verify no duplicate listeners, render-time ref mutations, or missing effect cleanup functions.

## Engineering Standards
- Wrap major route groups, global shells, and lazy overlays in scoped ErrorBoundaries with portal-accurate fallback messaging (Public vs Control Room vs Trek Lead).
- Always clean up `setTimeout`, `requestAnimationFrame`, Realtime channels, and event listeners; use `cancelled` flags on async effects.
- Associate every form control with `<label htmlFor>` + `id`, expose async statuses with `role="status"` / `role="alert"`, and honor `prefers-reduced-motion`.
- Coordinate stacked dialogs/drawers through `src/design/scrollLock.js` (topmost Escape only, focus trap, focus restoration).
- Guard nullable properties (`payment_method`, API payloads) and never assume `JSON.parse` or `decodeURIComponent` cannot throw.

## Security Requirements
- Never use `eval`, `new Function`, `innerHTML`, `outerHTML`, `document.write`, or unsanitized `dangerouslySetInnerHTML`.
- Sandbox untrusted HTML previews inside `<iframe sandbox="" srcDoc={...} />`.
- Validate outbound links (`target="_blank"` uses `rel="noopener noreferrer"`; block `//`, `javascript:`, and unexpected `http://` schemes).
- Never treat client-side hidden buttons as authorization.

## Validation Procedures
1. Run targeted suites: `npm.cmd run test:site`, `node scripts/test_tech_completion_fixes.mjs`, `node scripts/test_admin_control_room_scroll.mjs`.
2. Verify `vite:preloadError` recovery and chunk splitting via `npm.cmd run build:staging`.
3. Inspect `git diff --check` for formatting cleanliness.

## Common Failure Patterns
- Placing `selectedParticipantId` in a fetch `useCallback` dependency array (`TrekLeadPortal` refetch loop).
- Leaving `exchangeCodeForSession()` or `getSession()` without `.catch()` and unmount guard.
- Using `useSession()` everywhere without shared awareness of duplicate auth listeners.

## Acceptance Criteria
- Zero uncaught runtime errors on null/missing API fields or cancelled route transitions.
- Zero leaked timers, subscriptions, or scroll-lock states.
- Keyboard, Escape, focus, and label associations pass manual/automated review.

## References to Official Documentation
- React 18 Docs: https://react.dev/reference/react
- React Router v6 Docs: https://reactrouter.com/en/6.30.0
- WAI-ARIA Authoring Practices (Dialogs): https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- MDN Web Docs (iframe sandbox): https://developer.mozilla.org/en-US/docs/Web/HTML/Element/iframe#sandbox
