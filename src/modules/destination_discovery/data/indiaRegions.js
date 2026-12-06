/**
 * India's 28 states and 8 union territories — reference list for the
 * destination explorer (src/modules/destination_discovery).
 *
 * Source: the Government of India list of states and union territories as it
 * has stood since 26 January 2020 (Dadra and Nagar Haveli and Daman and Diu
 * merged into one union territory; Jammu and Kashmir and Ladakh became union
 * territories on 31 October 2019).
 *
 * This file holds reference facts only: names, type, a travel region used for
 * filtering, and a one-line landscape description that matches the photograph
 * in destinationPhotos.js. It makes no claim that trips run anywhere. Trip and
 * place counts come from the live sources at render time:
 *   - geoId     → place id in src/lib/geography.js (catalogue experiences and
 *                 the destination directory hang off it)
 *   - guideCode → state guide in src/lib/stateTourism.js (STATE_CONFIGS)
 */

/** Travel regions used by the explorer filter (a browsing aid, not an administrative division). */
export const INDIA_ZONES = [
  { key: 'north', label: 'North' },
  { key: 'north-east', label: 'North-East' },
  { key: 'east', label: 'East' },
  { key: 'central', label: 'Central' },
  { key: 'west', label: 'West' },
  { key: 'south', label: 'South' },
  { key: 'islands', label: 'Islands' }
];

const S = (slug, name, zone, description, extra = {}) => ({ slug, name, type: 'state', zone, description, aliases: [], geoId: null, guideCode: null, ...extra });
const U = (slug, name, zone, description, extra = {}) => ({ slug, name, type: 'ut', zone, description, aliases: [], geoId: null, guideCode: null, ...extra });

export const INDIA_STATES = [
  S('andhra-pradesh', 'Andhra Pradesh', 'south', 'Eastern Ghats valleys, the Araku hills, Gandikota canyon and the Godavari gorges.', { guideCode: 'AP', aliases: ['AP', 'Araku', 'Gandikota', 'Tirupati', 'Visakhapatnam', 'Vizag'] }),
  S('arunachal-pradesh', 'Arunachal Pradesh', 'north-east', 'Tawang’s mountain monasteries, high passes and forested Eastern Himalayan valleys.', { aliases: ['Tawang', 'Ziro'] }),
  S('assam', 'Assam', 'north-east', 'Brahmaputra floodplains, Kaziranga’s grasslands and rolling tea country.', { aliases: ['Kaziranga', 'Majuli', 'Guwahati'] }),
  S('bihar', 'Bihar', 'east', 'Rajgir’s rocky hills, the ruins of Nalanda and the Mahabodhi Temple at Bodh Gaya.', { aliases: ['Rajgir', 'Bodh Gaya', 'Nalanda'] }),
  S('chhattisgarh', 'Chhattisgarh', 'central', 'Chitrakote Falls on the Indravati and the sal forests of Bastar.', { aliases: ['Chitrakote', 'Bastar'] }),
  S('goa', 'Goa', 'west', 'Dudhsagar Falls, Western Ghats forest and the Konkan coastline.', { geoId: 'in-ga', aliases: ['Dudhsagar', 'Panaji'] }),
  S('gujarat', 'Gujarat', 'west', 'Girnar’s temple-topped peaks, the Saputara hills and the white Rann of Kutch.', { aliases: ['Girnar', 'Saputara', 'Kutch', 'Rann'] }),
  S('haryana', 'Haryana', 'north', 'The Shivalik foothills around Morni and the lakes of the Kalka–Panchkula belt.', { aliases: ['Morni', 'Tikkar Taal'] }),
  S('himachal-pradesh', 'Himachal Pradesh', 'north', 'Dhauladhar ridges, the Kullu and Kangra valleys and trails such as Triund.', { geoId: 'in-hp', aliases: ['HP', 'Himachal', 'Manali', 'Triund', 'Kullu'] }),
  S('jharkhand', 'Jharkhand', 'east', 'Chota Nagpur plateau waterfalls, Netarhat’s forests and Parasnath Hill.', { aliases: ['Ranchi', 'Netarhat', 'Hundru'] }),
  S('karnataka', 'Karnataka', 'south', 'Western Ghats peaks of Chikkamagaluru, Kodagu and the Malnad, plus Hampi’s boulder country.', { geoId: 'in-ka', aliases: ['Chikmagalur', 'Coorg', 'Kudremukh', 'Bengaluru', 'Bangalore'] }),
  S('kerala', 'Kerala', 'south', 'Munnar’s tea ridges, Wayanad’s forests and the backwaters of the Malabar coast.', { geoId: 'in-kl', guideCode: 'KL', aliases: ['Munnar', 'Wayanad', 'Alleppey'] }),
  S('madhya-pradesh', 'Madhya Pradesh', 'central', 'Pachmarhi’s Satpura hills, the Narmada’s marble gorge and central Indian forests.', { aliases: ['MP', 'Pachmarhi', 'Bhedaghat'] }),
  S('maharashtra', 'Maharashtra', 'west', 'Sahyadri cliff forts, the Konkan Kada wall and monsoon plateaus.', { guideCode: 'MH', aliases: ['Sahyadri', 'Harishchandragad', 'Mumbai', 'Pune'] }),
  S('manipur', 'Manipur', 'north-east', 'Loktak Lake’s floating phumdis ringed by forested hill ranges.', { aliases: ['Loktak', 'Imphal'] }),
  S('meghalaya', 'Meghalaya', 'north-east', 'Living root bridges, the waterfalls of Sohra and the clear Umngot river.', { aliases: ['Cherrapunji', 'Sohra', 'Shillong', 'Dawki'] }),
  S('mizoram', 'Mizoram', 'north-east', 'Ridge-top towns, bamboo forest and Phawngpui, the Blue Mountain.', { aliases: ['Aizawl', 'Phawngpui'] }),
  S('nagaland', 'Nagaland', 'north-east', 'The Dzükou Valley and the hills around Kohima.', { aliases: ['Dzukou', 'Kohima'] }),
  S('odisha', 'Odisha', 'east', 'Chilika Lake, Konark’s Sun Temple and the Eastern Ghats highlands.', { aliases: ['Orissa', 'Chilika', 'Konark', 'Puri'] }),
  S('punjab', 'Punjab', 'north', 'The Golden Temple at Amritsar and the fertile plains of the five rivers.', { aliases: ['Amritsar'] }),
  S('rajasthan', 'Rajasthan', 'north', 'Thar desert dunes, Aravalli hill forts and the lakes of Mount Abu.', { aliases: ['Jaisalmer', 'Mount Abu', 'Kumbhalgarh', 'Thar'] }),
  S('sikkim', 'Sikkim', 'north-east', 'Yumthang’s rhododendron valley and the Kangchenjunga massif.', { aliases: ['Gangtok', 'Yumthang'] }),
  S('tamil-nadu', 'Tamil Nadu', 'south', 'Kodaikanal and the Nilgiris, shola peaks and the temple towns of the plains.', { geoId: 'in-tn', guideCode: 'TN', aliases: ['TN', 'Ooty', 'Kodaikanal', 'Nilgiris'] }),
  S('telangana', 'Telangana', 'south', 'Golconda’s hill fort, Bhongir’s granite rock and the Ananthagiri forests.', { aliases: ['Hyderabad', 'Golconda'] }),
  S('tripura', 'Tripura', 'north-east', 'The Neermahal lake palace, Unakoti’s rock carvings and the Jampui Hills.', { aliases: ['Agartala', 'Unakoti'] }),
  S('uttar-pradesh', 'Uttar Pradesh', 'north', 'The Taj Mahal, the ghats of Varanasi and the Terai forests of Dudhwa.', { aliases: ['UP', 'Agra', 'Varanasi'] }),
  S('uttarakhand', 'Uttarakhand', 'north', 'The Valley of Flowers, Kedarkantha and the high meadows of Garhwal and Kumaon.', { geoId: 'in-uk', aliases: ['Kedarkantha', 'Rishikesh', 'Garhwal'] }),
  S('west-bengal', 'West Bengal', 'east', 'Sandakphu’s Kangchenjunga panorama, Darjeeling’s tea hills and the Sundarbans.', { aliases: ['Darjeeling', 'Sandakphu', 'Kolkata', 'Bengal'] })
];

