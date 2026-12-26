/**
 * Public Content Management System (CMS) client layer (`CmsProvider`).
 *
 * Reads published/active rows from Supabase CMS tables once at app root
 * (site_settings, homepage_sections, promotional_banners, faqs, testimonials,
 * destinations, trek_pricing, trek_images, trek_itinerary_days) and exposes
 * clean hooks backed by static business defaults when Stage 5 tables haven't
 * been populated or migrated yet.
 *
 * IMPORTANT: Never invents prices, ratings, customer reviews, or promotions.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';
import { contactChannels } from './contactChannels.js';
import { fetchAllPublicReviews, subscribePublicReviewInvalidation, subscribeReviewsRealtime } from './reviews.js';

export const DEFAULT_SITE_SETTINGS = {
  brand_name: 'Anthariksha Trekkers',
  tagline: 'Born to Trek. Built to Explore.',
  support_phone: '+91 91878 76375',
  whatsapp_phone: '+919187876375',
  contact_email: '',
  instagram_url: 'https://www.instagram.com/anthariksha_trekkers/',
  office_city: 'Bangalore, Karnataka',
  office_address: '',
  maps_query: 'Anthariksha Trekkers, Bangalore, Karnataka',
  hero_eyebrow: 'Weekend adventures from Bangalore',
  hero_headline: 'Born to Trek. Built to Explore.',
  hero_subline:
    'Guided treks, village homestays and outdoor adventures across the Western Ghats and beyond — pick a category, choose where, and we take it from there.',
  about_headline: 'A trekking collective from Bangalore',
  about_story:
    "Anthariksha Trekkers is a Bangalore-based trekking collective leading curated adventures across Karnataka's Western Ghats. Small, guided groups. Certified trek leads. Real wilderness.",
  footer_note: 'Bangalore · Made with the mountains in mind.',
  seo_title: 'Anthariksha Trekkers — Western Ghats Adventures from Bangalore',
  seo_description:
    "Curated weekend treks across Karnataka's Western Ghats — small groups, certified trek leads, homestay stops, and custom trips from Bangalore."
};

export const DEFAULT_GENERAL_FAQS = [
  {
    id: 'faq-pickup-bangalore',
    category: 'Logistics & Pickups',
    question: 'Where do Bangalore weekend trek departures start from?',
    answer:
      'Most weekend departures originate in Bengaluru with multiple pre-coordinated boarding stops (typically along key Metro/highway corridors confirmed in your batch dispatch message on WhatsApp).'
  },
  {
    id: 'faq-beginners',
    category: 'Difficulty & Fitness',
    question: 'Are your treks suitable for first-time trekkers?',
    answer:
      'Yes. Trails graded Easy or Easy-Moderate (such as Skandagiri, Kunti Betta, Mullayanagiri, and Netravati) are suited to active beginners. Tougher multi-hour climbs like Kumara Parvatha are marked Moderate/Difficult.'
  },
  {
    id: 'faq-lunchbox-rule',
    category: 'Safety & Environment',
    question: 'Why is a reusable lunchbox required on Western Ghats treks?',
    answer:
      'Forest reserves prohibit disposable plastic containers and wrappers on trail routes. Every trekker carries a steel or reusable Tupperware lunchbox for packed summit/trail meals.'
  },
  {
    id: 'faq-pricing-coupons',
    category: 'Pricing & Bookings',
    question: 'How are trek prices and promotional coupons confirmed?',
    answer:
      'Listed per-person prices come from the active catalogue snapshot. Any coupon code entered in the booking form is validated server-side before submission, and final seat confirmation is shared by our coordinator.'
  },
  {
    id: 'faq-cancellation',
    category: 'Pricing & Bookings',
    question: 'What happens if the Forest Department closes a trail or severe weather hits?',
    answer:
      'Participant safety comes first. If forest permits close or severe weather forces a departure cancellation, trekkers are offered a free batch reschedule or refund per our Refund & Cancellation Policy.'
  },
  {
    id: 'faq-minors',
    category: 'Eligibility & Privacy',
    question: 'Can participants under 18 register or join a trek?',
    answer:
      'Online self-registration is restricted to ages 18+. Participants under 18 require verified parent or legal guardian authorization submitted via an adult account or coordinated directly with our trek team.'
  }
];

const CmsContext = createContext({
  settings: DEFAULT_SITE_SETTINGS,
  sectionsByKey: {},
  promotionalBanners: [],
  faqs: DEFAULT_GENERAL_FAQS,
  hasLiveFaqs: false,
  approvedReviews: [],
  hasLiveReviews: false,
  pricingByTrekId: {},
  imagesByTrekId: {},
  itineraryByTrekId: {},
  destinationsById: {},
  visualPagesByKey: {},
  legalDocsByKind: {},
  reviewsError: null,
  reloadReviews: () => {},
  ready: !supabaseEnabled
});

async function safeSelect(query) {
  try {
    const { data, error } = await query;
    if (error) return null;
    return data || [];
  } catch {
    return null;
  }
}

export function CmsProvider({ children }) {
  const [state, setState] = useState({
    settings: DEFAULT_SITE_SETTINGS,
    sectionsByKey: {},
    promotionalBanners: [],
    faqs: DEFAULT_GENERAL_FAQS,
    hasLiveFaqs: false,
    approvedReviews: [],
    hasLiveReviews: false,
    pricingByTrekId: {},
    imagesByTrekId: {},
    itineraryByTrekId: {},
    destinationsById: {},
    visualPagesByKey: {},
    legalDocsByKind: {},
    reviewsError: null,
    ready: !supabaseEnabled
  });

  const reloadReviewsRef = useRef(() => {});

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    let cancelled = false;

    async function loadAll() {
      let reviewsError = null;
      const [
        siteRes,
        hpLegacyRes,
        sectionsRes,
        bannersRes,
        faqsRes,
        reviewsRes,
        pricingRes,
        trekImagesRes,
        itineraryRes,
        destinationsRes,
        visualPagesRes,
        legalDocsRes
      ] = await Promise.all([
        safeSelect(supabase.from('site_settings').select('*').eq('id', 1).maybeSingle()),
        safeSelect(supabase.from('homepage_settings').select('*').eq('id', 1).maybeSingle()),
        safeSelect(supabase.from('homepage_sections').select('*').eq('publication_status', 'published').eq('is_visible', true).order('display_order', { ascending: true })),
        safeSelect(supabase.from('promotional_banners').select('*').eq('publication_status', 'published').eq('is_active', true).order('display_order', { ascending: true })),
        safeSelect(supabase.from('faqs').select('*').eq('publication_status', 'published').order('display_order', { ascending: true })),
        // Consent-gated server RPC: returns only published + approved + permission-granted
        // reviews, with safe columns (no reviewer account ids). Missing/failed RPC surfaces reviewsError.
        fetchAllPublicReviews().catch((err) => {
          reviewsError = err?.message || 'Could not load reviews right now.';
          return [];
        }),
        safeSelect(supabase.from('trek_pricing').select('*').eq('is_active', true)),
        safeSelect(supabase.from('trek_images').select('*').eq('publication_status', 'published').order('display_order', { ascending: true })),
        safeSelect(supabase.from('trek_itinerary_days').select('*').eq('publication_status', 'published').order('display_order', { ascending: true }).order('day_number', { ascending: true })),
        safeSelect(supabase.from('destinations').select('*').eq('publication_status', 'published').order('display_order', { ascending: true })),
        safeSelect(supabase.from('visual_pages').select('*').eq('publication_status', 'published')),
        safeSelect(supabase.from('terms_documents').select('kind, title, body, updated_at, is_published').eq('is_published', true))
      ]);

      if (cancelled) return;

      const mergedSettings = {
        ...DEFAULT_SITE_SETTINGS,
        ...(hpLegacyRes && typeof hpLegacyRes === 'object' ? {
          hero_headline: hpLegacyRes.hero_headline || DEFAULT_SITE_SETTINGS.hero_headline,
          hero_subline: hpLegacyRes.hero_subline || DEFAULT_SITE_SETTINGS.hero_subline,
          whatsapp_phone: hpLegacyRes.whatsapp_phone || DEFAULT_SITE_SETTINGS.whatsapp_phone
        } : {}),
        ...(siteRes && typeof siteRes === 'object' ? siteRes : {})
      };

      const sectionsByKey = {};
      if (Array.isArray(sectionsRes)) {
        for (const s of sectionsRes) sectionsByKey[s.section_key] = s;
      }

      // The RPC already enforces is_published + approved + permission_granted (and Anonymous when name consent is absent).
      const approvedReviews = Array.isArray(reviewsRes)
        ? reviewsRes.filter((r) => r && Number(r.rating) >= 1 && Number(r.rating) <= 5)
        : [];

      const pricingByTrekId = {};
      if (Array.isArray(pricingRes)) {
        const rank = (row) => (row?.tier_key === 'default' ? 2 : row?.tier_key === 'standard' ? 1 : 0);
        for (const p of pricingRes) {
          if (!p?.trek_id) continue;
          const cur = pricingByTrekId[p.trek_id];
          if (!cur || rank(p) > rank(cur) || (rank(p) === rank(cur) && String(p.updated_at || '') > String(cur.updated_at || ''))) {
            pricingByTrekId[p.trek_id] = p;
          }
        }
      }

      const imagesByTrekId = {};
      if (Array.isArray(trekImagesRes)) {
        for (const img of trekImagesRes) {
          if (!imagesByTrekId[img.trek_id]) imagesByTrekId[img.trek_id] = [];
          imagesByTrekId[img.trek_id].push(img);
        }
      }

      const itineraryByTrekId = {};
      if (Array.isArray(itineraryRes)) {
        for (const day of itineraryRes) {
          if (!itineraryByTrekId[day.trek_id]) itineraryByTrekId[day.trek_id] = [];
          itineraryByTrekId[day.trek_id].push({
            day: day.day_label || `Day ${day.day_number}`,
            dayNumber: day.day_number,
            title: day.title,
            description: day.description,
            items: Array.isArray(day.activities) ? day.activities : [],
            startLocation: day.start_location,
            endLocation: day.end_location,
            travelDistance: day.travel_distance,
            estimatedDuration: day.estimated_duration,
            elevationInfo: day.elevation_info,
            meals: day.meals,
            accommodation: day.accommodation,
            importantNotes: day.important_notes,
            imageUrl: day.image_url
          });
        }
      }

      const destinationsById = {};
      if (Array.isArray(destinationsRes)) {
        for (const d of destinationsRes) destinationsById[d.id] = d;
      }

      const visualPagesByKey = {};
      if (Array.isArray(visualPagesRes)) {
        for (const vp of visualPagesRes) visualPagesByKey[vp.page_key] = vp;
      }

      const legalDocsByKind = {};
      if (Array.isArray(legalDocsRes)) {
        for (const doc of legalDocsRes) legalDocsByKind[doc.kind] = doc;
      }

      const hasLiveFaqs = Array.isArray(faqsRes) && faqsRes.length > 0;
      const hasLiveReviews = approvedReviews.length > 0;

      setState({
        settings: mergedSettings,
        sectionsByKey,
        promotionalBanners: Array.isArray(bannersRes) ? bannersRes : [],
        faqs: hasLiveFaqs ? faqsRes : DEFAULT_GENERAL_FAQS,
        hasLiveFaqs,
        approvedReviews,
        hasLiveReviews,
        pricingByTrekId,
        imagesByTrekId,
        itineraryByTrekId,
        destinationsById,
        visualPagesByKey,
        legalDocsByKind,
        reviewsError,
        ready: true
      });
    }

    loadAll();

    let refreshTimer = null;
    const refreshPublicReviews = () => {
      if (cancelled) return;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(async () => {
        if (cancelled) return;
        try {
          const fresh = await fetchAllPublicReviews();
          if (cancelled || !Array.isArray(fresh)) return;
          const nextApproved = fresh.filter((r) => r && Number(r.rating) >= 1 && Number(r.rating) <= 5);
          setState((prev) => ({
            ...prev,
            approvedReviews: nextApproved,
            hasLiveReviews: nextApproved.length > 0,
            reviewsError: null
          }));
        } catch (err) {
          if (!cancelled) {
            setState((prev) => ({
              ...prev,
              reviewsError: err?.message || 'Could not load reviews right now.'
            }));
          }
        }
      }, 200);
    };
    reloadReviewsRef.current = refreshPublicReviews;
    const unsubscribeReviews = subscribeReviewsRealtime('cms-public-reviews', refreshPublicReviews);
    const unsubscribeLocal = subscribePublicReviewInvalidation(refreshPublicReviews);

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer);
      unsubscribeReviews?.();
      unsubscribeLocal?.();
    };
  }, []);

  const value = useMemo(
    () => ({ ...state, reloadReviews: () => reloadReviewsRef.current?.() }),
    [state]
  );
  return createElement(CmsContext.Provider, { value }, children);
}

export function useCms() {
  return useContext(CmsContext);
}

export function useSiteSettings() {
  return useContext(CmsContext).settings;
}

/**
 * The single source for public contact channels: Website CMS → Site settings,
 * falling back to DEFAULT_SITE_SETTINGS. Components use this hook instead of
 * hardcoding a number.
 */
export { contactChannels };

export function useContactChannels() {
  const settings = useSiteSettings();
  return useMemo(() => contactChannels(settings || DEFAULT_SITE_SETTINGS), [settings]);
}
