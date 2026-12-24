---
name: application-security
description: >-
  Use this skill when performing OWASP ASVS/Top 10 security reviews, threat
  modelling, XSS/injection/upload/path-traversal hardening, CSP tuning, or
  secret scanning in Anthariksha Trekkers.
---

# Application Security

## Purpose
Prevent exploitable vulnerabilities across React UI, file parsers, Edge Functions, headers/CSP, and client-side data rendering using OWASP ASVS and Top 10 guidance.

## When to Activate
- Reviewing PRs/diffs, new inputs, file uploads/imports, markdown/HTML renderers, redirects, CSP headers, or security audit findings.

## Required Inspection Steps
1. Scan `src/` and `supabase/functions/` for dangerous sinks (`eval`, `innerHTML`, `dangerouslySetInnerHTML`, `window.open`, `target="_blank"`, `decodeURIComponent`, URL builders).
2. Check `vercel.json` headers/CSP, `src/lib/safeRedirect.js`, `src/lib/imageValidation.js`, `src/lib/spreadsheetImport.js`, `src/lib/markdown.jsx`, and `src/lib/groupTemplates.js`.
3. Run `npm.cmd run scan:secrets` and review any non-`INFO` findings without printing secret values.

## Engineering Standards
- Treat all browser input, query parameters, uploaded files, and external webhooks as untrusted.
- Validate uploads by magic bytes, extension/MIME agreement, size caps, and markup rejection (`validateImageFile`).
- Bound decompression streams (`.xlsx`/ZIP) with strict byte caps and offset bounds checks (`inflateRawBytes`).
- Escape HTML entities including apostrophes (`&#39;`), neutralize spreadsheet formula injection, and strip CRLF headers on email subjects/fields.

## Security Requirements
- Maintain HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP, and `no-store`/`noindex` on admin/lead portals.
- Block protocol-relative `//`, `javascript:`, and unexpected `http://` links in markdown/URL helpers.
- Never reproduce secret values in logs, diffs, or reports.

## Validation Procedures
1. `npm.cmd run scan:secrets`
2. `node scripts/test_tech_completion_fixes.mjs`
3. `node scripts/test_security_remediation_sprint.mjs`
4. `npm.cmd run test:security` and `npm.cmd run test:p0`.

## Common Failure Patterns
- Unbounded `DecompressionStream` zip bombs in spreadsheet imports.
- Rendering admin email previews directly in the host DOM instead of `<iframe sandbox="">`.
- Assuming `scan:secrets` covers files `> 5 MB` or git-ignored directories (`ANTHARIKSHA_PRODUCTION_SQL/`, `docs/security/`).

## Acceptance Criteria
- Zero Critical/High exploitable code sinks in active app/Edge code.
- Automated security regression tests and secret scan pass with `0` blocking findings.
- Open residual risks (e.g., CSP `unsafe-inline`, major CVEs, WAF/DDoS) explicitly documented.

## References to Official Documentation
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- OWASP Top 10: https://owasp.org/www-project-top-ten/
- OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/
- MDN Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
