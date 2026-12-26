/**
 * Written guides for the priority destination pages.
 *
 * Rules for editing:
 *   - Trek figures (distance, duration, season) are read from the trek listing, so a correction
 *     in the catalogue updates the page. Keep repeated figures in this text to a minimum.
 *   - Do not add a price, permit fee, opening date or safety claim without a dated source.
 *   - A place with a guide is indexable and in the sitemap (GUIDE_PLACE_IDS in
 *     src/config/seoRoutes.js must list the same ids; scripts/test_seo_content.mjs checks this).
 */

const PERMIT_KUDREMUKH =
  'Trails in the Kudremukh range run on forest department permits, booked in advance through the Aranya Vihaara portal. Daily numbers are limited and trails can close at short notice for heavy rain or fire risk, so confirm the current status before you travel.';
const PERMIT_GENERAL =
  'Entry rules for forest trails in Karnataka change with the season. Confirm the current permit and guide requirement with us or the forest department before you travel.';
const RAIN_SAFETY =
  'Wet grass, loose soil and leeches are normal here during and just after the monsoon. Wear shoes with real grip, carry a rain layer and turn back if a stream is running high.';

export const DESTINATION_GUIDES = {
  'in-ka': {
    h1: 'Trekking in Karnataka',
    title: 'Karnataka Trekking Destinations by District',
    description: 'Plan a Karnataka trek by district: Chikkamagaluru peaks, Kodagu and Shivamogga hills, Dakshina Kannada forest climbs and the Gokarna coast.',
    intro: [
      'Most trekking in Karnataka follows the Western Ghats, the line of hills that separates the coast from the Deccan plateau. The grassland peaks are in Chikkamagaluru, the long forest climbs rise from Dakshina Kannada, and Kodagu and Shivamogga mix plantations with shola forest.',
      'The rocky hills closer to Bengaluru are a different kind of outing. Skandagiri and Kunti Betta are short night climbs that suit people who cannot take a full weekend.'
    ],
    gettingThere: 'Group trips usually leave Bengaluru late in the evening and reach the hills by morning. The closest listed climbs take a couple of hours by road; the Western Ghats trailheads need an overnight drive.',
    season: 'After the monsoon the grasslands are green and the streams are still running. Winter brings clearer mornings. Summer is hot on open ridges, and some forest trails close because of fire risk.',
    preparation: PERMIT_GENERAL,
    faqs: [
      { q: 'Which district should I choose for a first trek?', a: 'Compare the difficulty shown on each trek below. Short climbs near Bengaluru and the easier Chikkamagaluru hills are gentler starts than Kumara Parvatha or Bandaje.' },
      { q: 'Can I trek in Karnataka during the monsoon?', a: 'Some trails stay open and others close, and this changes from year to year. Ask for the current status before you fix a date.' }
    ],
    related: ['ka-chikkamagaluru', 'ka-kodagu', 'ka-shivamogga', 'ka-dakshina-kannada', 'ka-uttara-kannada']
  },
  'ka-chikkamagaluru': {
    h1: 'Trekking in Chikkamagaluru',
    title: 'Chikmagalur Trekking Guide: Peaks & Trails',
    description: 'Compare treks in Chikkamagaluru (Chikmagalur), from Mullayanagiri and Baba Budangiri to the Kudremukh range, with grades, seasons and planning tips.',
    intro: [
      'Chikkamagaluru, also written Chikmagalur, has more of our listed treks than any other district. They fall into two areas a long drive apart, so decide which one you want before you plan the weekend.',
      'The first is the hill range above Chikkamagaluru town, with Mullayanagiri, Baba Budangiri, Deviramma Betta and Kemmangundi. The second is the Kalasa and Kudremukh side in the west, where the walks are longer, wetter and mostly inside protected forest.'
    ],
    gettingThere: 'Chikkamagaluru town is the base for the Mullayanagiri side. For Kudremukh, Netravati, Kurinjal and Kyatanamakki, stay around Kalasa or Samse instead of driving back to town each night.',
    season: 'September to February suits most of these hills. The western side is much wetter than the town, so a dry forecast for Chikkamagaluru does not mean a dry day at Kudremukh.',
    preparation: PERMIT_KUDREMUKH,
    faqs: [
      { q: 'Is Chikmagalur the same as Chikkamagaluru?', a: 'Yes. Chikkamagaluru is the official spelling; Chikmagalur is the older one and is still widely used.' },
      { q: 'Can I do Mullayanagiri and Kudremukh in one weekend?', a: 'We do not recommend it. They are on opposite sides of the district, and Kudremukh needs a full day of walking.' }
    ],
    related: ['dst-mullayanagiri', 'dst-kudremukh', 'dst-netravati', 'dst-kyatanamakki']
  },
  'ka-dakshina-kannada': {
    h1: 'Trekking in Dakshina Kannada',
    title: 'Dakshina Kannada Treks: Kumara Parvatha & Bandaje',
    description: 'Plan forest treks in Dakshina Kannada, including Kumara Parvatha from Kukke Subramanya and Bandaje Falls, with grades, seasons and safety notes.',
    intro: [
      'Dakshina Kannada starts at the coast around Mangaluru and ends at the wall of the Western Ghats. Trails here begin low and climb a long way, which is why both of our listed treks are harder than most Chikkamagaluru walks.',
      'Kumara Parvatha starts from the temple town of Kukke Subramanya and is a two-day climb. Bandaje goes through forest to grassland at the top of a waterfall.'
    ],
    gettingThere: 'Kukke Subramanya is the base for Kumara Parvatha. Bandaje is approached from the Ujire and Belthangady side. The two bases are separate trips.',
    season: 'The listed season for both treks is October to February. Low-altitude forest stays humid even in winter, so start early and carry more water than you would on a higher ridge.',
    preparation: `These are long, steep days with few exits. Train on stairs or hills for a few weeks first, and do not choose either as a first trek. ${PERMIT_GENERAL}`,
    faqs: [
      { q: 'Which is harder, Kumara Parvatha or Bandaje?', a: 'Both are for experienced trekkers. Our listings grade Kumara Parvatha as tough and Bandaje as difficult; compare the distances on the two trek pages.' },
      { q: 'Can I visit the Kukke Subramanya temple on the same trip?', a: 'The trek starts from the temple town, so it is possible if you leave time before the climb or after the descent.' }
    ],
    related: ['ka-chikkamagaluru', 'ka-kodagu', 'ka-shivamogga']
  },
  'ka-shivamogga': {
    h1: 'Trekking in Shivamogga',
    title: 'Shivamogga Treks: Kodachadri & Agumbe Guide',
    description: 'Plan a Shivamogga (Shimoga) trek to Kodachadri or through the Agumbe rainforest to Narasimha Parvatha, with grades, seasons and travel notes.',
    intro: [
      'Shivamogga, also written Shimoga, is rainforest country. Our two listed treks here are both two-day trips, and both pass through dense forest before the summit.',
      'Kodachadri climbs past Hidlumane Falls to a summit shrine and is known for its sunset. Narasimha Parvatha is reached from the Agumbe and Sringeri side.'
    ],
    gettingThere: 'The Kodachadri trip meets at the Nittur and Karigatte side. For Narasimha Parvatha, stay near Agumbe, Kigga or Sringeri. Both are long overnight drives from Bengaluru, so plan for a full weekend.',
    season: 'October to February is the listed season for both. Agumbe is known for its very heavy monsoon, when forest paths are slow and full of leeches.',
    preparation: `${RAIN_SAFETY} The Agumbe forest is known for king cobras: stay on the path, watch where you put your hands and follow your trek lead.`,
    faqs: [
      { q: 'Does the Kodachadri trip use a jeep?', a: 'Yes, for the way down. The listed itinerary walks up and returns by open jeep on the second day.' },
      { q: 'Is Agumbe worth a stop?', a: 'Yes. The Narasimha Parvatha itinerary includes the Agumbe sunset point and Onake Abbi falls on the second day.' }
    ],
    related: ['dst-kudremukh', 'ka-uttara-kannada', 'ka-chikkamagaluru']
  },
  'ka-kodagu': {
    h1: 'Trekking in Kodagu (Coorg)',
    title: 'Coorg Treks: Tadiandamol & Kodagu Guide',
    description: 'Plan a Coorg trek to Tadiandamol or a slower Madikeri trip with viewpoints, plantations and rafting, including grades, seasons and travel notes.',
    intro: [
      'Kodagu, still widely called Coorg, is coffee country: the lower slopes are estates, and the shola forest and grassland start above them.',
      'Tadiandamol is the main trek and can be done in a day. If your group includes people who do not want a summit, the three-day Coorg trip mixes a shorter walk with Madikeri, waterfalls and the river.'
    ],
    gettingThere: 'Tadiandamol starts near Kakkabe and the Nalknad Palace, not Madikeri. If the trek is the main reason for your trip, stay on the Kakkabe side.',
    season: 'October to March is the listed season for Tadiandamol. The trail has been closed to trekkers during past monsoons, so check before planning a June to September trip.',
    preparation: PERMIT_GENERAL,
    faqs: [
      { q: 'Can beginners climb Tadiandamol?', a: 'It is graded moderate. A beginner who walks regularly can plan for it with an early start and a steady pace.' },
      { q: 'Is rafting available all year?', a: 'Do not count on it. Rafting depends on river levels and local operating rules, so ask before you book.' }
    ],
    related: ['ka-dakshina-kannada', 'ka-chikkamagaluru', 'in-ka']
  },
  'ka-uttara-kannada': {
    h1: 'Trekking in Uttara Kannada',
    title: 'Uttara Kannada Treks: Gokarna Coast Guide',
    description: 'Plan a coastal trek in Uttara Kannada, with the Gokarna beach walk, Mirjan Fort and Yana caves as optional stops, plus season and safety notes.',
    intro: [
      'Uttara Kannada runs from the Arabian Sea up into the Western Ghats. The district has forest and waterfalls inland, but our listed trek here is on the coast: a walk across the headlands between the Gokarna beaches.',
      'It suits mixed groups. There is no summit to reach, and each beach is a natural rest stop.',
      'It is also a change from the rest of our Karnataka list. Here the effort comes from sun, sand and short rocky climbs rather than height, and the evening is spent by the sea instead of in a hill homestay.'
    ],
    gettingThere: 'Gokarna town is the starting point. It is the longest drive in our Karnataka list, so the two-day trip includes a night on the road.',
    season: 'October to March is the listed season. During the monsoon the sea is rough and the rocks between beaches are slippery.',
    preparation: 'Carry water, sun protection and shoes rather than sandals for the rocky sections. Ask locally before swimming, because currents can be strong.',
    faqs: [
      { q: 'What else can I see near Gokarna?', a: 'The itinerary lists Mirjan Fort and Yana caves as an optional stop on the second day.' },
      { q: 'Do you run inland treks in this district?', a: 'Not at the moment. The Gokarna walk is our only listed trip here, but you can ask us to plan a private one.' }
    ],
    related: ['dst-gokarna', 'ka-shivamogga', 'in-ka']
  },
  'dst-kudremukh': {
    h1: 'Kudremukh Trekking Guide',
    title: 'Kudremukh Trek Guide: Permit, Season & Grade',
    description: 'Plan the Kudremukh trek: how permits work, when to go, how hard the day is, where to stay near Kalasa and which nearby treks to compare.',
    intro: [
      'Kudremukh means "horse face", after the shape of the peak seen from one side. The walk is a full day through shola forest, stream crossings and open grassland, and its length is what tires most people.',
      'The peak is inside Kudremukh National Park. Visitor numbers are controlled, so get the permit date first and plan the trip around it.'
    ],
    gettingThere: 'The trek starts from the Mullodi side, reached through Kalasa. The last stretch to the trailhead is by jeep in our listed trip. Stay the night before in a nearby homestay so you can start early.',
    season: 'Just after the monsoon the grass is green and the streams are full. Later in winter the paths are drier and the mornings clearer.',
    preparation: `${PERMIT_KUDREMUKH} ${RAIN_SAFETY}`,
    faqs: [
      { q: 'Do I need a permit for Kudremukh?', a: 'Yes. Permits are issued through the Karnataka forest department\'s Aranya Vihaara portal and are linked to your ID. Carry the same ID on the trek.' },
      { q: 'Is Kudremukh suitable for beginners?', a: 'Only if you already walk or exercise regularly. It is graded moderate but takes most of a day. Kyatanamakki is a gentler first outing in the same area.' },
      { q: 'Does the trip camp on the mountain?', a: 'No. Our listed trip stays in a homestay and returns from the summit the same day.' }
    ],
    related: ['dst-netravati', 'dst-kyatanamakki', 'ka-chikkamagaluru', 'dst-mullayanagiri']
  },
  'dst-netravati': {
    h1: 'Netravati Peak Trekking Guide',
    title: 'Netravati Peak Trek Guide: Route & Season',
    description: 'Plan a Netravati Peak trek near Samse: what the route is like, when to go, how permits work and how it compares with Kudremukh.',
    intro: [
      'Netravati Peak, also spelled Nethravathi, is in the same range as Kudremukh. The trail goes through forest, opens on to grassland and finishes along a ridge with wide views.',
      'Consider it if you have already done Kudremukh, or if Kudremukh permits are gone for your dates.'
    ],
    gettingThere: 'Samse, near Kalasa, is the usual base. The listed trip arrives in the morning, spends the first day around Samse and Kalasa and climbs on the second, so nobody walks straight after a night on the road.',
    season: 'August to February is the listed season. The ridge is exposed: wind and cloud can arrive quickly even when the forest below is calm.',
    preparation: `${PERMIT_KUDREMUKH} ${RAIN_SAFETY}`,
    faqs: [
      { q: 'Is Netravati easier than Kudremukh?', a: 'Operators grade the two differently, and our listing marks Netravati as difficult. Compare the figures on both trek pages and choose by your own fitness.' },
      { q: 'What can I see nearby?', a: 'The itinerary includes the Samse tea estate, Kalasa\'s hanging bridge and temple, and Horanadu temple.' }
    ],
    related: ['dst-kudremukh', 'dst-kyatanamakki', 'ka-chikkamagaluru', 'dst-mullayanagiri']
  },
  'dst-mullayanagiri': {
    h1: 'Mullayanagiri Trekking Guide',
    title: 'Mullayanagiri Trek Guide: Highest Peak in Karnataka',
    description: 'Plan a Mullayanagiri trek from Sarpadhari: what the ridge walk is like, when to go, what to carry and how to add Baba Budangiri.',
    intro: [
      'At 1,930 metres, Mullayanagiri is the highest peak in Karnataka. The hill is popular with sightseers as well as trekkers, but the ridge path from Sarpadhari still feels like a proper climb.',
      'The ridge is open, with caves and a Nandi statue on the way and a small Shiva temple at the top. The distance is short; the gradient does the work.'
    ],
    gettingThere: 'The Sarpadhari trailhead is on the hill road above Chikkamagaluru town. Start early to stay ahead of weekend traffic.',
    season: 'September to March is the listed season. There is little shade on the ridge: from late winter, aim to reach the top before the middle of the day.',
    preparation: 'Carry all the water you need from the start, because there is no dependable source on the ridge. A wind layer helps at the summit. Avoid the ridge in thunderstorms and very strong wind.',
    faqs: [
      { q: 'How long does the climb take?', a: 'The listed itinerary allows about three hours up from Sarpadhari and an hour and a half down.' },
      { q: 'Can I add Baba Budangiri on the same day?', a: 'The listed itinerary has it as an optional drive after the descent, if time and traffic allow.' }
    ],
    related: ['ka-chikkamagaluru', 'dst-kyatanamakki', 'dst-kudremukh', 'dst-netravati']
  },
  'dst-kyatanamakki': {
    h1: 'Kyatanamakki Hills Guide',
    title: 'Kyatanamakki Hills Guide: Jeep, Trek & Sunrise',
    description: 'Plan a trip to Kyatanamakki near Kalasa: how the jeep and walk work, the best time for sunrise, what to carry and what to see in Horanadu.',
    intro: [
      'Kyatanamakki is a grassland viewpoint near Kalasa and Horanadu. Our trip goes for sunrise, when cloud can fill the valleys below and leave the hills clear above it.',
      'This is a short outing rather than a full trek. An off-road jeep covers most of the climb and you walk the last part, which makes it one of the better options for a group with mixed fitness.'
    ],
    gettingThere: 'Kalasa and Horanadu are the nearest towns. The final track is not suitable for ordinary cars, so you need a local jeep or have to walk it.',
    season: 'September to February is the listed season. Clear skies are never certain, and the same cloud that makes the view can also hide it.',
    preparation: 'The jeep ride is rough, so tell us beforehand if you have a back or neck problem or are pregnant. Carry a warm layer and a torch for a sunrise start. Access can change with rain and local rules, so confirm before travelling.',
    faqs: [
      { q: 'How long is the walk?', a: 'It depends on where the jeep stops. Published distances vary a lot because some groups walk the whole track, so ask which version you are booking.' },
      { q: 'What can I combine it with?', a: 'Horanadu temple and Kalasa are close by and are part of the listed itinerary.' }
    ],
    related: ['dst-kudremukh', 'dst-netravati', 'ka-chikkamagaluru', 'dst-mullayanagiri']
  },
  'dst-gokarna': {
    h1: 'Gokarna Beach Trek Guide',
    title: 'Gokarna Beach Trek Guide: Route & Best Season',
    description: 'Plan the Gokarna beach trek from Gokarna Beach to Paradise Beach: the route, the best season, swimming safety and what to see in town.',
    intro: [
      'The Gokarna beach trek links five beaches: Gokarna, Kudle, Om, Half Moon and Paradise. Between them the path climbs over rocky headlands, so you keep moving between sand, cliff edge and sea views.',
      'The walk runs from the town beach towards quieter ones. Half Moon and Paradise come last and have the fewest facilities.'
    ],
    gettingThere: 'Start from Gokarna town, near Mahabaleshwara temple and the main beach. Walking north to south puts the busiest beaches first and leaves the quiet ones for the afternoon.',
    season: 'October to March is the listed season. Even in winter the middle of the day is hot, so walk early and rest at Om Beach.',
    preparation: 'Wear shoes for the headlands. Stay back from cliff edges, avoid swimming in strong currents or after dark, and plan your return before sunset.',
    faqs: [
      { q: 'Is the Gokarna trek good for beginners?', a: 'Yes. It is graded easy, with a beach to rest on between each section. The rocky parts still need care.' },
      { q: 'Where does the group stay?', a: 'The listed itinerary plans a camp or beach-shack stay near the quieter beaches, then a walk back to town the next morning. Ask which stay is confirmed for your dates, because it depends on the season.' },
      { q: 'Do you run a New Year trip to Gokarna?', a: 'See the Gokarna New Year 2027 page for the plan, terms and booking status.' }
    ],
    related: ['ka-uttara-kannada', 'ka-shivamogga', 'in-ka']
  }
};

export function destinationGuide(placeId) {
  return DESTINATION_GUIDES[placeId] || null;
}
