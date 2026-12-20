# SEO 06: Performance and Core Web Vitals

Date: 20 December 2026.

## Method

The committed code and the new code were both built in staging mode and served from the same computer. Each page was loaded three times in headless Edge as a 390 px phone, with 4x CPU slowdown and a 1.6 Mbps / 150 ms connection. The table shows the middle value. These are lab figures for comparison, not what real visitors experience.

Google's "good" limits are LCP 2.5 s, CLS 0.1 and INP 200 ms.

## Results

| Page | LCP before | LCP after | CLS before | CLS after |
|---|---|---|---|---|
| `/` | 1.4 s | 1.3 s | 0.003 | 0.014 |
| `/experiences` | 14.1 s | 2.4 s | 0.300 | 0.014 |
| `/experiences/kudremukh` | 7.5 s | 6.4 s | 0.307 | 0.033 |
| `/destinations/dst-kudremukh` | 8.3 s | 2.6 s | 0.305 | 0.031 |
| `/destinations/ka-chikkamagaluru` | 14.0 s | 6.3 s | 0.300 | 0.004 |
| `/gallery` | 13.0 s | 2.8 s | 0.306 | 0.000 |
| `/offers` | 7.4 s | 1.9 s | 0.321 | 0.000 |
| `/tamil-nadu/destinations/shore-temple-mahabalipuram` | 11.5 s | 11.5 s | 0.303 | 0.001 |

Single runs vary. One `/offers` run took 9.1 s and one Tamil Nadu run took 29.1 s.

## What made the difference

- **Layout shift.** The loading placeholder now fills the screen, so the footer no longer appears and then jumps.
- **Main picture.** It is now in the static HTML and preloaded, so it appears before the app has finished loading. Phones get the 800 px file instead of the 1600 px one.
- **Wasted download.** Inner pages no longer preload the homepage picture.
- **Page code.** The page's own script is requested at once instead of after the main script runs.

Design, animations and themes were not changed.

## What still needs work

| Issue | Effect | Suggested next step |
|---|---|---|
| The campaign popup opens by itself, and its picture is the largest item on the Tamil Nadu page | LCP stays at 11.5 s there. Google also advises against intrusive popups on mobile | Owner decision: show it after a scroll or a second page view, or replace it with a banner |
| Trek pages open the details in a dialog after the app loads | LCP 6.4 s | Show trek details in the page itself when someone arrives directly |
| Script work blocks the page for 0.8 to 4.8 s in this test, most of all on the homepage | Likely to hurt INP on slower phones | Load lower homepage sections only when needed; split large vendor files |
| `public/` is 165 MB, with a 20.8 MB video and images up to 7.1 MB | Slow if any of them is used on a page | Compress them, and remove files nothing uses |
| Only 800 px and 1600 px picture sizes exist | Some waste on tablets | Add a 1200 px size |
| INP is not known | None | Read it in Search Console once there is enough traffic |
