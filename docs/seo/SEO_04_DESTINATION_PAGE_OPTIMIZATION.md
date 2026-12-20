# SEO 04: Destination page optimisation

Date: 20 December 2026.

## Guides written

Eleven destination pages now have a written guide of at least 250 words: an introduction, how to get there, season and weather, permits and safety, common questions and related guides. Each also shows a comparison table of listed trips, photographs already in the site, and links to enquire.

| Page | Address |
|---|---|
| Karnataka | `/destinations/in-ka` |
| Chikkamagaluru (Chikmagalur) | `/destinations/ka-chikkamagaluru` |
| Dakshina Kannada | `/destinations/ka-dakshina-kannada` |
| Shivamogga | `/destinations/ka-shivamogga` |
| Kodagu (Coorg) | `/destinations/ka-kodagu` |
| Uttara Kannada | `/destinations/ka-uttara-kannada` |
| Kudremukh | `/destinations/dst-kudremukh` |
| Netravati | `/destinations/dst-netravati` |
| Mullayanagiri | `/destinations/dst-mullayanagiri` |
| Kyatanamakki | `/destinations/dst-kyatanamakki` |
| Gokarna | `/destinations/dst-gokarna` |

**Mertigutta was not written.** It has no published listing or place page, and the code holds only a reference to "Merthi Gudda". Publish a listing with confirmed details first.

## How facts were handled

- Distance, duration, grade and season in the table come from the trek listing, so correcting the listing corrects the page.
- Route, base and itinerary details come from the catalogue. The permit notes follow the public sources listed in [SEO_02](SEO_02_KEYWORD_AND_CONTENT_STRATEGY.md).
- Some local advice is general knowledge that was not checked on the ground: for example heat, leeches, shade, sea conditions and road conditions.
- The guides contain no prices, permit fees or opening dates.
- The page tells visitors that listing figures are planning estimates and that permits and access must be confirmed.

## Pages removed from search results

33 other place pages, such as `/destinations/dst-tadiandamol` and `/destinations/ka-madikeri`, only repeated a trek listing in 64 to 84 words. They still work for visitors but are now `noindex, follow` and out of the sitemap. The sitemap goes from 250 to 217 addresses.

To bring a page back, write its guide in `src/data/destinationGuides.js` and add its id to `GUIDE_PLACE_IDS` in `src/config/seoRoutes.js`. Good next candidates are Kumara Parvatha, Tadiandamol, Kodachadri and Skandagiri.

## Public wording removed

"DEMO (UNVERIFIED)", "Data transparency", "Pending verification & backend data" and similar internal notes no longer appear on destination pages, the directory or the search panel.

## Owner checks before publishing

1. Have a trek lead read all 11 guides, especially the permit, safety and "suitable for beginners" answers.
2. Settle the conflicting figures for Netravati, Mullayanagiri and Kyatanamakki listed in [SEO_01](SEO_01_COMPLETE_TECHNICAL_AUDIT.md).
3. Replace shared stock-style pictures with your own photographs. Several destinations currently use the same ridge picture.