export const INDIA_UNION_TERRITORIES = [
  U('andaman-nicobar', 'Andaman and Nicobar Islands', 'islands', 'White-sand beaches, coral reefs and tropical island forest.', { aliases: ['Andaman', 'Havelock', 'Port Blair'] }),
  U('chandigarh', 'Chandigarh', 'north', 'Sukhna Lake and the Shivalik foothills at the edge of the planned city.', { aliases: ['Sukhna'] }),
  U('dnh-dd', 'Dadra and Nagar Haveli and Daman and Diu', 'west', 'Diu’s sea fort and coast, Daman’s shoreline and Silvassa’s forests.', { aliases: ['Daman', 'Diu', 'Silvassa'] }),
  U('delhi', 'Delhi', 'north', 'Mughal gardens and monuments such as Humayun’s Tomb and the Qutb Minar.', { aliases: ['New Delhi', 'NCT'] }),
  U('jammu-kashmir', 'Jammu and Kashmir', 'north', 'Alpine lakes, Sonamarg’s meadows and the valleys around Pahalgam.', { aliases: ['Kashmir', 'J&K', 'Srinagar', 'Sonamarg', 'Gulmarg'] }),
  U('ladakh', 'Ladakh', 'north', 'Pangong Tso, high passes and the trans-Himalayan desert.', { aliases: ['Leh', 'Pangong'] }),
  U('lakshadweep', 'Lakshadweep', 'islands', 'Coral atolls and turquoise lagoons in the Arabian Sea.', { aliases: ['Agatti', 'Kavaratti'] }),
  U('puducherry', 'Puducherry', 'south', 'The French Quarter, its seafront promenade and the Coromandel coast.', { aliases: ['Pondicherry', 'Pondy', 'Auroville'] })
];

export const INDIA_REGIONS = [...INDIA_STATES, ...INDIA_UNION_TERRITORIES];
