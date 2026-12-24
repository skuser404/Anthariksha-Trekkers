---
name: api-security
description: >-
  Use this skill when modifying or auditing Supabase Deno Edge Functions
  (admin-secure-ops, payment-gateway, whatsapp-messaging), CORS, webhooks,
  rate limits, body caps, idempotency, or external outbound calls.
---

# API Security

## Purpose
Harden all HTTP/Edge Function boundaries against unauthorized calls, CORS misconfiguration, replay attacks, race conditions, SSRF, and abusive payloads.

## When to Activate
- Editing any file under `supabase/functions/**` or adding API/webhook endpoints or `platformClient` gateway adapters.

## Required Inspection Steps
1. Read `handler.ts`, `index.ts`, and domain modules (`operationsOps.ts`, `bookingOps.ts`, `razorpay.ts`, `whatsapp-messaging/handler.ts`).
2. Verify `supabase/config.toml` `verify_jwt` settings match each function's authentication design.
3. Inspect origin allowlists, UTF-8 byte-length body caps, HMAC verification, rate limiting, and outbound URL/SMTP allowlists.

## Engineering Standards
- Enforce explicit `ALLOWED_ORIGINS` allowlist with zero wildcard `*` CORS.
- Cap chunked request bodies by actual UTF-8 byte length (not `Content-Length` header or UTF-16 `.length`).
- Evict expired rate-limit buckets selectively (never `.clear()` all buckets) and plan migration to DB-backed `consume_rate_limit` for cross-isolate coordination.
- Return consistent, redacted error payloads; never leak raw SMTP/Postgres error stacks to callers.

## Security Requirements
- Verify `auth.getUser(token)` before serving authenticated configuration (`payment-gateway` `config`).
- Require strict `/^Bearer\s+/i` prefix on dispatch tokens (`whatsapp-messaging`).
- Verify webhook HMAC-SHA256 in constant time before consuming idempotency keys.
- Claim queued work atomically (`delivery_status = 'processing'`) to prevent concurrent double-sends.
- Require `APPROVED_SMTP_HOSTS` + `ENFORCE_SMTP_ALLOWLIST=true` in Production before enabling SMTP egress.

## Validation Procedures
1. `node scripts/test_payment_gateway.mjs`
2. `node scripts/test_whatsapp_messaging.mjs`
3. `node scripts/test_tech_completion_fixes.mjs`
4. `node scripts/test_security_remediation_sprint.mjs`
5. `deno check` once Deno is installed in CI/dev.

## Common Failure Patterns
- Calling `adminClient.rpc()` for `auth.uid()`-gated RPCs (`operationsOps.ts`).
- Accepting caller-controlled `body.is_marketing` or `body.idempotency_key`.
- Relying solely on `Content-Length` or in-memory per-isolate rate maps.

## Acceptance Criteria
- Every endpoint authenticates, authorizes, validates byte-bounded input, handles duplicates idempotently, and redacts internal errors.
- Unapproved origins and invalid HMAC signatures fail closed.

## References to Official Documentation
- Supabase Edge Functions: https://supabase.com/docs/guides/functions
- OWASP API Security Top 10: https://owasp.org/API-Security/
- Deno Runtime Security: https://docs.deno.com/runtime/fundamentals/security/
