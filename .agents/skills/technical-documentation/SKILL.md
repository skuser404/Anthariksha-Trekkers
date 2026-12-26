---
name: technical-documentation
description: >-
  Use this skill when creating, maintaining, or auditing engineering manuals,
  ADRs, runbooks, scorecards, risk registers, and handover documentation under
  docs/technology/ without overwriting prior reports or SEO docs.
---

# Technical Documentation

## Purpose
Keep Anthariksha Trekkers documentation accurate, evidence-backed, navigable, and cleanly separated from Claude-owned SEO/marketing documentation.

## When to Activate
- Writing or updating docs in `docs/technology/`, `README` files, SQL execution runbooks, or scorecards.

## Required Inspection Steps
1. Check existing directories (`docs/technology-audit/`, `docs/implementation/`, `docs/enterprise/`, `docs/seo/`, `docs/digital-growth/`) to avoid overwriting or colliding with existing files.
2. Collect live evidence (exact file paths, line references, test outputs, build sizes, `git status`) before authoring claims.

## Engineering Standards
- Label every claim truthfully (`[SOURCE]`, `[EXECUTED]`, `[PRIOR-DOC]`, `NOT RUN`, `BLOCKED`).
- Never mark code-only work as `Production verified` or invent contacts, pricing, legal values, or tool access.
- Use clickable `file:///` links with forward slashes on Windows and concise structured tables.
- Preserve existing documents (`docs/technology-audit/*`, `docs/implementation/*`); do not duplicate SEO docs (`docs/seo/`, `docs/digital-growth/`).

## Security Requirements
- Zero secrets, passwords, access tokens, `.env*` values, or real customer PII in any document.
- Redact secret matches to file path + line/fingerprint only.

## Validation Procedures
1. Verify all referenced file paths exist on disk.
2. Run `npm.cmd run scan:secrets` after writing docs.
3. Confirm weighted scorecard arithmetic sums accurately to 100% weight.

## Common Failure Patterns
- Stale README counts (`PENDING_EXECUTION/README.md` drift) or colliding report numbering (`74_*`, `76_*`).
- Overstating static tests as live E2E or claiming 100% completion while Production migrations/deploys remain pending.

## Acceptance Criteria
- Every document in `docs/technology/` is grounded in verified codebase evidence and clearly separates implemented, tested locally, Staging validated, and Production verified states.

## References to Official Documentation
- Diátaxis Documentation Framework: https://diataxis.fr/
- GitHub Flavored Markdown Spec: https://github.github.com/gfm/
