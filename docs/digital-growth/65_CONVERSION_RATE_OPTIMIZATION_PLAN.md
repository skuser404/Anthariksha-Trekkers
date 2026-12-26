# 65 · Conversion Rate Optimisation Plan

**Prepared:** 25 Dec 2026, Claude. Proposals only. No code changed.
**Builds on:** doc 11 (CRO principles), doc 52 §2 (stage findings, 25 Dec render crawl), [business-operations/61](../business-operations/61_CUSTOMER_EXPERIENCE_AND_RETENTION_AUDIT.md) (customer-experience findings).
**Not repeated here:** the doc 52 §2 rows. They stay valid and are cross-referenced by ID.

**No conversion rate is known.**
- Nothing measures sessions (doc 64 §1), so there is no baseline rate.
- "Expected outcome" below names the direction and the metric to watch, never a predicted percentage.
- Traffic is too low for A/B tests. Ship one change at a time and compare **2+ weeks before and after**, using refunds and complaints as guardrails (doc 11 §5).

## 1. Funnel as built (CODE)

`Trek page → "Book" → sign-in required (CustomerAuthModal) → booking modal: name, registered e-mail, phone/WhatsApp, emergency contact, departure date, package, travellers, preferences, notes, 2–3 consents → "Enquiry Submitted, Pending Admin Review" → optional "Continue on WhatsApp" → staff call / WhatsApp → payment outside the public flow → confirmation`

## 2. CRO backlog

| ID | Problem | Evidence | Change | Expected outcome (direction) | Event to measure | Acceptance |
|---|---|---|---|---|---|---|
| CRO-01 | **The visitor must sign in before they can even enquire** | CODE `BookingModal.jsx` ≈ L153–167: an unauthenticated click goes to `openCustomerAuthModal`; a verified e-mail is required (≈ L334) | Offer two paths on the trek page: **"Ask about this trek"** (no account; name + WhatsApp + date, rate-limited, CAPTCHA-free honeypot) and **"Request booking"** (account, as now). Or allow the request without an account and ask for sign-in only at payment | More enquiries started per trek view; watch spam rate | `enquiry_initiated` → `booking_request_submitted`, split by path | Guest enquiry creates a `booking_enquiries` row with M1 source; spam guard test passes; signed-in path unchanged; owner approves the policy (D-G5) |
| CRO-02 | Emergency contact is required at the enquiry stage | CODE ≈ L357 | Collect the emergency contact at confirmation or ticketing (when traveller details are collected), not at first enquiry | Fewer abandons at the contact step | `booking_abandoned{step}` | Field moved; ticketing still blocks without it (operations rule kept) |
| CRO-03 | The cancellation policy shows about 20 placeholders on the live page | LIVE 25 Dec (doc 61 CX-1) | Owner sets the tiers (D-F2), or replace them with one honest interim sentence | Fewer pre-booking "what if I cancel" chats; trust | Policy page → booking-initiated rate | Zero "[CONFIGURABLE" / "[PENDING" strings on the 3 legal pages (Playwright check) |
| CRO-04 | "Pending Admin Review" with no reply-time promise | CODE ≈ L505 | Show "We reply on WhatsApp within [OWNER: N] working hours" only once D-O3 is set and staffed | Fewer duplicate enquiries and drop-offs | Time to first response (doc 71 G-15) | Promise is shown only when the setting is non-null |
| CRO-05 | Permit dependency not explained | Karnataka now issues trek slots through the Aranya Vihaara portal; booking windows are limited and agencies reportedly cannot bulk-block slots (§3 sources) | On Netravati, Kudremukh, Kumara Parvatha and Kurinjal pages: a plain "How permits work" box. **Your seat is confirmed only after a forest slot is secured. If it is not, you get [OWNER: rule].** | Fewer disputes and refunds; honest expectations | Refund reason "permit" count (doc 60 R-08) | Copy approved; no "guaranteed slot" wording anywhere (grep test) |
| CRO-06 | Sticky CTA hidden on laptop screens | Doc 52 TS-26/27 | Already in the doc 52 backlog | — | `booking_initiated` / `trek_detail_view` | As doc 52 |
| CRO-07 | Group and corporate buyers lack a path | Doc 52 trust row; no group form in code | "Group of 10+?" link to a short form (size, dates, city) feeding enquiries with `source_surface=group` | Group enquiries become measurable | `enquiry_initiated{source_surface=group}` | Form saves to enquiries; no new PII fields beyond the enquiry |
| CRO-08 | Package choice friction ("On enquiry" Without Transport) | Doc 52; D-12 | Keep the honest "On enquiry" until D-12/D-31; then show both fares and the inclusions table | Fewer price-only chats | Chats tagged Without Transport | Fares match the database (test from doc 52) |
| CRO-09 | "Opening Soon" treks have no follow-up | Doc 52 row | "Tell me when dates open" → WhatsApp opt-in (consented, single message on release) | Lists for future departures | `whatsapp_cta_click{source_surface=notify}` | Consent stored; no urgency language |
| CRO-10 | No proof content near the CTA | No published reviews (doc 52; D-23) | After the review programme runs: show **real**, moderated reviews with date and trek, and a count label | Trust at decision | `trek_detail_view` → `booking_initiated` | Only approved reviews; no edited ratings; protected review files untouched |
| CRO-11 | Mobile form length | CODE: about 12 fields + consents in one modal | Two steps ("Trip": date, package, travellers → "You": contact, consents), with a progress indicator | Fewer step-1 abandons | `participant_details_completed`, `booking_abandoned{step}` | Keyboard and screen-reader pass; values kept between steps |
| CRO-12 | Itinerary and inclusions are not downloadable or shareable | CODE: no PDF / share | "Share with your group" (WhatsApp share of the page URL plus UTM `whatsapp/messaging/share`) | Referral traffic becomes visible | `whatsapp_cta_click{source_surface=share}` | Link has no PII; UTM from the register |

**Do not do:**
- countdown timers;
- "only N seats left" unless it is computed from live capacity (AG-OPS-05);
- fake "X people viewing";
- pre-ticked consents;
- hidden fees.

## 3. Sources for CRO-05 (accessed 25 Dec 2026)

- [NewsKarnataka: Forest Department revises trekking booking rules (23 Jul 2026)](https://newskarnataka.com/karnataka/mangaluru/karnataka-forest-department-revises-trekking-booking-rules/23072026/). Booking window reported as up to 30 days ahead.
- [NativePlanet: Kudremukh and Netravathi reopening 2026, new booking rules](https://nativeplanet.com/travel-guide/kudremukh-and-netravathi-trek-reopening-2026-new-booking-rules-permit-guide-tips-011-22299.html). Daily cap and no bulk agency blocking are single-source claims; verify on the portal.
- [Asianet Newsable: Kumara Parvatha online booking, overnight stays banned](https://newsable.asianetnews.com/amp/karnataka-news/kumara-parvatha-trek-from-kukke-subramanya-now-requires-online-booking-overnight-stays-banned-articleshow-cdgrnes)
- [Outlook Traveller: certified nature guides mandatory on official routes](https://www.outlooktraveller.com/amp/story/News/karnataka-makes-certified-nature-guides-mandatory-for-all-official-trekking-routes)

These are news and blog sources, not the regulation itself. The owner should confirm the current rules on the official [Aranya Vihaara portal](https://aranyavihaara.karnataka.gov.in) before any page copy states them (fact register, doc 23).
