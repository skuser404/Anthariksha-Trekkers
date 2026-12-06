/**
 * Licensed photographs for the destination explorer, the homepage explorer
 * cards and the international section.
 *
 * Every image is a local WebP encoded from a Wikimedia Commons original whose
 * licence, author and attribution terms were checked against the Commons API
 * before use. The full inventory (file, source, creator, licence, attribution)
 * is in docs/enterprise/DESTINATION_EXPLORER_AND_ADMIN_ACCESS_REPORT.md.
 * PhotoCredit renders the attribution next to each photograph.
 *
 * Keys are explorer region slugs (indiaRegions.js), country photo keys
 * (explorerData.js COUNTRY_COPY), the two homepage cards, and directory
 * destination ids. Each photograph is used for one subject only.
 *
 * Generated from the licence-check metadata; edit the inventory and this file together.
 */
const BASE = '/images/destinations/explorer';

export const DESTINATION_PHOTOS = Object.freeze({
  'andaman-nicobar': {
    file: 'andaman-nicobar',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Havelock Island, Andaman Islands',
    alt: 'A lone mangrove tree on a white-sand beach of Havelock Island in the Andaman Islands',
    creator: 'Vyacheslav Argenberg',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Havelock_Island,_Mangrove_tree_on_the_beach,_Andaman_Islands.jpg',
    attributionRequired: true
  },
  'andhra-pradesh': {
    file: 'andhra-pradesh',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Araku Valley, Visakhapatnam district',
    alt: 'Forested hills of the Araku Valley in the Eastern Ghats of Andhra Pradesh',
    creator: 'Maina Tudu',
    licence: 'CC0 1.0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Araku_Valley,_Visakhapatnam.jpg',
    attributionRequired: false
  },
  'arunachal-pradesh': {
    file: 'arunachal-pradesh',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Tawang Monastery, Tawang',
    alt: 'Tawang Monastery spread along a ridge in Arunachal Pradesh, with a mountain behind it at dusk',
    creator: 'Vikramjit Kakati',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Tawang_Monastery_(Tibetan_Buddhist).jpg',
    attributionRequired: true
  },
  'assam': {
    file: 'assam',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Tea garden, Assam',
    alt: 'Rows of tea bushes in an Assam tea garden under a cloudy sky',
    creator: 'Vikramjit Kakati',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Tea_garden_of_Assam.jpg',
    attributionRequired: true
  },
  'bali': {
    file: 'bali',
    widths: [800, 1600],
    width: 800,
    height: 400,
    subject: 'Mount Batur, Kintamani',
    alt: 'The cone of Mount Batur above dark lava fields at Kintamani, Bali',
    creator: 'Jorge Franganillo',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Kintamani_-_Gunung_Batur_-_49817610343.jpg',
    attributionRequired: true
  },
  'bhutan': {
    file: 'bhutan',
    widths: [800, 1600],
    width: 800,
    height: 533,
    subject: 'Paro Taktsang (Tiger’s Nest)',
    alt: 'Paro Taktsang, the Tiger’s Nest monastery, on a cliff above the Paro valley, Bhutan',
    creator: 'Gerd Eichmann',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Bhutan-Paro-136-Taktshang-Tigernest-gje.jpg',
    attributionRequired: true
  },
  'bihar': {
    file: 'bihar',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Mahabodhi Temple, Bodh Gaya',
    alt: 'The carved tower of the Mahabodhi Temple at Bodh Gaya, Bihar, against a clear sky',
    creator: 'Sumita Roy Dutta',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Mahabodhi_Temple_DSCN8010_1.jpg',
    attributionRequired: true
  },
  'card-india': {
    file: 'card-india',
    widths: [800, 1600],
    width: 800,
    height: 533,
    subject: 'Chandra Taal, Lahaul and Spiti',
    alt: 'Chandra Taal lake below the bare mountains of Lahaul and Spiti, Himachal Pradesh',
    creator: 'Adarsh Patel',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Chandra_Taal_(Lake),_HP,_India,_D35_7324nx-01.jpg',
    attributionRequired: true
  },
  'card-international': {
    file: 'card-international',
    widths: [800, 1600],
    width: 800,
    height: 450,
    subject: 'Machhapuchhre from Annapurna Base Camp',
    alt: 'Snow-covered Machhapuchhre, the Fishtail mountain, seen from Annapurna Base Camp in Nepal',
    creator: 'Bijay Chaurasia',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Machhapuchhre_or_Fishtail_Mountain_6,993_m_(22,943_ft)-_IMG_5246.jpg',
    attributionRequired: true
  },
  'chandigarh': {
    file: 'chandigarh',
    widths: [800],
    width: 800,
    height: 595,
    subject: 'Sukhna Lake',
    alt: 'The sun rising over Sukhna Lake in Chandigarh',
    creator: 'Unpetitprole',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Sunrise_over_Sukhna.jpg',
    attributionRequired: true
  },
  'chhattisgarh': {
    file: 'chhattisgarh',
    widths: [800],
    width: 800,
    height: 467,
    subject: 'Chitrakote Falls, Bastar',
    alt: 'Chitrakote Falls on the Indravati river in Bastar, Chhattisgarh, with a boat on the pool below',
    creator: 'Shaswat Nimesh',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:The_Chitrakote_Falls.jpg',
    attributionRequired: true
  },
  'delhi': {
    file: 'delhi',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Humayun’s Tomb',
    alt: 'Humayun’s Tomb in Delhi, a red sandstone and marble Mughal mausoleum',
    creator: 'VijayRajawat00',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Tomb_Humayun.jpg',
    attributionRequired: true
  },
  'dnh-dd': {
    file: 'dnh-dd',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Diu Fort',
    alt: 'Stone ramparts and cannons of Diu Fort above the Arabian Sea',
    creator: 'Sumit sharma',
    licence: 'CC BY-SA 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Diu_fort_Diu_india.jpg',
    attributionRequired: true
  },
  'dst-abc': {
    file: 'dst-abc',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Annapurna Base Camp',
    alt: 'Lodges at Annapurna Base Camp under snow, below the Annapurna massif, Nepal',
    creator: 'Samdesherpa',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Annapurna_Base_Camp_with_snow.jpg',
    attributionRequired: true
  },
  'dst-kathmandu-valley': {
    file: 'dst-kathmandu-valley',
    widths: [800],
    width: 800,
    height: 618,
    subject: 'Kathmandu Durbar Square',
    alt: 'The Shiva-Parvati temple and visitors in Kathmandu Durbar Square, Nepal',
    creator: 'Bijay Chaurasia',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Shiva_Parvati_Temple,_Kathmandu_Durbar_Square-070A1279.jpg',
    attributionRequired: true
  },
  'goa': {
    file: 'goa',
    widths: [800],
    width: 800,
    height: 531,
    subject: 'Dudhsagar Falls',
    alt: 'Water cascading over rock into a green pool at Dudhsagar Falls, Goa',
    creator: 'soumyajit pramanick',
    licence: 'CC BY-SA 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Dudhsagar_falls_(4266264965).jpg',
    attributionRequired: true
  },
  'gujarat': {
    file: 'gujarat',
    widths: [800],
    width: 800,
    height: 412,
    subject: 'Girnar, Junagadh',
    alt: 'The rocky peaks of Mount Girnar in Gujarat, with a shrine on the Dattatreya summit',
    creator: 'Sachinvenga',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Dattatreya_Temple_of_Girnar.JPG',
    attributionRequired: true
  },
  'haryana': {
    file: 'haryana',
    widths: [800],
    width: 800,
    height: 593,
    subject: 'Tikkar Taal, Morni Hills',
    alt: 'The sun setting over Tikkar Taal lake in the Morni Hills, Panchkula district, Haryana',
    creator: 'Manojkhurana',
    licence: 'CC BY-SA 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Tikkar_Taal,_Panchkula_District,_Haryana.jpeg',
    attributionRequired: true
  },
  'himachal-pradesh': {
    file: 'himachal-pradesh',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Triund and the Dhauladhar range',
    alt: 'Morning light on the Dhauladhar range seen from the Triund ridge, Himachal Pradesh',
    creator: 'Kiran Jonnalagadda',
    licence: 'CC BY-SA 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Triund_sunrise_over_the_Dhauladhars_(8680900740).jpg',
    attributionRequired: true
  },
  'jammu-kashmir': {
    file: 'jammu-kashmir',
    widths: [800],
    width: 800,
    height: 450,
    subject: 'Gangabal and Nundkol lakes',
    alt: 'The twin alpine lakes of Gangabal and Nundkol in a green valley of the Kashmir Himalaya',
    creator: 'Rohit Sharma',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Nundkol_and_Gangabal_Lakes_of_Kashmir.jpg',
    attributionRequired: true
  },
  'jharkhand': {
    file: 'jharkhand',
    widths: [800],
    width: 800,
    height: 527,
    subject: 'Netarhat',
    alt: 'Sunset over the forested hills of Netarhat, Jharkhand',
    creator: 'Ujjawalagrawal2',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Sunset_in_netarhatt,_jharkhand.jpg',
    attributionRequired: true
  },
  'karnataka': {
    file: 'karnataka',
    widths: [800, 1600],
    width: 800,
    height: 533,
    subject: 'Netravati Peak trail, Western Ghats',
    alt: 'Trekkers on the grassy ridge trail of Netravati Peak in the Western Ghats of Karnataka',
    creator: 'iMahesh',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Trekking_trail_of_Netravati_peak_from_the_summit.jpg',
    attributionRequired: true
  },
  'kerala': {
    file: 'kerala',
    widths: [800],
    width: 800,
    height: 496,
    subject: 'Munnar',
    alt: 'Tea estates and a winding road below the hills of Munnar, Kerala',
    creator: 'Bimal K C',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Munnar_hillstation_kerala.jpg',
    attributionRequired: true
  },
  'ladakh': {
    file: 'ladakh',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Pangong Tso',
    alt: 'The blue water of Pangong Tso in Ladakh, ringed by bare mountains',
    creator: 'Gktambe (English Wikipedia)',
    licence: 'Public domain',
    licenceUrl: null,
    source: 'https://commons.wikimedia.org/wiki/File:Ladakh_-_Pangong_Tso_1.jpg',
    attributionRequired: false
  },
  'lakshadweep': {
    file: 'lakshadweep',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Kavaratti, Lakshadweep',
    alt: 'A coconut palm leaning over the sea at a beach on Kavaratti, Lakshadweep',
    creator: 'Thejas',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:A_beach_at_Kavaratti,_Lakshadweep.jpg',
    attributionRequired: true
  },
  'madhya-pradesh': {
    file: 'madhya-pradesh',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Pachmarhi, Satpura range',
    alt: 'Sandstone cliffs and a forested gorge in the Pachmarhi valley of the Satpura range, Madhya Pradesh',
    creator: 'Abhayashok',
    licence: 'CC BY-SA 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Pachmarhi_valley_Madhya_Pradesh_INDIA.jpg',
    attributionRequired: true
  },
  'maharashtra': {
    file: 'maharashtra',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Konkan Kada, Harishchandragad',
    alt: 'The curved cliff of Konkan Kada at Harishchandragad in the Sahyadri, Maharashtra',
    creator: 'Vikram Bhimbar',
    licence: 'CC0 1.0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Kokankada.jpg',
    attributionRequired: false
  },
  'manipur': {
    file: 'manipur',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Loktak Lake',
    alt: 'Calm water of Loktak Lake in Manipur with a wooded hill on the shore',
    creator: 'ch_15march',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Loktak_Lake_Manipur_01.jpg',
    attributionRequired: true
  },
  'meghalaya': {
    file: 'meghalaya',
    widths: [800],
    width: 800,
    height: 615,
    subject: 'Nohkalikai Falls, Sohra',
    alt: 'Nohkalikai Falls dropping into a turquoise pool in a forested gorge near Sohra, Meghalaya',
    creator: 'Vikramjit Kakati',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:NohKaLikai_Falls_V2_Wiki.jpg',
    attributionRequired: true
  },
  'mizoram': {
    file: 'mizoram',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Phawngpui National Park',
    alt: 'Grassland and a rock pool reflecting the sky in Phawngpui National Park, Mizoram',
    creator: 'Garima Singh',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Phawngpui_national_park.jpg',
    attributionRequired: true
  },
  'nagaland': {
    file: 'nagaland',
    widths: [800],
    width: 800,
    height: 450,
    subject: 'Dzükou Valley',
    alt: 'Rolling green hills of the Dzükou Valley on the Nagaland–Manipur border',
    creator: 'Samudra Bikash Hazarika (edit: UnpetitproleX)',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Breathtaking_beauty_of_Dzukou_Valley_in_Manipur-Nagaland_border_(edit).jpg',
    attributionRequired: true
  },
  'nepal': {
    file: 'nepal',
    widths: [800, 1600],
    width: 800,
    height: 600,
    subject: 'Khumbu Glacier and Ama Dablam, Everest region',
    alt: 'Ama Dablam and neighbouring peaks above the Khumbu Glacier on the Everest Base Camp trail, Nepal',
    creator: 'McKay Savage',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Nepal_-_Sagamartha_Trek_-_205_-_Khumbu_Gl,_Ama_Dablam_and_peaks_(497790201).jpg',
    attributionRequired: true
  },
  'odisha': {
    file: 'odisha',
    widths: [800],
    width: 800,
    height: 573,
    subject: 'Konark Sun Temple',
    alt: 'The Konark Sun Temple in Odisha behind clipped shrubs and lawns',
    creator: 'Joydeep Chakraborty',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Konark_Sun_Temple_Puri_district,_Odisha,_India_3.jpg',
    attributionRequired: true
  },
  'puducherry': {
    file: 'puducherry',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Promenade Beach, Puducherry',
    alt: 'Waves on the sand of Promenade Beach in Puducherry, with the old pier in the distance',
    creator: 'P Jeganathan',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Promenade_Beach_Puducherry_IMG_20180609_084012736_HDR.jpg',
    attributionRequired: true
  },
  'punjab': {
    file: 'punjab',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Golden Temple, Amritsar',
    alt: 'The Golden Temple in Amritsar, Punjab, lit at dusk and reflected in the sacred pool',
    creator: 'Bernard Gagnon',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Golden_Temple,_Amritsar_03.jpg',
    attributionRequired: true
  },
  'rajasthan': {
    file: 'rajasthan',
    widths: [800],
    width: 800,
    height: 532,
    subject: 'Sand dunes near Jaisalmer',
    alt: 'Rippled sand dunes of the Thar desert near Jaisalmer, Rajasthan, at sunset',
    creator: 'Timothy A. Gonsalves',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Sunset_Sand_Dunes_Jaisalmer_Dec14_DSC_6540.jpg',
    attributionRequired: true
  },
  'sikkim': {
    file: 'sikkim',
    widths: [800],
    width: 800,
    height: 531,
    subject: 'Yumthang Valley',
    alt: 'The pebbled bed of the Lachung Chu in Sikkim’s Yumthang Valley, beneath snow peaks and a deep blue sky',
    creator: 'soumyajit pramanick',
    licence: 'CC BY-SA 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:A_view_of_Yumthang_valley,_Sikkim_India,.jpg',
    attributionRequired: true
  },
  'sri-lanka': {
    file: 'sri-lanka',
    widths: [800, 1080],
    width: 800,
    height: 533,
    subject: 'Nine Arch Bridge, Ella',
    alt: 'The Nine Arch Bridge curving through forest near Ella in Sri Lanka’s hill country',
    creator: 'Kaushiru90',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Ella_Nine_Arch_Bridge_Sri_Lanka.jpg',
    attributionRequired: true
  },
  'tamil-nadu': {
    file: 'tamil-nadu',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Kodaikanal, Palani Hills',
    alt: 'Misty forested ridges of the Palani Hills around Kodaikanal, Tamil Nadu',
    creator: 'Geetha Grandhe',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Kodaikanal-India.jpg',
    attributionRequired: true
  },
  'telangana': {
    file: 'telangana',
    widths: [800],
    width: 800,
    height: 552,
    subject: 'Golconda Fort, Hyderabad',
    alt: 'Granite ramparts and ruined towers of Golconda Fort in Hyderabad, Telangana',
    creator: 'Bernard Gagnon',
    licence: 'CC BY-SA 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Golconda_Fort_013.jpg',
    attributionRequired: true
  },
  'thailand': {
    file: 'thailand',
    widths: [800, 1500],
    width: 800,
    height: 533,
    subject: 'Doi Inthanon National Park',
    alt: 'Bamboo, fields and forested mountains in Doi Inthanon National Park, northern Thailand',
    creator: 'Nejumy',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Mountains_of_Doi_Inthanon_national_park.jpg',
    attributionRequired: true
  },
  'tripura': {
    file: 'tripura',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Neermahal, Rudrasagar Lake',
    alt: 'The Neermahal water palace reflected in Rudrasagar Lake, Tripura',
    creator: 'Kingshuk Mondal',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Neer_Mahal,_the_water_palace_of_Tripura_02.jpg',
    attributionRequired: true
  },
  'uttar-pradesh': {
    file: 'uttar-pradesh',
    widths: [800],
    width: 800,
    height: 530,
    subject: 'Taj Mahal, Agra',
    alt: 'The Taj Mahal and its flanking buildings reflected in still water, Agra',
    creator: 'Antrix3',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Aks_The_Reflection_Taj_Mahal.jpg',
    attributionRequired: true
  },
  'uttarakhand': {
    file: 'uttarakhand',
    widths: [800],
    width: 800,
    height: 533,
    subject: 'Valley of Flowers National Park',
    alt: 'Green meadows of the Valley of Flowers National Park beneath snow-streaked peaks, Uttarakhand',
    creator: 'Rohit Sharma',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Valley_of_flowers_national_park,_Uttarakhand,_India_01.jpg',
    attributionRequired: true
  },
  'vietnam': {
    file: 'vietnam',
    widths: [800, 1600],
    width: 800,
    height: 534,
    subject: 'Rice paddies around Sa Pa',
    alt: 'A road winding between rice paddies in the hills around Sa Pa, northern Vietnam',
    creator: 'Jakub Hałun',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Road_and_paddy_fields_in_Sa_Pa,_Vietnam,_20240126_1203_3590.jpg',
    attributionRequired: true
  },
  'west-bengal': {
    file: 'west-bengal',
    widths: [800],
    width: 800,
    height: 600,
    subject: 'Kangchenjunga from Sandakphu',
    alt: 'The Kangchenjunga range seen from Sandakphu in Darjeeling district, West Bengal, with prayer flags in front',
    creator: 'Rajat63ghosh',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:A_VIEW_OF_MT.KANCHANJUNGA_FROM_SANDAKPHU.jpg',
    attributionRequired: true
  }
});

