# SEO 10: Performance optimisation

Date: 21 December 2026. Branch `review/seo-phase-2`, commit `9d1cbc9`. Compared with the live code, commit `0aabbc8`.

**These are lab tests on one computer. They do not show whether the site passes Google's Core Web Vitals.** Only real-visitor data in Search Console can show that (SEO_12).

## Method

- Both versions were built in staging mode and served locally with the same rules as Vercel. Page data came from the Staging database.
- Each page was loaded three times in headless Edge, alternating between the two versions. Tables show the middle result.
- **Phone:** 390 px wide, CPU slowed 4 times, 1.6 Mbps and 150 ms delay.
- **Desktop:** 1366 x 768, 10 Mbps and 40 ms delay.
- Nothing else ran during the measurements. An earlier run was discarded because its "before" copy had been built wrongly (see SEO_09).

Google's "good" limits: LCP 2.5 s or less, CLS 0.1 or less, INP 200 ms or less.

## A. Why the homepage grew from about 2.1 MB to about 3.0 MB

Measured on a phone with Staging data. Commit `e49853b` (before the SEO work) was 2,161 KB; the live commit `0aabbc8` is 2,783 KB. The difference is 622 KB:

| Change | Size | Cause |
|---|---|---|
| `hanging-bridge-in-kalasa-1-1600.webp` | +356 KB | New "Featured Indian Trekking Destinations" strip, which loaded its photos at once although it sits far down the page |
| `kuari-pass.jpg` | +279 KB | The Christmas theme's built-in picture changed. The database still names `christmas-himalayan-hero.jpg` (813 KB), so first visits download both and the picture swaps |
| Scripts | −16 KB | |
| Fonts, styles | No change | |

Both came from commit `7819831`, made alongside the SEO work, not from the SEO code itself. The SEO code (prerendered pages, structured data) added no downloads to the homepage.

The live homepage was measured at 5,843 KB on a phone. 3,161 KB of that is one Google Drive picture (the Kyatanamakki card) served as PNG.

No duplicate packages were found. Pages are already loaded separately by route. The main script is 810 KB before compression, 213 KB as downloaded, and phase 2 did not change it.

## B. What changed

| Change | Effect |
|---|---|
| 68 new WebP copies of trek, festival, campaign and place photos (800 px, plus 1280 px or 1376 px for large screens) | Christmas hero 813 → 92 KB. Offer picture 262 → 65 KB |
| Phones ask for the 800 px file for cards that fill the screen width | Fixes 5 to 7 MB phone downloads on `/experiences` and trek pages |
| Removed the homepage preload of a picture the live theme does not show | 112 KB less on every first visit |
| The destination strip loads its photos when they come near the screen | Removes 356 KB from the first load |
| Google Drive pictures requested as JPEG at a fitting width | The 3,161 KB card becomes about 312 KB at 800 px or 615 KB at 1200 px. Uses an undocumented Google option; the code falls back to the old address if it fails |
| State-guide photos from Wikimedia offer 500, 960 and 1280 px | Shore Temple main picture 294 → about 187 KB |
| The page's own main picture is preloaded before fonts and scripts | Same timing as before. An earlier version of this change made it about 0.5 s later on phones; that was caught and fixed |
| Text under the loading screen uses device fonts | Desktop homepage layout shift 0.347 → 0.069 |
| The announcement bar measures itself once per banner, not on every render | This was the hottest function in the homepage profile. No reliable change in blocking time was measured |
| The offer popup's 1.6 s delay starts after the page has loaded | Its picture no longer competes with the page's own content |

Design, animation, themes and the popup's behaviour are unchanged.

## C. Results

### Phone

| Page | Download before → after | LCP before → after | CLS before → after |
|---|---|---|---|
| `/` | 2,604 → 914 KB | 1.6 → 1.7 s | 0.034 → 0.034 |
| `/experiences` | 4,384 → 1,359 KB | 7.5 → 7.3 s | 0 → 0 |
| `/experiences/kudremukh` | 5,585 → 2,610 KB | 7.6 → 7.8 s | 0.024 → 0.024 |
| `/destinations/dst-kudremukh` | 1,006 → 665 KB | 2.9 → 3.1 s | 0.030 → 0 |
| `/destinations/ka-chikkamagaluru` | 4,027 → 965 KB | 7.2 → 7.3 s | 0 → 0 |
| `/tamil-nadu/destinations/shore-temple-mahabalipuram` | 1,197 → 1,061 KB | 10.2 → 9.8 s | 0.002 → 0 |
| `/new-year-gokarna-2027` | 759 → 698 KB | 7.1 → 6.9 s | 0 → 0.007 |

