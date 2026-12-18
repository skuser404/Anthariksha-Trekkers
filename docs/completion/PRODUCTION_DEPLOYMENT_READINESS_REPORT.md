# Production deployment readiness report

Date: 2026-12-15.

## Verdict: NOT READY

Production is live and working with the last deployment (commit 5387d89, 2026-12-12). The work since then is local, unreviewed and untested. Do not deploy it yet.

## 1. Blockers

| # | Blocker | Clears when |
|---|---|---|
| PR-01 | Production database lacks steps 43, 47, 50, 52 and later. The newer frontend and admin screens expect them. | A separate production reconciliation package is prepared, reviewed and approved (AP-06), then run after a backup. |
| PR-02 | About 70 frontend and backend files are uncommitted, from two workstreams. They include the sign-in fixes from reports 85/86, the SEO fixes from report 88 and the research import from the frontend workstream. | Reviewed and committed in groups (AP-07), with a Preview deployment checked. |
| PR-03 | Research data (step 55) is on staging with unverified third-party content and public read access. | Step 65 runs (AP-01). Step 55 is **not** taken to production until OD-01 to OD-04 are decided. |
| PR-04 | Formal QA has not run. | `DEFERRED_TESTING_AND_QA_PLAN.md` A–G pass on staging. |
| PR-05 | Legal drafts have `null` fee values. | OD-06 settled and lawyer-reviewed. |

## 2. Not blockers (can stay off at launch)

- Online payments stay switched off; the "Online Payment Coming Soon" label is correct until EC-01 to EC-03 are complete and tested.
- Email delivery stays off until EC-04 to EC-07 are done.
- WhatsApp stays disabled.

## 3. Deployment sequence (when the blockers are cleared)

1. Take a backup of production (database and storage manifest).
2. Run the reviewed production package, then its verification files.
3. Deploy the frontend to Preview, run QA-SEO and a smoke test, then promote it to production.
4. Resubmit the sitemap in Search Console.
5. Keep the rollback ready: the R files per step, and a Vercel instant rollback to the previous deployment.

No step in this list has been carried out.
