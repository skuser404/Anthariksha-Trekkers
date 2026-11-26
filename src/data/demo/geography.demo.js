/**
 * ============================================================================
 *  DEMONSTRATION DATASET — NOT VERIFIED PRODUCTION DATA
 * ============================================================================
 *  Geographic hierarchy used by the Sector 01 destination selectors until the
 *  DATABASE sector ships the `countries → states → districts → destinations
 *  → attractions` tables (docs/02 §5.1).
 *
 *  - Names and parent/child placement were compiled by hand for UI work.
 *    District placement for some Western Ghats peaks that sit on district
 *    borders (e.g. Narasimha Parvatha, Ettina Bhuja) is approximate.
 *  - Nothing here is a product, price, date or availability claim.
 *  - UI components must NOT import this file directly. Read it only through
 *    src/lib/geography.js, so the source can be swapped for the API.
 *
 *  Hierarchy (levels may be skipped where a level does not apply):
 *    country → region (state / UT / province) → district → city → destination
 *    → attraction
 *  Example: India → Karnataka → Chikkamagaluru → Mullayanagiri → Trekking
 * ============================================================================
 */

export const DATASET_META = {
  status: 'DEMO',
  verification: 'UNVERIFIED',
  compiled: '2026-11-26',
  note: 'Hand-compiled demonstration data for Sector 01 UI. Replace with the DATABASE sector API.'
};

// experiences: which search categories a place is relevant to.
// trekking | activities | sightseeing | homestays | explore | international
const P = (id, type, name, parent, extra = {}) => ({ id, type, name, parent, ...extra });