/**
 * Directory destinations whose own subject is already pictured under another
 * key (the Everest Base Camp trail, Paro Taktsang, Mount Batur, Doi Inthanon
 * and Dudhsagar Falls). Destinations without an accurate photo have no alias
 * and fall back to their country image.
 */
export const PHOTO_ALIASES = Object.freeze({
  'dst-ebc': 'nepal',
  'dst-tigers-nest': 'bhutan',
  'dst-batur': 'bali',
  'dst-doi-inthanon': 'thailand',
  'dst-dudhsagar': 'goa'
});

const cache = new Map();

/** Responsive image data plus attribution for a key, or null when none exists. */
export function destinationPhoto(key) {
  if (!key) return null;
  const id = DESTINATION_PHOTOS[key] ? key : PHOTO_ALIASES[key];
  const p = id ? DESTINATION_PHOTOS[id] : null;
  if (!p) return null;
  if (cache.has(id)) return cache.get(id);
  const url = (w) => `${BASE}/${p.file}-${w}.webp`;
  const photo = Object.freeze({
    key: id,
    src: url(p.widths[0]),
    srcSet: p.widths.map((w) => `${url(w)} ${w}w`).join(', '),
    alt: p.alt,
    width: p.width,
    height: p.height,
    subject: p.subject,
    credit: Object.freeze({
      creator: p.creator,
      licence: p.licence,
      licenceUrl: p.licenceUrl,
      source: p.source,
      attributionRequired: p.attributionRequired,
      owned: false
    })
  });
  cache.set(id, photo);
  return photo;
}
