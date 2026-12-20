# 01 — Verified Completed Application & Engineering Work

Based on repository source code and merged commit `e49853b` plus final refinements:

## 1. Public Experience & Destination Catalogue
- **Priority Destinations Preserved:** Kudremukh Peak Trek (`kudremukh`), Kyatanamakki Hill Trek (`kyatanamakki` regular 5 km listing), Netravati Peak Trek (`netravati`), Gokarna Beach Trek (`gokarna`), and **Gokarna Beachside New Year 2027** (`₹7,000` original / `₹5,499` with `ATNEWYEAR2027`).
- **New Year 2027 Campaign Frontend:** `kudremukh-new-year-2027` (`₹6,499` / `₹3,549` configured server-side, approved Kudremukh itinerary preserved) and `kyatanamakki-new-year-2027` (~14 km, hidden waterfalls, stream/waterfall, Western Ghats views, party vibes, campfire, unverified stops kept hidden via `hideExploreNearby` and `reviewPendingItems` until owner-verified in Admin).
- **Grand Winter Twin Festival (`ExperienceCampaignBand.jsx`):** Includes **Manali & Dharamshala** (links to `/experiences/manali`) and **Kedarkantha** (`/destinations/dst-kedarkantha`) without inventing prices, dates, or booking actions.
- **Navigation & Footer Cleanup:** Footer retains **Browse Indian States**, all 8 core links (`About Us`, `Contact`, `Homestays`, `Packages`, `Pricing`, `Gallery`, `FAQ`, `Wishlist`), Get in Touch, WhatsApp, Call, Company LinkedIn, Leadership attribution (**G. Sunil Kumar — Founder & CEO, Cybersecurity & Web Developer**; **Anushka — Co-Founder, Data Analytics & AI**), and Organizational IP notice, with duplicate state/itinerary links removed.
- **3 × 3 Mobile Dashboard (`MobileHomeDiscovery.jsx`):** Structured 3×3 grid fitting mobile viewports cleanly without nested scroll traps.

## 2. Enterprise Traveller Review & Feedback System
- **Public Review Route (`/review`):** Supports email/Google OAuth sign-in, server-verified eligible completed trek bookings (`booking_id`), dynamic preloaded + admin-managed Trek Leaders (`Manoj`, `Harsh`, `Hari Krishna`, `Sunil`, `Devaraju`), QR token binding (`?leader=` / `?qr=`), 6 five-star + "Not Applicable" rating categories (Overall Trek, Bus/Tempo, Homestay, Jeep/Local Transport, Trek Leader, Food), optional comments, public anonymity consent (`'Anonymous'` fallback), certificate name/email fields, and private photo uploads (`review-photos`).
- **Admin Moderation & QR/Export (`ReviewModerationView.jsx`, `ReviewQrAndExportPanel.jsx`):** Category tabs, provider filters, photo moderation, ISO/IEC 18004 QR generation/revocation (`src/lib/qrCode.js`), CR80 PNG/PDF Trek Leader ID-card export (`src/lib/idCardExport.js`), and formula-safe certificate CSV export (`src/lib/reviewCompliance.js`).

## 3. Certificates, Batches & Booking Operations
- **Booking & Campaign Flow (`BookingModal.jsx`, `bookingService.js`, `PlanTrip.jsx`):** Server-authoritative quotes, structured contact preferences, client-side degraded/emergency banner (`503` UI guard), duplicate submission guards, and batch photo uploads (`GroupPicturesManager.jsx`, `GroupPicturesGallery.jsx`).
- **Per-Participant Completion Certificates (`CertificateParticipantsPanel.jsx`, `/verify-certificate`):** Gated by completed trek status, passed trek date, attendance cap, MFA step-up, and restricted strictly to **treks** (excluding sightseeing and non-trek custom bookings).

## 4. Security, Accessibility & Visual Polish
- **Shared Modal / Scroll-Lock Coordinator (`scrollLock.js`, `Modal.jsx`, `AdminDialog.jsx`):** Token-based scroll lock, Lenis pause/restore, topmost Escape closing, focus trap & safe focus restoration across public and admin dialogs.
- **Interactive Login Mascot (`LoginMascot.jsx`):** Privacy-safe (never reads password values), gaze-tracking on email, closed eyes on password focus, reduced-motion & hidden-tab compliant.
- **Seasonal Theme Engine (`ThemeDecorations.jsx`, `festival/`):** Central configuration pause/reduced-motion/low-power particle caps and multi-layered vector landscapes.
- **CMS-Editable Company Stats & Accurate Route Counts:** Admin CMS (`homepage_sections['company_stats']`) alongside derived non-duplicate route category counts.
