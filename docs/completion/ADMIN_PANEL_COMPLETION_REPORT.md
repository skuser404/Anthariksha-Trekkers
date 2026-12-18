# Admin panel completion report

Date: 2026-12-15.

The admin screens belong to the frontend/admin workstream. This report maps each module in `src/admin/Dashboard.jsx` to its backend, as the backend workstream sees it. A module is not "complete" just because its screen exists: signed-in testing on staging has not been done for any of them in this brief.

| Module | Backend | Backend status | Screen status |
|---|---|---|---|
| Overview | `admin_dashboard_summary` (step 62) | Migration prepared but not executed | Exists; uses its own queries today. Can switch to the step 62 summary. |
| Revisions & Approvals, Page Builder, Website CMS, Gallery, Announcements, Legal docs | Steps 03/05/20/22 | Installed | Exists |
| State Tourism (TN, KL, MH, AP) | Steps 23–31 | Installed (23 marker) | Exists |
| Theme Studio | Steps 20/37/41 | Installed | Exists |
| Media Library, Group Pictures, Reviews | Steps 12/13/45 | Installed | Exists |
| Trek Management, Itinerary Editor, Trip Extras, Images | Steps 43/50 | Installed on staging only | Exists |
| **Trip Status** | Step 52 | Installed on staging | Exists |
| **Research Bulk Import** | Step 55 (frontend workstream) | Installed on staging | Exists. **Conflicts with the research rule**: should call step 58 (see the catalogue report). |
| Research review | Step 58 | Migration prepared but not executed | **Not built** |
| Trip Price Editor | Step 43 `admin_save_trek_pricing` | Installed on staging only | Exists |
| States & Regions, Seasonal Campaigns, Homestays, Coupons | Step 50 | Installed on staging only | Exists |
| Ticket & Booking Management, Bookings & Enquiries | Steps 33/47 | Installed | Exists |
| Online payment attempts | Step 60 | Migration prepared but not executed | **Not built** |
| Group Updates, Trek Leads/Pickups/Buses, Collection Monitoring | Steps 35/39 | Installed | Exists |
| Reports (CSV) | Step 62 | Migration prepared but not executed | **Not built** |
| Finance & Audit | Existing views; step 62 reports | Partly prepared | Exists (read-only) |
| Identity & Access, Roles & Audit, Security Centre, Privacy & Compliance | Steps 11/15–19/49 | Installed | Exists |
| Email & SMTP, Email Configuration | `admin-secure-ops`, step 35 | Installed; SMTP not verified | Exists |
| Cloud, Migration Centre, Backup | `admin-secure-ops` backup manifest | Existing | Exists (dry-run and readiness only) |

Permissions are enforced in the database for every module listed. The `cap` values in `Dashboard.jsx` only hide menu items. They are not the security boundary.
