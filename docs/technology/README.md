# Anthariksha Trekkers — Technology & Engineering Hub

**Last Updated:** 2026-12-22
**Repository Root:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Production URL:** https://antharikshatrekkers.com/
**Staging Supabase:** `uygidabjpzbcmmgwnrku` (locally linked in `supabase/.temp/project-ref`, PG `17.12.0.002`)
**Production Supabase:** `nyeuhreixmpajemmhhwb` (**shared DB with 7 other-app tables**, PG `17.11.0.003`, never linked locally)

> [!IMPORTANT]
> **Scope Boundary:** SEO, keyword strategy, sitemaps, Search Console, local SEO, SMO, SEM, and marketing analytics are exclusively owned by Claude (`docs/seo/`, `docs/digital-growth/`, `.claude/`, SEO worktrees). **This hub covers technology, cybersecurity, infrastructure, database, QA, performance, and operations only.**

---

## Safe Developer Workflow Rules

1. **Protect ongoing work:** Never run `git reset --hard`, `git clean`, `git restore`, force-push, or unapproved stashes. Never modify the 5 protected files (`package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`) without owner approval.
2. **Staging first, Production owner-gated:** Always develop/test on Staging (`uygidabjpzbcmmgwnrku`). Never execute SQL, deploy, rotate secrets, or run destructive commands on Production (`nyeuhreixmpajemmhhwb`).
3. **PowerShell 5.1 on Windows:** Use `npm.cmd`, `npx.cmd`, `vercel.cmd` (due to `.ps1` ExecutionPolicy), and `;` instead of `&&`/`||`.
4. **Never commit/print secrets:** `.env.local` and `.env.staging.local` are local-only; always run `npm.cmd run scan:secrets` before proposing commits.
5. **Use Antigravity Engineering Skills:** 20 project-specific reusable runbooks live in `.agents/skills/*/SKILL.md` (`.claude/skills/` remains preserved untouched).

## Document Index (`docs/technology/`)

| # | Document | Purpose |
| --- | --- | --- |
| 01 | [01_COMPLETE_TECHNICAL_ARCHITECTURE.md](./01_COMPLETE_TECHNICAL_ARCHITECTURE.md) | Full-stack topology, modules, portals, routing, data flow |
| 02 | [02_FRONTEND_ENGINEERING_AUDIT.md](./02_FRONTEND_ENGINEERING_AUDIT.md) | React architecture, state, boundaries, UX/a11y, fixes |
| 03 | [03_BACKEND_AND_API_AUDIT.md](./03_BACKEND_AND_API_AUDIT.md) | Edge Functions, RPCs, service layer, resilience |
| 04 | [04_DATABASE_ARCHITECTURE_AND_SECURITY.md](./04_DATABASE_ARCHITECTURE_AND_SECURITY.md) | Schema, RLS, drift, shared Prod DB, migrations `103`–`106` |
| 05 | [05_CYBERSECURITY_AUDIT.md](./05_CYBERSECURITY_AUDIT.md) | OWASP ASVS/Top 10 threat model, headers, uploads, CVEs |
| 06 | [06_AUTHENTICATION_AND_RBAC.md](./06_AUTHENTICATION_AND_RBAC.md) | Customer PKCE, password policy, Admin IAM/MFA, Trek Lead |
| 07 | [07_PRIVACY_AND_DATA_PROTECTION.md](./07_PRIVACY_AND_DATA_PROTECTION.md) | DPDP considerations, consents, suppression, PII, legal flags |
| 08 | [08_BOOKING_AND_PAYMENT_RELIABILITY.md](./08_BOOKING_AND_PAYMENT_RELIABILITY.md) | End-to-end journey, Razorpay backend, idempotency, PDFs |
| 09 | [09_CLOUD_INFRASTRUCTURE_AND_DEVOPS.md](./09_CLOUD_INFRASTRUCTURE_AND_DEVOPS.md) | Vercel, Supabase, CLI/tools, CI/CD, env isolation |
| 10 | [10_MONITORING_AND_OBSERVABILITY.md](./10_MONITORING_AND_OBSERVABILITY.md) | Logging, telemetry strategy, health checks, alert tiers |
| 11 | [11_BACKUP_AND_DISASTER_RECOVERY.md](./11_BACKUP_AND_DISASTER_RECOVERY.md) | Backup coverage gap, KDF, RPO/RTO, shared-DB restore |
| 12 | [12_TESTING_AND_QA_FRAMEWORK.md](./12_TESTING_AND_QA_FRAMEWORK.md) | Test pyramid reality, executed suites, Playwright plan |
| 13 | [13_PERFORMANCE_ENGINEERING.md](./13_PERFORMANCE_ENGINEERING.md) | Bundle deltas, Realtime, caching, media offload backlog |
| 14 | [14_INTEGRATION_INVENTORY.md](./14_INTEGRATION_INVENTORY.md) | Every external provider, auth method, status, owner deps |
| 15 | [15_DEPENDENCY_AND_SUPPLY_CHAIN_AUDIT.md](./15_DEPENDENCY_AND_SUPPLY_CHAIN_AUDIT.md) | `npm audit` GHSAs, `nodemailer`, deprecated deps, upgrades |
| 16 | [16_TECHNICAL_OPERATIONS_MANUAL.md](./16_TECHNICAL_OPERATIONS_MANUAL.md) | Daily ops, support, rollbacks, incident triage, automation |
| 17 | [17_TECHNICAL_RISK_REGISTER.md](./17_TECHNICAL_RISK_REGISTER.md) | Unified severity-ranked risk register with mitigations |
| 18 | [18_TECHNICAL_IMPLEMENTATION_ROADMAP.md](./18_TECHNICAL_IMPLEMENTATION_ROADMAP.md) | Phased engineering plan beyond current milestone |
| 19 | [19_FINAL_TECHNOLOGY_COMPLETION_SCORECARD.md](./19_FINAL_TECHNOLOGY_COMPLETION_SCORECARD.md) | Evidence-based 21-sector scorecard (7 maturity states) |
| 20 | [20_PRODUCTION_READINESS_REPORT.md](./20_PRODUCTION_READINESS_REPORT.md) | Go/No-Go decision, owner approvals, rollout sequence |

*Prior read-only/implementation reports in `docs/technology-audit/` (`01`–`11`) and `docs/implementation/FINAL_PENDING_WORK/` (`72`–`77`) are preserved untouched.*
