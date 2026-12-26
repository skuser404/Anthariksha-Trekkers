---
name: cloud-infrastructure
description: >-
  Use this skill when auditing or modifying Vercel hosting configuration,
  Supabase project settings, Edge Function deployment topology, caching headers,
  domains, TLS, or environment separation for Anthariksha Trekkers.
---

# Cloud Infrastructure

## Purpose
Maintain clean, resilient, least-privilege, and cost-conscious Vercel + Supabase cloud topology with explicit Staging/Production separation.

## When to Activate
- Touching `vercel.json`, `supabase/config.toml`, `.env*.example`, domain/TLS configs, or reviewing infrastructure/shared-DB blast radius.

## Required Inspection Steps
1. Read `vercel.json`, `supabase/config.toml`, `.env.example`, `.env.staging.example`, `.env.production.example`, and `docs/enterprise/43_CLOUD_PORTABILITY_AND_DISASTER_RECOVERY.md`.
2. Confirm local link via `supabase/.temp/project-ref` (must point to Staging `uygidabjpzbcmmgwnrku`, never accidentally Production).
3. Verify external service dependencies (Vercel, Supabase, SMTP/Resend, Razorpay disabled, Meta WhatsApp disabled, Google Sync disabled).

## Engineering Standards
- Preserve SPA fallback in `vercel.json` while ensuring missing `/assets/*` files return real 404s.
- Apply immutable caching to hashed `/assets/*` and explicit `Cache-Control` to root media (`.mp4`, `.webp`, `.png`, `.jpg`, `.svg`).
- Keep `supabase/functions/payment-gateway` and `whatsapp-messaging` safely gated behind server-side enablement flags (`PAYMENTS_ENABLED`, `WHATSAPP_ENABLED`).

## Security Requirements
- Always pass explicit `--project-ref` on Supabase CLI commands; never run destructive CLI commands against `nyeuhreixmpajemmhhwb`.
- Never alter DNS, TLS, Vercel Production env vars, or paid plans without owner approval.
- Keep `noindex` and `no-store` headers on `/control-room` and `/trek-lead`.

## Validation Procedures
1. `npm.cmd run test:site` (validates Vercel SPA/404 rules and envGuard).
2. `npm.cmd run build:staging` and offline `build:production`.
3. Verify `supabase --version`, `vercel.cmd --version`, and `gh auth status` (no token printing).

## Common Failure Patterns
- Running `vercel` `.ps1` wrapper under restricted PowerShell 5.1 ExecutionPolicy (use `vercel.cmd`).
- Leaving stale Netlify files (`public/_headers`, `public/_redirects`) creating confusion.
- Co-hosted Production DB PITR/settings affecting the other application unexpectedly.

## Acceptance Criteria
- Complete environment isolation between Staging and Production.
- Reproducible build and rollback path documented for Vercel and Edge Functions.

## References to Official Documentation
- Vercel Configuration (`vercel.json`): https://vercel.com/docs/projects/project-configuration
- Supabase CLI Reference: https://supabase.com/docs/reference/cli
- Supabase Production Checklist: https://supabase.com/docs/guides/deployment/going-into-prod