### Desktop

| Page | Download before → after | LCP before → after | CLS before → after |
|---|---|---|---|
| `/` | 2,373 → 953 KB | 4.5 → 3.2 s | 0.347 → 0.069 |
| `/experiences` | 3,027 → 2,605 KB | 0.7 → 1.2 s | 0.006 → 0.006 |
| `/experiences/kudremukh` | 3,811 → 2,021 KB | 4.0 → 3.5 s | 0.002 → 0.007 |
| `/destinations/dst-kudremukh` | 965 → 791 KB | 0.9 → 0.9 s | 0.005 → 0.011 |
| `/destinations/ka-chikkamagaluru` | 1,642 → 1,987 KB | 0.9 → 0.8 s | 0.005 → 0.011 |
| `/tamil-nadu/destinations/shore-temple-mahabalipuram` | 1,583 → 1,089 KB | 2.9 → 2.4 s | 0.085 → 0.010 |
| `/new-year-gokarna-2027` | 903 → 802 KB | 2.2 → 2.4 s | 0.008 → 0.006 |

How to read these:

- **Downloads fell on every phone page**, by 8 to 76 percent. That saves visitors' data. On a phone the screen is still mostly waiting for the scripts, so it does not show sooner.
- **Phone LCP did not change** except on Shore Temple, by about 0.4 s. Changes of 0.1 to 0.3 s in either direction are within the variation between runs.
- **Desktop download figures vary** between runs because the test stops once the network is quiet, and some pages keep loading pictures below the screen. The homepage figure was the same in three separate runs.
- **INP** cannot be measured without real visitors. A scripted test of three taps gave 150 to 400 ms on both versions, with no clear difference.

### The offer popup on Shore Temple (phone)

Checked in a browser on the new build:

- The popup opened 3.2 s after the page started in the first check and 5.0 s in the second. Its picture was requested 2.4 s and 4.1 s after the page finished loading.
- It loads the 800 px picture (65 KB). Before, it loaded a 262 KB original.
- Closing works, the page scrolls again afterwards, and it does not reappear on reload within the frequency set for the campaign.
- "Redeem Offer" opens sign-in. On phones this button was squashed to 21 px high, both live and locally; it is now 44 px.

It is still the largest thing on the screen when it opens, so Chrome reports it as the LCP element: 9.8 s in this test. The picture alone is not the cause. While the popup is open it covers the page, so the measure keeps counting until it appears.

## D. What is left

| Issue | Who | Suggested action |
|---|---|---|
| The popup opens by itself on every page and becomes the LCP element | Owner | Show it after a scroll or on the second page viewed, or use a banner. Google advises against popups that cover content on mobile |
| The loading screen hides the page for up to 5 s on phones (app visible at 6 to 7 s in this test) | Owner | Decide whether to keep it. The prerendered page is ready at about 1.7 s |
| Trek pages open their details in a dialog after the app starts (phone LCP about 7.7 s) | Developer | Show the details in the page when someone arrives directly |
| Main script work blocks the phone for 3 to 4 s on the homepage | Developer | Load lower homepage sections when needed. Consider splitting the booking and sign-in code (about 80 KB) |
| The Christmas theme hero in the database differs from the built-in one | Owner | Choose one picture in the Theme Studio |
| The Kyatanamakki card picture is a 3 MB PNG on Google Drive | Owner | Upload it again as JPEG or WebP |
| `public/` holds 165 MB, including a 20.8 MB video | Developer | Compress or remove files that are not used |

## How to repeat the tests

The test scripts are on the developer's computer, not in the repository. To repeat them, build both versions, serve them locally, and run the same three-run comparison for each page. After release, use [PageSpeed Insights](https://pagespeed.web.dev/) on the live pages and the Core Web Vitals report in Search Console.