export const PLACES = [
  // ── India ────────────────────────────────────────────────────────────────
  P('in', 'country', 'India', null, { scope: 'domestic' }),

  P('in-ka', 'region', 'Karnataka', 'in', { kind: 'State' }),
  P('in-kl', 'region', 'Kerala', 'in', { kind: 'State' }),
  P('in-hp', 'region', 'Himachal Pradesh', 'in', { kind: 'State' }),
  P('in-uk', 'region', 'Uttarakhand', 'in', { kind: 'State' }),
  P('in-tn', 'region', 'Tamil Nadu', 'in', { kind: 'State' }),
  P('in-ga', 'region', 'Goa', 'in', { kind: 'State' }),

  // Karnataka districts
  P('ka-chikkamagaluru', 'district', 'Chikkamagaluru', 'in-ka', { aliases: ['Chikmagalur'] }),
  P('ka-shivamogga', 'district', 'Shivamogga', 'in-ka', { aliases: ['Shimoga'] }),
  P('ka-kodagu', 'district', 'Kodagu', 'in-ka', { aliases: ['Coorg'] }),
  P('ka-dakshina-kannada', 'district', 'Dakshina Kannada', 'in-ka', { aliases: ['Mangaluru', 'Mangalore'] }),
  P('ka-uttara-kannada', 'district', 'Uttara Kannada', 'in-ka', { aliases: ['Karwar'] }),
  P('ka-chikkaballapur', 'district', 'Chikkaballapur', 'in-ka'),
  P('ka-mandya', 'district', 'Mandya', 'in-ka'),
  P('ka-vijayanagara', 'district', 'Vijayanagara', 'in-ka', { aliases: ['Hampi', 'Ballari'] }),
  P('ka-mysuru', 'district', 'Mysuru', 'in-ka', { aliases: ['Mysore'] }),
  P('ka-chitradurga', 'district', 'Chitradurga', 'in-ka'),
  P('ka-bagalkot', 'district', 'Bagalkot', 'in-ka', { aliases: ['Badami'] }),
  P('ka-hassan', 'district', 'Hassan', 'in-ka', { aliases: ['Belur', 'Halebidu'] }),

  // Karnataka towns (city level)
  P('ka-kalasa', 'city', 'Kalasa', 'ka-chikkamagaluru'),
  P('ka-horanadu', 'city', 'Horanadu', 'ka-chikkamagaluru'),
  P('ka-madikeri', 'city', 'Madikeri', 'ka-kodagu'),
  P('ka-agumbe', 'city', 'Agumbe', 'ka-shivamogga'),
  P('ka-gokarna-town', 'city', 'Gokarna', 'ka-uttara-kannada'),
  P('ka-subramanya', 'city', 'Kukke Subramanya', 'ka-dakshina-kannada'),
  P('ka-chikkamagaluru-town', 'city', 'Chikkamagaluru town', 'ka-chikkamagaluru'),

  // Karnataka destinations
  P('dst-kudremukh', 'destination', 'Kudremukh', 'ka-chikkamagaluru', { experiences: ['trekking', 'homestays', 'explore'] }),
  P('dst-mullayanagiri', 'destination', 'Mullayanagiri', 'ka-chikkamagaluru', { experiences: ['trekking', 'sightseeing', 'explore'] }),
  P('dst-baba-budangiri', 'destination', 'Baba Budangiri', 'ka-chikkamagaluru', { experiences: ['trekking', 'sightseeing'] }),
  P('dst-kemmangundi', 'destination', 'Kemmangundi', 'ka-chikkamagaluru', { experiences: ['trekking', 'sightseeing'] }),
  P('dst-deviramma', 'destination', 'Deviramma Betta', 'ka-chikkamagaluru', { experiences: ['trekking'] }),
  P('dst-netravati', 'destination', 'Netravati Peak', 'ka-chikkamagaluru', { aliases: ['Samse'], experiences: ['trekking'] }),
  P('dst-kurinjal', 'destination', 'Kurinjal Peak', 'ka-chikkamagaluru', { experiences: ['trekking'] }),
  P('dst-gangadikal', 'destination', 'Gangadikal Peak', 'ka-chikkamagaluru', { experiences: ['trekking'] }),
  P('dst-valikunja', 'destination', 'Valikunja', 'ka-chikkamagaluru', { experiences: ['trekking'] }),
  P('dst-seethabumi', 'destination', 'Seethabhumi Peak', 'ka-chikkamagaluru', { aliases: ['Seethabumi'], experiences: ['trekking'] }),
  P('dst-kyatanamakki', 'destination', 'Kyatanamakki Hill', 'ka-kalasa', { experiences: ['trekking', 'sightseeing'] }),
  P('dst-ballalarayana', 'destination', 'Ballalarayana Durga', 'ka-chikkamagaluru', { experiences: ['trekking'] }),
  P('dst-ettina-bhuja', 'destination', 'Ettina Bhuja', 'ka-chikkamagaluru', { aliases: ['Charmadi'], experiences: ['trekking'] }),
  P('dst-chikmagalur-hills', 'destination', 'Chikkamagaluru hills', 'ka-chikkamagaluru-town', { experiences: ['explore', 'sightseeing', 'homestays'] }),
  P('dst-kodachadri', 'destination', 'Kodachadri', 'ka-shivamogga', { experiences: ['trekking'] }),
  P('dst-narasimha-parvatha', 'destination', 'Narasimha Parvatha', 'ka-agumbe', { experiences: ['trekking'] }),
  P('dst-tadiandamol', 'destination', 'Tadiandamol', 'ka-kodagu', { experiences: ['trekking'] }),
  P('dst-coorg', 'destination', 'Coorg hills', 'ka-madikeri', { experiences: ['explore', 'sightseeing', 'homestays'] }),
  P('dst-kumara-parvatha', 'destination', 'Kumara Parvatha', 'ka-subramanya', { aliases: ['KP', 'Pushpagiri'], experiences: ['trekking'] }),
  P('dst-bandaje', 'destination', 'Bandaje Falls', 'ka-dakshina-kannada', { experiences: ['trekking'] }),
  P('dst-gokarna', 'destination', 'Gokarna beaches', 'ka-gokarna-town', { experiences: ['trekking', 'activities', 'explore'] }),
  P('dst-skandagiri', 'destination', 'Skandagiri', 'ka-chikkaballapur', { aliases: ['Kalavara Durga'], experiences: ['trekking'] }),
  P('dst-kunti-betta', 'destination', 'Kunti Betta', 'ka-mandya', { experiences: ['trekking'] }),
  P('dst-bawali-betta', 'destination', 'Bawali Betta', 'ka-chikkamagaluru', { aliases: ['Bavali Betta'], experiences: ['trekking'] }),

  // Karnataka attractions & heritage monuments (sightseeing)
  P('att-horanadu-temple', 'attraction', 'Annapoorneshwari Temple', 'ka-horanadu', { experiences: ['sightseeing'] }),
  P('att-kalaseshwara', 'attraction', 'Kalaseshwara Swamy Temple', 'ka-kalasa', { experiences: ['sightseeing'] }),
  P('att-hanging-bridge', 'attraction', 'Kalasa Hanging Bridge', 'ka-kalasa', { experiences: ['sightseeing'] }),
  P('att-samse-tea', 'attraction', 'Samse Tea Estate', 'ka-chikkamagaluru', { experiences: ['sightseeing'] }),
  P('att-somavathi', 'attraction', 'Somavathi Falls', 'ka-chikkamagaluru', { experiences: ['sightseeing'] }),
  P('att-hampi', 'attraction', 'Hampi Monuments', 'ka-vijayanagara', { aliases: ['Vittala Temple', 'Virupaksha', 'Stone Chariot'], experiences: ['sightseeing', 'explore'] }),
  P('att-mysore-palace', 'attraction', 'Mysore Palace', 'ka-mysuru', { aliases: ['Amba Vilas'], experiences: ['sightseeing', 'explore'] }),
  P('att-chitradurga-fort', 'attraction', 'Chitradurga Fort', 'ka-chitradurga', { aliases: ['Kallina Kote'], experiences: ['sightseeing', 'trekking'] }),
  P('att-badami-caves', 'attraction', 'Badami Cave Temples', 'ka-bagalkot', { aliases: ['Vatapi'], experiences: ['sightseeing', 'explore'] }),
  P('att-belur-temples', 'attraction', 'Belur Chennakesava Temple', 'ka-hassan', { aliases: ['Hoysala Belur'], experiences: ['sightseeing'] }),
  P('att-halebidu-temples', 'attraction', 'Halebidu Hoysaleswara Temple', 'ka-hassan', { aliases: ['Halebidu', 'Halebid'], experiences: ['sightseeing'] }),
  P('att-shravanabelagola', 'attraction', 'Shravanabelagola', 'ka-hassan', { aliases: ['Vindhyagiri', 'Gommateshwara'], experiences: ['sightseeing', 'trekking'] }),

  // Kerala / Himachal / others
  P('kl-wayanad', 'district', 'Wayanad', 'in-kl'),
  P('dst-wayanad', 'destination', 'Wayanad hills', 'kl-wayanad', { experiences: ['explore', 'trekking', 'homestays'] }),
  P('kl-idukki', 'district', 'Idukki', 'in-kl'),
  P('kl-munnar', 'city', 'Munnar', 'kl-idukki'),
  P('dst-munnar', 'destination', 'Munnar tea hills', 'kl-munnar', { experiences: ['sightseeing', 'homestays'] }),
  P('hp-kullu', 'district', 'Kullu', 'in-hp'),
  P('hp-manali', 'city', 'Manali', 'hp-kullu'),
  P('dst-manali', 'destination', 'Manali & Solang', 'hp-manali', { experiences: ['explore', 'activities', 'sightseeing'] }),
  P('hp-kangra', 'district', 'Kangra', 'in-hp'),
  P('dst-triund', 'destination', 'Triund', 'hp-kangra', { experiences: ['trekking'] }),
  P('uk-uttarkashi', 'district', 'Uttarkashi', 'in-uk'),
  P('dst-kedarkantha', 'destination', 'Kedarkantha', 'uk-uttarkashi', { experiences: ['trekking'] }),
  P('uk-dehradun', 'district', 'Dehradun', 'in-uk'),
  P('uk-rishikesh', 'city', 'Rishikesh', 'uk-dehradun'),
  P('dst-rishikesh', 'destination', 'Rishikesh river stretch', 'uk-rishikesh', { experiences: ['activities'] }),
  P('tn-nilgiris', 'district', 'The Nilgiris', 'in-tn'),
  P('tn-ooty', 'city', 'Ooty', 'tn-nilgiris'),
  P('dst-ooty', 'destination', 'Ooty hills', 'tn-ooty', { experiences: ['sightseeing', 'homestays'] }),
  P('ga-north-goa', 'district', 'North Goa', 'in-ga'),
  P('dst-dudhsagar', 'destination', 'Dudhsagar Falls', 'ga-north-goa', { experiences: ['trekking', 'sightseeing'] }),

  // ── International ────────────────────────────────────────────────────────
  P('np', 'country', 'Nepal', null, { scope: 'international' }),
  P('np-koshi', 'region', 'Koshi Province', 'np', { kind: 'Province' }),
  P('np-lukla', 'city', 'Lukla', 'np-koshi'),
  P('dst-ebc', 'destination', 'Everest Base Camp', 'np-lukla', { experiences: ['trekking', 'international'] }),
  P('np-gandaki', 'region', 'Gandaki Province', 'np', { kind: 'Province' }),
  P('np-pokhara', 'city', 'Pokhara', 'np-gandaki'),
  P('dst-abc', 'destination', 'Annapurna Base Camp', 'np-pokhara', { experiences: ['trekking', 'international'] }),
  P('np-bagmati', 'region', 'Bagmati Province', 'np', { kind: 'Province' }),
  P('np-kathmandu', 'city', 'Kathmandu', 'np-bagmati'),
  P('dst-kathmandu-valley', 'destination', 'Kathmandu Valley heritage', 'np-kathmandu', { experiences: ['sightseeing', 'international'] }),

  P('bt', 'country', 'Bhutan', null, { scope: 'international' }),
  P('bt-paro', 'region', 'Paro District', 'bt', { kind: 'District' }),
  P('bt-paro-town', 'city', 'Paro', 'bt-paro'),
  P('dst-tigers-nest', 'destination', "Tiger's Nest (Paro Taktsang)", 'bt-paro-town', { experiences: ['trekking', 'sightseeing', 'international'] }),

  P('lk', 'country', 'Sri Lanka', null, { scope: 'international' }),
  P('lk-central', 'region', 'Central Province', 'lk', { kind: 'Province' }),
  P('lk-kandy', 'city', 'Kandy', 'lk-central'),
  P('dst-kandy', 'destination', 'Kandy & hill country', 'lk-kandy', { experiences: ['sightseeing', 'international'] }),
  P('lk-ella', 'city', 'Ella', 'lk-central'),
  P('dst-ella-rock', 'destination', 'Ella Rock', 'lk-ella', { experiences: ['trekking', 'international'] }),

  P('vn', 'country', 'Vietnam', null, { scope: 'international' }),
  P('vn-lao-cai', 'region', 'Lào Cai Province', 'vn', { kind: 'Province' }),
  P('vn-sapa', 'city', 'Sa Pa', 'vn-lao-cai'),
  P('dst-fansipan', 'destination', 'Fansipan', 'vn-sapa', { experiences: ['trekking', 'international'] }),

  P('id', 'country', 'Indonesia', null, { scope: 'international' }),
  P('id-bali', 'region', 'Bali', 'id', { kind: 'Province' }),
  P('id-kintamani', 'city', 'Kintamani', 'id-bali'),
  P('dst-batur', 'destination', 'Mount Batur sunrise', 'id-kintamani', { experiences: ['trekking', 'international'] }),

  P('th', 'country', 'Thailand', null, { scope: 'international' }),
  P('th-chiang-mai', 'region', 'Chiang Mai Province', 'th', { kind: 'Province' }),
  P('th-chiang-mai-city', 'city', 'Chiang Mai', 'th-chiang-mai'),
  P('dst-doi-inthanon', 'destination', 'Doi Inthanon', 'th-chiang-mai-city', { experiences: ['trekking', 'sightseeing', 'international'] })
];
