# Subprocessor Register (Public Mirror & Audit Reference)

Public route rendered from [`VERIFIED_SUBPROCESSORS`](../src/config/complianceConfig.js): **`/subprocessors`**  
**Last Reviewed:** 2026-11-26

| Vendor | Service | Purpose | Data Categories | Hosting Location |
|---|---|---|---|---|
| Supabase Inc. | PostgreSQL DB & Auth | Authentication, profiles, bookings, consent logs | Email, name, phone, booking metadata, consent timestamps | Cloud region on `nyeuhreixmpajemmhhwb` (verify in Dashboard) |
| Vercel Inc. | Hosting & Edge CDN | Static React/Vite bundle hosting & security headers | Transient HTTP logs (visitor IP / User-Agent) | Global Edge CDN |
| Google LLC (Maps) | Embedded Location Map | Contact page map (consent-gated behind `functional`) | IP address, browser headers, Maps cookies when loaded | US / Global |
| Google LLC (Fonts & Drive) | Typography CDN & Media | Display fonts & public trek imagery | Standard HTTP headers (`no-referrer` on Drive images) | Global CDN |
| WhatsApp / Meta | Customer Handoff | Outbound click-to-chat when user clicks WhatsApp | Details typed by the user inside WhatsApp | US / Global |
