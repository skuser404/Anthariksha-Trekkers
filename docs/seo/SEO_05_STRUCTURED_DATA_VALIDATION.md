# SEO 05: Structured data validation

Date: 20 December 2026.

## Decisions

| Type | Used | Reason |
|---|---|---|
| TravelAgency (an Organization type) | Yes, every page | Existing block. Name, phone, city and Instagram link are unchanged |
| WebSite | Yes, homepage | Helps Google use the right site name |
| BreadcrumbList | Yes, every indexable page except the homepage | Supported by Google. Uses real names and addresses |
| TouristTrip | Yes, trek and itinerary pages | Describes the page, but Google shows no special result for it |
| TouristDestination | Yes, destination pages | Same as above |
| Offer or Product | No | Price and dates load from the database when the page is viewed, so a copy fixed at build time could be wrong. The old data claimed "in stock" for every trek |
| Event | No | These pages sell trips. Review Google's Event rules before marking any departure as an event |
| Article | Not yet | Add it when the guides section exists, with a real author and dates |
| FAQPage | No | The questions are shown as normal text. Google has limited this result to a small group of sites |
| AggregateRating, Review | No | Nothing was added. Ratings must come from real, visible reviews |

## Checks done

- 625 blocks across 219 built pages were parsed: none were invalid JSON.
- Each page has at most one breadcrumb block, before and after the app starts.
- After in-site navigation, data from the previous page is removed. Checked in a browser from Kudremukh to Netravati.
- Tests fail if an offer, rating or availability claim is added to the generated page data.

## Not done

Google's Rich Results Test and the Schema Markup Validator were **not** run. They need a public address, and this code is not deployed. Run them on the preview or after release; the steps are in [SEO_07](SEO_07_SEARCH_CONSOLE_SETUP_GUIDE.md).

## Owner check

Confirm the business details in the TravelAgency block in `index.html`: phone number, "Bangalore, Karnataka" address, 2024 founding date and Instagram link.
