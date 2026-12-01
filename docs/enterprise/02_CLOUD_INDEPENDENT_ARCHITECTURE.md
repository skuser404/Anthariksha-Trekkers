# Stage 2 — Cloud-Independent Target Architecture & Multi-Cloud Migration Assessment

**Date:** 2026-11-26  
**Code Layer:** [`src/services/platform/`](../../src/services/platform/platformClient.js)

---

## 1. Layered Cloud-Independent Architecture

```mermaid
flowchart TD
  PublicUI["Public Website & Admin Control Centre (React 18 SPA)"] --> PlatformFacade["Platform Service Facade (src/services/platform/platformClient.js)"]
  PlatformFacade --> BusinessLogic["Business Logic & Validation Layer (pricing.js, cms.js, privacy.js, adminModules)"]
  BusinessLogic --> Contracts["Provider Interface Contracts (contracts.js: Repository, Auth, Storage, Email, Cloud)"]
  Contracts -->|"Active Today"| SupaAdapter["Supabase Adapter (supabaseAdapter.js + Edge Functions)"]
  Contracts -->|"Target / REST Gateway"| AwsAdapter["AWS Adapter (API Gateway + Lambda + RDS PostgreSQL + Cognito + S3 + SES)"]
  Contracts -->|"Target / REST Gateway"| GcpAdapter["GCP Adapter (Cloud Run + Cloud SQL PostgreSQL + Identity Platform + GCS)"]
  Contracts -->|"Target / REST Gateway"| AzAdapter["Azure Adapter (Azure Functions + Azure Postgres + Entra External ID + Blob)"]
```

### Architectural Rules Enforced
1. **No Raw Infrastructure Credentials in Browser:** AWS IAM keys, GCP service account JSONs, Azure storage SAS tokens, SMTP passwords, and Supabase `service_role` keys **never** touch React components or `localStorage`. External clouds (`aws`, `gcp`, `azure`, `custom`) integrate strictly over authenticated HTTPS BFF/API gateways.
2. **Database Portability (`PostgreSQL Core`):** Schema relies strictly on standard PostgreSQL 16/17 types (`uuid`, `text`, `integer` paise, `jsonb`, `timestamptz`) so schema & data transfer cleanly to **Amazon RDS/Aurora PostgreSQL**, **Cloud SQL for PostgreSQL**, or **Azure Database for PostgreSQL**.
3. **RLS Translation Boundary:** Supabase uses PostgreSQL Row Level Security tied to `auth.uid()`. Moving off Supabase requires replacing PostgREST + `auth.uid()` RLS with an API layer (Lambda / Cloud Run / Azure Functions) enforcing identical tenant/RBAC authorization middleware (`user_id` & `admin_role_assignments`) + session-context `SET LOCAL`.

---

## 2. Provider Capability Comparison

| Capability | Supabase (Current) | AWS | Google Cloud | Microsoft Azure |
|---|---|---|---|---|
| Relational DB | PostgreSQL 17 (Managed) | Amazon RDS / Aurora Postgres | Cloud SQL (PostgreSQL) | Azure Database for PostgreSQL |
| Auth & MFA | Supabase Auth (PKCE + TOTP) | Amazon Cognito + Custom Auth Triggers | Identity Platform / Firebase Auth | Microsoft Entra External ID |
| Object Storage | Supabase Storage (S3-backed) | Amazon S3 + CloudFront | Cloud Storage + Cloud CDN | Azure Blob Storage + Front Door |
| Transactional Email | External SMTP / Resend via Edge Fn | Amazon SES | External SMTP / SendGrid / Mailgun | Azure Communication Services / Graph |
| Serverless Compute | Supabase Edge Functions (Deno) | AWS Lambda + API Gateway | Cloud Run (Containers) | Azure Functions |
| Secret Management | Supabase Vault / Secrets | AWS Secrets Manager | Secret Manager | Azure Key Vault |
| Row Level Security | Native PostgREST + `auth.uid()` | **Manual Backend Middleware + DB Context** | **Manual Backend Middleware + DB Context** | **Manual Backend Middleware + DB Context** |

---

## 3. Multi-Cloud Migration Estimates & Explicit Assumptions

> **Honesty Rule:** Live database rows currently measure `2` profiles and `0` bookings/treks overrides in remote Postgres (while local static catalogue ships 25 treks & ~60 WebP assets totaling ~`12 MB` in `public/images/`). Live user password hashes cannot be exported across providers without reset flows or custom hash-migration hooks unless exported by provider-supported mechanisms.

| Metric | Supabase -> AWS | Supabase -> GCP | Supabase -> Azure |
|---|---|---|---|
| **Auto-Migratable Schema** | SQL DDL tables, FKs, indexes, constraints (~90%) | SQL DDL tables, FKs, indexes (~90%) | SQL DDL tables, FKs, indexes (~90%) |
| **Manual Intervention Required** | Replace PostgREST RLS (`auth.uid()`), rewrite auth JWT verification (`Cognito`), remap `storage.buckets` -> S3 presigned URLs, configure SES DKIM | Replace PostgREST RLS -> Cloud Run JWT middleware, Identity Platform mapping, GCS signed URLs | Replace PostgREST RLS -> Azure Functions middleware, Entra ID OIDC claims, Blob SAS |
| **Est. DB Data Transfer (Current)** | `< 5 MB` (live tables) — **Future scale requires measurement** | `< 5 MB` (live tables) | `< 5 MB` (live tables) |
| **Est. Media Asset Transfer** | `~12–45 MB` (`public/images` + future bucket uploads — exact Drive links external) | Same | Same |
| **Estimated Engineering Effort** | **2–4 engineering weeks** (API Gateway/Lambda BFF + Cognito auth + S3 + testing) | **2–4 engineering weeks** (Cloud Run API + Identity Platform + GCS + testing) | **2.5–4.5 engineering weeks** (Functions API + Entra + Blob + testing) |
| **Expected Cutover Downtime** | `5–15 minutes` (read-only maintenance window + DNS TTL pre-lowered) | `5–15 minutes` | `5–15 minutes` |
| **Monthly Infra Cost** | `Requires measurement` against live traffic & RDS instance class (e.g. `db.t4g.micro` vs Serverless) | `Requires measurement` against Cloud SQL tier & egress | `Requires measurement` against Burstable Postgres tier |

**Mandatory Rollback Plan:** Keep source Supabase project **read-only / paused but intact** for a minimum 14-day soak period post-cutover (`never` auto-delete source DB), retaining DNS rollback (`CNAME` TTL = `60s`) and checksum-verified pre-cutover `pg_dump`.
