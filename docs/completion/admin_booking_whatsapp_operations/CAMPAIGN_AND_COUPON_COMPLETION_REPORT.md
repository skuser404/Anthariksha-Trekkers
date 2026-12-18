# Campaign popup and coupon completion report (backend)

Date: 2026-12-15. Files: `ANTHARIKSHA_STAGING_SQL/66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql` (with 66R and 67), and the campaign report in step 76.
Gemini's frontend report: `docs/enterprise/CAMPAIGN_AND_COUPON_COMPLETION_REPORT.md`. Gemini's popup is `src/components/CampaignPopup.jsx`.
**Not run, not deployed, not committed.**

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Popup settings on campaigns; one public popup feed; server-side coupon eligibility (departure window, specific dates, audience, "only while the campaign runs"); coupon reserved on the request and applied on the booking; append-only coupon history; staff rule editing and voiding; campaign performance report (step 76) |
| Existing functionality preserved | Every existing campaign and coupon works exactly as before. Every new rule is off by default; popups are off (`popup_enabled = false`) until an administrator turns one on. `preview_booking_pricing` is unchanged. `customer_submit_booking_enquiry_quoted` keeps its 17 arguments; it only passes the departure date to the quote. |
| Migration prepared but not executed | Step 66 on staging |
| Configuration missing | — |
| Owner approval required | Running step 66; which campaign shows a popup, its text, pages and frequency |
| Deferred for QA | The popup on phones; sign-in → resume offer; coupon at the boundary dates |
| Deferred for production | Everything |

## 2. Rules from the brief, and how they hold

| Rule | Implementation |
|---|---|
| Coupons validated on the server | `_booking_quote` (server) decides the discount from the code, trip, party size, departure date and customer. The browser sends only the code. The price the browser shows is never trusted. |
| Opening the popup consumes nothing | `get_campaign_popup` is read-only (`stable`). Signing in consumes nothing. A coupon is **reserved** only when a booking request is saved, and **applied** only when staff create the booking. Closing the request releases it. |
| Actions audited | Every reserve, apply, release and void writes a row to `coupon_validation_events`, which cannot be changed. The row is written by a trigger, so it is written whichever path made the change. Staff rule changes and voids also go to the audit log. |
| No fake countdowns | The popup feed returns the campaign's real `ends_at`. It never makes up an end time. Gemini's popup shows no countdown (checked: no countdown code in `CampaignPopup.jsx`). |
| The popup does not hide a coupon's terms | The feed returns the terms text with the code, and the code only while the coupon itself is live |

## 3. What the popup feed returns

`get_campaign_popup(p_path)` returns at most **one** popup for the page, or null. The highest priority wins.

Fields:
- campaign id, slug and type;
- title, subtitle, body, image and call-to-action label;
- `frequency`: once per session, day, week or campaign. The browser remembers what it has shown; the server only says how often;
- `starts_at` and `ends_at`;
- `terms_text`;
- `coupon`: the code and its details, only while the coupon is live;
- `treks`: the campaign's active, published trips.

Which pages show the popup (`popup_pages`, sub-pages included) and to whom (`popup_audience`: everyone, signed-out or signed-in visitors) are applied on the server before anything is returned.

Gemini's popup already calls it with `p_path` and falls back to its built-in campaigns when the call fails. That is safe before step 66 is installed.

## 4. Coupon eligibility rules (all optional, all off by default)

| Rule | Column |
|---|---|
| Departure between two dates | `eligible_departure_from`, `eligible_departure_to` |
| Only on listed departure dates | `eligible_departure_dates` |
| Audience | `customer_audience`: anyone, signed in, or first booking only |
| Only while its campaign is running | `requires_active_campaign` |
| Terms shown to the customer | `terms_text` |

Staff edit them with `admin_save_coupon_rules(coupon, rules)`. That needs coupon-manager permission and step-up, and is audited. `admin_void_coupon_redemption(redemption, reason)` voids a use; the reason is required.

## 5. Campaign performance (step 76)

Report `campaign_performance`: for each campaign, how many coupon checks there were, reservations, applications, releases, bookings with the code and their value. Exportable as CSV by staff with an export permission.

## 6. Checks run (not QA)

| Check | Result |
|---|---|
| `t_step66.mjs` (PGlite) | 45/45. Includes: an existing coupon gives the same result as before; a departure outside the window is refused; first-booking-only; the popup feed changes nothing; reservation → application on the booking → history; rollback restores the step 50 functions byte for byte |
| `t_step76.mjs` R-10 | campaign performance counts match the seeded data |

## 7. Waiting on others

| Who | What |
|---|---|
| Owner | Which campaigns get a popup, and the wording |
| Frontend (Gemini) | Admin screen for popup settings and coupon rules (`admin_save_coupon_rules`); after step 70, Book Now sends the code through `customer_submit_booking_request` |
