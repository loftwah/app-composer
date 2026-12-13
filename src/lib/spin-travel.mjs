function route(slug, label, question, area, stops) {
  const places = stops.split('|').map((entry) => {
    const [name, start, icon] = entry.split('/');
    return { name, start, icon, destination: [start, name, area].filter(Boolean).join(', ') };
  });
  return { id: 'trip-' + slug, label, question, area, places };
}
export const trips = [
  route(
    'melbourne',
    'Melbourne day trips',
    'Where should we go for a day out?',
    'VIC, Australia',
    'Ballarat/Sovereign Hill/landmark|Bendigo/Bendigo Art Gallery/palette|Phillip Island/Penguin Parade/bird|Daylesford/Lake Daylesford/waves|Healesville/Healesville Sanctuary/paw-print|Mornington/Mornington Pier/anchor|Geelong/Eastern Beach/umbrella|Belgrave/Puffing Billy Railway/train-front',
  ),
  route(
    'sunbury',
    'Around Sunbury',
    'Where should we explore near Sunbury?',
    'VIC, Australia',
    'Sunbury/Emu Bottom Wetlands/trees|Woodend/Woodend Children’s Park/tree-pine|Macedon/Hanging Rock Reserve/mountain|Kyneton/Piper Street/coffee|Gisborne/Gisborne Botanic Gardens/flower|Trentham/Trentham Falls/waves|Castlemaine/Castlemaine Art Museum/palette|Mount Macedon/Mount Macedon Memorial Cross/landmark',
  ),
  route(
    'surf-coast',
    'Surf Coast road trip',
    'Where should we stop along the coast?',
    'VIC, Australia',
    'Torquay/Australian National Surfing Museum/waves|Bells Beach/Bells Beach Lookout/binoculars|Anglesea/Anglesea Riverbank/trees|Aireys Inlet/Split Point Lighthouse/sun|Lorne/Teddy’s Lookout/mountain|Apollo Bay/Apollo Bay Harbour/anchor|Kennett River/Grey River Road/paw-print|Wye River/Wye River Beach/umbrella',
  ),
  route(
    'perth',
    'Perth day trips',
    'Where should we head from Perth?',
    'WA, Australia',
    'Fremantle/Fremantle Markets/shopping-basket|Rockingham/Rockingham Beach/umbrella|Mandurah/Mandurah Eastern Foreshore/waves|York/York Motor Museum/car|Kalamunda/Kalamunda History Village/landmark|Cottesloe/Cottesloe Beach/sun|Guildford/Guildford Heritage Walk Trails/footprints|Yanchep/Yanchep National Park/trees',
  ),
  route(
    'sydney',
    'Sydney escapes',
    'Where should we escape to this weekend?',
    'NSW, Australia',
    'Manly/Manly Wharf/anchor|Palm Beach/Barrenjoey Lighthouse/sun|Katoomba/Echo Point Lookout/mountain|Kiama/Kiama Blowhole/waves|Wollongong/Wollongong Botanic Garden/flower|Leura/Leura Mall/coffee|Cronulla/Cronulla Beach/umbrella|Parramatta/Parramatta Park/trees',
  ),
  route(
    'australia',
    'Australia bucket list',
    'Which Australian trip should we plan?',
    'Australia',
    'Hobart/Salamanca Place/anchor|Darwin/Mindil Beach/sun|Cairns/Cairns Esplanade/waves|Adelaide/Adelaide Central Market/shopping-basket|Canberra/National Gallery of Australia/palette|Brisbane/South Bank Parklands/trees|Broome/Cable Beach/umbrella|Alice Springs/Olive Pink Botanic Garden/flower',
  ),
  route(
    'japan',
    'Japan by rail',
    'Which Japanese city should we explore?',
    'Japan',
    'Tokyo/Akihabara Station/train-front|Kyoto/Fushimi Inari Taisha/landmark|Osaka/Dotonbori/soup|Nara/Nara Park/paw-print|Hiroshima/Peace Memorial Park/trees|Kanazawa/Kenroku-en/flower|Sapporo/Odori Park/snowflake|Fukuoka/Canal City Hakata/shopping-basket',
  ),
  route(
    'korea',
    'South Korea',
    'Where should we start our Korea itinerary?',
    'South Korea',
    'Seoul/Hongdae Street/mic|Busan/Haeundae Beach/umbrella|Jeonju/Jeonju Hanok Village/landmark|Incheon/Songdo Central Park/trees|Gyeongju/Donggung Palace and Wolji Pond/moon|Daegu/Seomun Market/shopping-basket|Suwon/Hwaseong Fortress/castle|Jeju City/Dongmun Market/soup',
  ),
  route(
    'asia',
    'Asian food trip',
    'Where should we go for street food?',
    '',
    'Singapore/Maxwell Food Centre/soup|Bangkok/Yaowarat Road/cooking-pot|Taipei/Raohe Street Night Market/moon|George Town/Chulia Street Penang/utensils|Hanoi/Old Quarter/coffee|Hong Kong/Temple Street Night Market/shopping-basket|Seoul/Gwangjang Market/drumstick|Osaka/Kuromon Market/fish',
  ),
  route(
    'europe',
    'Europe by train',
    'Which European city is next?',
    '',
    'Paris/Musée d’Orsay France/palette|Rome/Colosseum Italy/landmark|Prague/Charles Bridge Czechia/castle|Vienna/Naschmarkt Austria/coffee|Barcelona/Park Güell Spain/trees|Berlin/East Side Gallery Germany/camera|Amsterdam/Rijksmuseum Netherlands/bike|Lisbon/Praça do Comércio Portugal/sun',
  ),
  route(
    'nz',
    'New Zealand',
    'Which New Zealand stop should we add?',
    'New Zealand',
    'Auckland/Mount Eden/mountain|Rotorua/Government Gardens/flower|Wellington/Te Papa/landmark|Christchurch/Christchurch Botanic Gardens/trees|Queenstown/Queenstown Gardens/snowflake|Dunedin/Dunedin Railway Station/train-front|Napier/Marine Parade/waves|Nelson/Tahunanui Beach/umbrella',
  ),
  route(
    'world',
    'Dream cities',
    'Where would we go with a free ticket?',
    '',
    'Vancouver/Stanley Park Canada/trees|New York/Grand Central Terminal USA/train-front|London/Tower Bridge UK/landmark|Cape Town/Table Mountain South Africa/mountain|Mexico City/Palacio de Bellas Artes Mexico/palette|Buenos Aires/Plaza de Mayo Argentina/camera|Istanbul/Galata Tower Türkiye/castle|Honolulu/Waikiki Beach Hawaii/umbrella',
  ),
];
export const travelById = new Map(trips.map((trip) => [trip.id, trip]));
export function destinationLinks(id, name) {
  const trip = travelById.get(id);
  if (!trip || !name) return null;
  const place = trip.places.find((p) => p.name === name);
  const destination = place?.destination ?? name;
  return {
    start: place?.start ?? name,
    map: 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: destination }),
    directions: 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', destination }),
  };
}
