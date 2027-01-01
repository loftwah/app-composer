import { rotations } from './spin-rotation.mjs';
/** @param {string} city @param {string} suburb */
const guide = (city, suburb) =>
  'https://www.broadsheet.com.au/' + city + '/guides/best-restaurants-' + suburb;
/** @param {string} id @param {string} name @param {string} state @param {string} source @param {string} spots */
function area(id, name, state, source, spots) {
  const venues = spots.split('|').map((item) => {
    const [name, kind] = item.split('/');
    return { name, kind };
  });
  return { id: 'eat-' + id, name, state, source, venues };
}
const areas = [
  area(
    'sunbury',
    'Sunbury',
    'VIC',
    'https://menumap.com.au/vic/sunbury',
    'Classico Pizzaiolo/pizza|Burgerooze/hamburger|100 Degree Momo/soup|Squires Loft/beef|Rice Scoop/soup|Taco Bill/bean|The Yoozh Cafe/coffee|Spontini Pizzeria/pizza',
  ),
  area(
    'torquay',
    'Torquay',
    'VIC',
    'https://www.travelvictoria.com.au/torquay/food/',
    'Bob Sugar/soup|Bomboras/fish|Christo’s Greek Kitchen/salad|Doc Hughes/utensils|Jashn Courtyard/cooking-pot|Ms BKK Torquay Thai Kitchen/soup|Squires Loft/beef|Torquay Hotel/hamburger',
  ),
  area(
    'melbourne',
    'Melbourne CBD',
    'VIC',
    'https://www.broadsheet.com.au/melbourne/guides/best-restaurants-cbd',
    'Flower Drum/soup|Soi 38/soup|Bomba/utensils|Longrain/cooking-pot|Taqueria Sin Nombre/bean|Askal/utensils|Dom’s Social Club/pizza|China Chilli/cooking-pot',
  ),
  area(
    'fitzroy',
    'Fitzroy',
    'VIC',
    guide('melbourne', 'fitzroy'),
    'Belles Hot Chicken/drumstick|Afghan Gallery/cooking-pot|Mukka/cooking-pot|Frankie’s Tortas and Tacos/bean|Añada/utensils|Bontempo/pizza|Poodle Bar & Bistro/utensils|Ichi Ni Nana Izakaya/fish',
  ),
  area(
    'brunswick',
    'Brunswick',
    'VIC',
    guide('melbourne', 'brunswick'),
    'Good Days/soup|Bhang/cooking-pot|A1 Bakery/croissant|Very Good Falafel/sandwich|Juanita Peaches/hamburger|Ollie’s Pizza Parlour/pizza|Tom Phat/soup|Maalu Maalu/cooking-pot',
  ),
  area(
    'richmond',
    'Richmond',
    'VIC',
    guide('melbourne', 'richmond'),
    '1090 Burger/hamburger|New Quarter/soup|Bahari The Hellenic Plate/salad|Future Future/fish|Da Bruno/pizza|Eazy Peazy/utensils|Minamishima/fish|Oster/utensils',
  ),
  area(
    'carlton',
    'Carlton',
    'VIC',
    guide('melbourne', 'carlton'),
    'Capitano/pizza|Lagoon Dining/utensils|Hakata Gensuke/soup|Panda Hot Pot/cooking-pot|Abla’s/salad|Taquito/bean|Di Stasio Pizzeria/pizza|Shinbashi Yakiniku/beef',
  ),
  area(
    'st-kilda',
    'St Kilda',
    'VIC',
    guide('melbourne', 'st-kilda'),
    'Stokehouse/fish|Babu Ji/cooking-pot|Radio Mexico/bean|Fat Jaks/hamburger|Cicciolina/utensils|Mya Tiger/soup|Claypots/fish|Pizza e Birra/pizza',
  ),
  area(
    'perth',
    'Perth CBD',
    'WA',
    'https://www.broadsheet.com.au/perth/guides/restaurants-perth-cbd',
    'Nao Japanese/soup|Petition Kitchen/utensils|Lalla Rookh/pizza|Balthazar/utensils|Wildflower/salad|Post/utensils|Miss Mi/cooking-pot|Sentinel Bar & Grill/beef',
  ),
  area(
    'rockingham',
    'Rockingham',
    'WA',
    'https://www.destinationperth.com.au/blog/post/a-foodies-guide-to-rockingham/',
    'Little Hanoi Restaurant/soup|Betty’s Burgers/hamburger|Latitude 32/fish|Rustico Tapas/utensils|Almunà/cooking-pot|Cheeky Monkey/pizza|Martini & Co/utensils|Eye Scream Cafe/ice-cream-cone',
  ),
  area(
    'fremantle',
    'Fremantle',
    'WA',
    'https://portmill.com.au/eat-drink/',
    'Bread in Common/croissant|Suku/cooking-pot|Xoi Saigon/soup|La Taqueria/bean|Capri Restaurant/utensils|Manuka Woodfire Kitchen/beef|Lions and Tigers/cooking-pot|Emily Taylor/soup',
  ),
  area(
    'northbridge',
    'Northbridge',
    'WA',
    guide('perth', 'northbridge'),
    'No Mafia/utensils|La Cholita/bean|Baan Baan/soup|Aisuru Sushi/fish|Hoodburger/hamburger|Sauma/cooking-pot|Double Rainbow/utensils|Tak Chee House/drumstick',
  ),
  area(
    'sydney',
    'Sydney CBD',
    'NSW',
    guide('sydney', 'sydney-cbd'),
    'Mr Wong/soup|Ragazzi/utensils|Mensho Tokyo/soup|The Gidley/beef|Soul Dining/cooking-pot|Palazzo Salato/utensils|Spice Temple/cooking-pot|Bopp and Tone/utensils',
  ),
  area(
    'newtown',
    'Newtown',
    'NSW',
    guide('sydney', 'newtown'),
    'Bella Brutta/pizza|Gigi Pizzeria/pizza|Rising Sun Workshop/soup|Flying Tong/drumstick|Belly Bao/sandwich|La Favola/utensils|Maiz/bean|Konak Turkish Kitchen/salad',
  ),
  area(
    'surry-hills',
    'Surry Hills',
    'NSW',
    guide('sydney', 'surry-hills'),
    'Firedoor/beef|Pellegrino 2000/utensils|Nour/salad|Gogyo/soup|Sang by Mabasa/cooking-pot|Chin Chin/soup|Porteño/beef|Izakaya Fujiyama/fish',
  ),
  area(
    'essendon',
    'Essendon',
    'VIC',
    'https://menumap.com.au/vic/essendon',
    'Meat Papi/beef|The Cray Seafood & Grill/fish|Mi Gente/bean|Indian Curry Club/cooking-pot|Bodrum/sandwich|The Essendon Hotel/hamburger|Albion 28 Pizza Bar/pizza|Bapuri/soup',
  ),
  area(
    'footscray',
    'Footscray',
    'VIC',
    'https://menumap.com.au/vic/footscray',
    'Queen of Sheba/utensils|The Local Cafe/coffee|Ras Dashen/cooking-pot|Gordon St Bakery/croissant|Viet Tongue/soup|Hail Lilith/utensils|K-Grill Korean BBQ/beef|Bánh Xèo Tay Do/cooking-pot',
  ),
  area(
    'south-yarra',
    'South Yarra',
    'VIC',
    'https://menumap.com.au/vic/south-yarra',
    'Husband/coffee|Rock Pho/soup|Kai Dining/fish|Oltre/utensils|Aoi Tsuki/fish|Cucinetta/pizza|Cosi Bar Ristorante/utensils|Yan Melbourne/beef',
  ),
  area(
    'subiaco',
    'Subiaco',
    'WA',
    'https://menumap.com.au/wa/subiaco',
    'Intuition Wine and Kitchen/utensils|Bar Amelie/salad|Burgers and Biryani/hamburger|Silauto Nepalese Restaurant/cooking-pot|Nippon Fare/soup|Sonny Boy Vietnamese Kitchen/sandwich|Woodpeckers/pizza|Lapa Brazilian Barbecue/beef',
  ),
  area(
    'victoria-park',
    'Victoria Park',
    'WA',
    'https://menumap.com.au/wa/victoria-park',
    'Neho/utensils|Social Manna/coffee|Water Margin Chinese Restaurant/soup|Le Marrakech/cooking-pot|Dapur Van Java/drumstick|Burger Village/hamburger|Chatterbox Indian Kitchen/cooking-pot|Kanpai Yakiniku/beef',
  ),
  area(
    'bondi-beach',
    'Bondi Beach',
    'NSW',
    'https://menumap.com.au/nsw/bondi-beach',
    'Makaveli Bondi/utensils|Dipsy Bondi/salad|Pocket Bondi/coffee|Funky Pies/croissant|Macelleria/beef|Ikaria/salad|Amalfi Bondi Beach/pizza|Bonditony’s Burger Joint/hamburger',
  ),
  area(
    'parramatta',
    'Parramatta',
    'NSW',
    'https://menumap.com.au/nsw/parramatta',
    'Miss Chef Persian Restaurant/utensils|Thalaivaa’s/cooking-pot|Copper Handi/cooking-pot|Little Corea/soup|Kickin’Inn/fish|MISC. Parramatta/utensils|Mikazuki Riverside/soup|Kouzina Greco/salad',
  ),
  area(
    'kwinana',
    'Kwinana',
    'WA',
    'https://menumap.com.au/wa/kwinana-town-centre',
    'Romano’s Pizzeria/pizza|The Kwinana Local Bar and Bistro/hamburger|Charcoal YumYum Chicken/drumstick|Eat at Thai/soup|Sushi Hub/fish|Kwinana Chinese Restaurant/cooking-pot|India Cottage/cooking-pot|Lads Kebab Pizza/pizza',
  ),
  area(
    'baldivis',
    'Baldivis',
    'WA',
    'https://menumap.com.au/wa/baldivis-wa',
    'Catalano & Co/pizza|Café Duo/coffee|Romano’s Pizzeria/pizza|Yai’s Thai Takeaway & Cafe/soup|Brother of Mine/coffee|Bistro129/utensils|Swadesh Indian Restaurant/cooking-pot|Baldivis Square Fish & Chips/fish',
  ),
  area(
    'joondalup',
    'Joondalup',
    'WA',
    'https://menumap.com.au/wa/joondalup',
    'OEC Sushi/fish|Sapori Veri/pizza|Gipsy Boy/coffee|Scents of Siam/cooking-pot|Uptown Pizza/pizza|Musashi/soup|Bad Boy Burgah/hamburger|Chicken Rice Corner/drumstick',
  ),
  area(
    'mandurah',
    'Mandurah',
    'WA',
    'https://menumap.com.au/wa/mandurah',
    'Waterview Eatery/utensils|Piccolino/pizza|Alfresco Indian Cuisine/cooking-pot|Bob Jo/soup|The Cray Seafood and Grill/fish|Boston Burgers/hamburger|Mandurah Steakhouse/beef|Flics Kitchen/utensils',
  ),
];

// Approximate area centres for on-device sorting. These are not venue addresses.
/** @type {Record<string, [postcode: number, latitude: number, longitude: number]>} */
const locations = {
  sunbury: [3429, -37.581, 144.727],
  torquay: [3228, -38.332, 144.325],
  essendon: [3040, -37.75, 144.913],
  rockingham: [6168, -32.282, 115.738],
  baldivis: [6171, -32.332, 115.814],
  kwinana: [6167, -32.245, 115.815],
  melbourne: [3000, -37.815, 144.964],
  footscray: [3011, -37.8, 144.899],
  'south-yarra': [3141, -37.841, 144.993],
  brunswick: [3056, -37.767, 144.96],
  carlton: [3053, -37.8, 144.967],
  fitzroy: [3065, -37.8, 144.979],
  richmond: [3121, -37.82, 145.0],
  'st-kilda': [3182, -37.865, 144.98],
  perth: [6000, -31.952, 115.861],
  fremantle: [6160, -32.055, 115.749],
  northbridge: [6003, -31.947, 115.858],
  subiaco: [6008, -31.948, 115.824],
  'victoria-park': [6100, -31.975, 115.897],
  joondalup: [6027, -31.744, 115.768],
  mandurah: [6210, -32.53, 115.725],
  sydney: [2000, -33.87, 151.207],
  newtown: [2042, -33.898, 151.179],
  'surry-hills': [2010, -33.885, 151.212],
  parramatta: [2150, -33.815, 151.006],
  'bondi-beach': [2026, -33.89, 151.274],
};

// Keep the original quick picks in order. Old shared mixes reference positions.
// Additional lists are independent presets so a dessert link opens on desserts.
// Additional venues checked against MenuMap area directories on 14 December 2026.
// Torquay: holydayhouse.com/guides/{fish-and-chips,ice-cream}-torquay/
// Baldivis: stockland.com.au/shopping-centres/centres/stockland-baldivis/stores
// Kwinana: kwinanamarketplace.com.au/centre-map/
/** @type {Record<string, Record<string, string>>} */
const selections = {
  melbourne: {
    Cafés: 'Three Drops Coffee & Sandwich|Patricia Coffee Brewers|Prologue Cafe',
    Desserts: 'Mondo Gelateria|Encanto Melbourne|Her Little Patisserie',
    'Dine in': 'Flower Drum|Bomba|Longrain|Askal|China Chilli',
  },
  fitzroy: {
    Cafés: 'ARRA Coffee & Wine|2T Cafe|Calēre Coffee|Viet Rose Cafe',
    Desserts: 'L’Arte Della Gelato|Gelato Messina|Twisted Dessert Bar',
    Takeaway: 'Belles Hot Chicken|Hello Harry|Red Sparrow Pizza|Benny’s American Burger',
  },
  brunswick: {
    Cafés: 'The Nicholson Coffee & Eatery|Bertoncello Cafe & Bar|CUMBÉ Tortas & Coffee|HoiAn Corner Café',
    Desserts: 'Luther’s Scoops|Biancolatte Gelateria & Cannoleria|Ovens Street Bakery',
    Takeaway: 'A1 Bakery|Very Good Falafel|Docks Fish and Chips|Sushi Koi|Daje Pizza|Simpsons Burgers',
  },
  richmond: {
    Cafés: 'Riché|Stillman Cafe|Little Bridge Cafe|Warkop|8 Layers Cafe|Cafe Azul',
    Takeaway: 'Cookatoo Kitchen|Hung’s Bakery|Homeslice Pizza|1090 Burger|Warkop',
    'Dine in': 'New Quarter|Bahari The Hellenic Plate|Future Future|Minamishima|Oster|Noir',
  },
  carlton: {
    Cafés: 'Bossa Nova Café|Rathdowne & Reeves Cafe|Tanaka Coffee & Grocer|Plus Coffee & Kitchen',
    Desserts: 'Glo Gelato|Hareruya Pantry|Luna Bakery|Feliz Bakery & Cafe',
    Takeaway: 'Leonardo’s Pizza Palace|Afghan Kebab Carlton|Hareruya Pantry',
  },
  'st-kilda': {
    Cafés: 'Galleon Cafe|Al Naturale Cafe|Indus Specialty Coffee|Capri Cafe|SALIS cafe',
    Takeaway: 'Fat Jaks|Hello Harry|Mizaan Mandi & Kebabs|King of Souvlaki & Pizza',
    'Dine in': 'Stokehouse|Babu Ji|Cicciolina|Mya Tiger|Claypots',
  },
  perth: {
    Cafés: 'Telegram Coffee|Smooth Operator Coffee|Howard’s Groove Coffee|Game City Espresso Bar|Toffee Cafe',
    Takeaway: 'Grand Lane Fish House|Compton Burgers|OMG Coffee & Toastie',
    'Dine in': 'Petition Kitchen|Lalla Rookh|Balthazar|Wildflower|Post|Miss Mi',
  },
  fremantle: {
    Cafés: 'Best Wishes Coffee|Hinata Cafe|Amante & Co Coffee|Moore & Moore Cafe|Phin Cafe',
    Desserts: 'Dolce Venezia|Palace Patisserie',
    Takeaway: 'Haru Sushi n Bento|Sushi with Goons|Xoi Saigon',
  },
  northbridge: {
    Cafés: 'Giant Coffee|Charlie Boy Coffee|20 Twenty Cafe|Formosa Cafe',
    Desserts: 'Chicho Gelato|Tiara Dessert Cafe|Zonts Bakehouse',
    Takeaway: 'Chicken Lab|Bite Burgers and More|RoyAl’s Chicken and Burgers|Hoodburger',
  },
  sydney: {
    Cafés: 'Diggy Doo’s Coffee|Miss Carter Cafe|La Famiglia Cafe|Joe Black Cafe',
    Desserts: 'C9 Chocolate & Gelato Westfield Sydney|Gelatissimo Darling Harbour|BONO Gelato',
    'Dine in': 'Mr Wong|Ragazzi|The Gidley|Soul Dining|Palazzo Salato|Spice Temple',
  },
  newtown: {
    Cafés: 'Campos Coffee|Hollis Park Cafe|Buddha Bowl Cafe|Cafe Martini',
    Desserts: 'Mapo|C9 Chocolate and Gelato|Azuki Bakery|Miss Lilly’s Bakery Café',
    Takeaway: 'Comeco Cafe & Sushi Bar|Pastizzi Cafe|Take Sushi and Ramen Bar|Flying Tong',
  },
  'surry-hills': {
    Cafés: 'Jibbicoffee Roasters|City Edge Cafe|Dad and the Frog Cafe|Innit Cafe and Bar',
    Takeaway: 'Sushi-mori|The Bunsik Burger|Don Giovanni Pizza Bar|Henrietta Charcoal Chicken',
    Desserts: 'Lavie & Belle Bakery|Grano Artisan Bakery',
  },

  sunbury: {
    'Dine in':
      'Squires Loft|Rice Scoop|Taco Bill|100 Degree Momo|Vics Food & Wine|Okami Japanese Restaurant|Jugnu Indian Restaurant|Ball Court Hotel|Itahlia',
    Takeaway:
      'Classico Pizzaiolo|Burgerooze|Spontini Pizzeria|KingFisher Fish and Chips|Sunbury Charcoal Chicken|I Love Banh Mi|Pizza Dezire|The Best Burger Bar|John & Mario’s Pizza|Burger Road',
    Cafés:
      'The Yoozh Cafe|Kyedon|Just Planet Coffee Roastery|Krash & Co|The Spotted Owl|Melba Café|Cafe Adonis|The Court Coffee Bar',
    Desserts: 'Augustus Gelatery|Street Crepes|Ferguson Plarre’s Bakehouse',
    Pizza:
      'Classico Pizzaiolo|Spontini Pizzeria|John & Mario’s Pizza|Pizza Dezire|Victoria’s Pizza ‘N’ Beyond',
    Burgers: 'Burgerooze|The Best Burger Bar|Burger Road|Burger Fiesta',
  },
  torquay: {
    'Dine in':
      'Bob Sugar|Bomboras|Christo’s Greek Kitchen|Doc Hughes|Jashn Courtyard|Squires Loft|Torquay Hotel|Fisho’s',
    Cafés:
      'Sticks and Stones Cafe|The Salty Dog Cafe|Coffee Treat|Mikro Coffee Roasters|Pond Cafe|Ciao Bella Coffee',
    Pizza: 'Town & Country Pizza and Pasta|Sugo Gourmet Pizza Bar|Dough Bros Pizza + Bar',
    Takeaway: 'Fisho’s|Captain’s Catch|Bell Street Fish and Chips',
    Desserts: 'Nordenfine Ice Cream Co|Augustus Gelatery|Dooley’s Premium Ice Cream|Frenchy’s',
  },
  essendon: {
    'Dine in':
      'Meat Papi|The Cray Seafood & Grill|Mi Gente|Indian Curry Club|Bodrum|The Essendon Hotel|Hugo Dining|Squires Loft|Tutti Trattoria|Hakata Japanese Cuisine',
    Takeaway:
      'Albion 28 Pizza Bar|Royal Stacks|Cookhouse Burgers|Two Fat Buns|Khao Hom Thai|Pizza By D’Asporto|Go Sushi',
    Cafés: 'St Rose|Benny & Me|Plot Coffee & Bakery|Assembly Ground|Coffee Joint on Napier|Take 3 Cafe',
    Desserts: 'Augustus Gelatery + Acai|Parisian Baker|PEP Artisan Bakers|Dulce Chico',
  },
  rockingham: {
    'Dine in':
      'Little Hanoi Restaurant|Latitude 32|Rustico Tapas|Almunà|Martini & Co|The Cray Seafood & Grill|L’Italiano|The Knock Restaurant|Chandlers Kitchen',
    Takeaway:
      'Betty’s Burgers|Zeus Street Greek|Mad Mex|Sushi Hub Rockingham Central|Beach Buns|Rockingham Gourmet Pizza|Sushi Cuckoo',
    Cafés:
      'Rowdy’s Cafe|OSTRO Eatery|Isaacs Coffee Shop|Lu Lu’s Cafe|Central Block Coffee|Bean at the Beach|Spill the Beans @ Palm Beach Jetty',
    Desserts: 'Eye Scream Cafe|Jaffelato|San Churro|The Sky Bakery and Patisserie',
  },
  baldivis: {
    'Dine in':
      'Catalano & Co|Café Duo|Brother of Mine|Dôme Café|Bistro129|Swadesh Indian Restaurant|Baldivis Chinese BBQ Restaurant|The Continental European Bar & Bistro',
    Cafés: 'Café Duo|Dôme Café|Brother of Mine|The Little Shed Cafe',
    Takeaway:
      'Soul Origin|Yai’s Thai Takeaway & Cafe|Romano’s Pizzeria|Amazon Fish and Chips|Baldivis Square Fish & Chips|Turbo Sushi|Noodler’s Noodle Bar|Short Order Burger Co',
    Desserts: 'Baskin Robbins|San Churro|Boba Bear|Gelato Bam Bam|Oscar’s Bakery',
  },
  kwinana: {
    'Dine in':
      'The Kwinana Local Bar and Bistro|India Cottage|Kwinana Chinese Restaurant|Eat at Thai|Dôme Café',
    Takeaway:
      'Romano’s Pizzeria|Charcoal YumYum Chicken|Sushi Hub|Lads Kebab Pizza|Nori Sushi Shop|Pastacup|Chicken Treat|Perfect Pizza',
    Desserts: 'The Sky Bakery and Patisserie|Muffin Break|Boba Bear|Wendy’s',
    Cafés: 'Dôme Café|Muzz Buzz|Muffin Break|The Sky Bakery and Patisserie',
  },
  joondalup: {
    Cafés: 'Moments Cafe|Gipsy Boy|Diesel Espresso Bar|Peppermint Green|2 Beans Cafe|Trotters Cafe',
    Desserts: 'Le Papillon Patisserie|Cinnayum|San Churro|Bee Fluffy',
    Takeaway: 'OEC Sushi|Bad Boy Burgah|Turi’s Pizza & Kebabs|Chicken Rice Corner|Uptown Pizza',
  },
  mandurah: {
    Cafés: 'Wood and Stone Café|Coffee Cove|Mataya Eatery|Detour Cafe Dolphin Quay|Tods Cafe',
    Desserts: 'Yo-Chi|Wild Waffle Project|Lily Paris French Café & Pâtisserie|Rubybloombakes',
    Takeaway: 'Sushia|Peles Pizza and Pasta|Boston Burgers|Mandurah Noodle House',
  },
  subiaco: {
    Desserts: 'Louis Boeglin Cafe & Patisserie|Pitcher and Iron|Chez Jean-Claude Patisserie|Layers Bakery',
    Takeaway: 'Nippon Fare|Hello Harry|Burgers and Biryani',
  },
  'victoria-park': {
    Cafés: 'Social Manna|Sonder Coffee|Hop Café|Sixteen Ounces',
    Desserts: 'Sweet Land Dessert|Delicioso Gelato',
    Takeaway: 'Burger Village|Dapur Van Java|Ria Ayam Penyet',
  },
  'bondi-beach': {
    Desserts: 'Anita Gelato|Rivareno Gelato|Ben & Jerry’s',
    Takeaway:
      'Funky Pies|Betty’s Burgers|Daje Pizzeria Romana|Bonditony’s Burger Joint|Henrietta Charcoal Chicken',
  },
  parramatta: {
    'Dine in': 'Lilymu|Kouzina Greco|500 Degrees|MISC. Parramatta|Little Corea|Miss Chef Persian Restaurant',
    Takeaway: 'Betty’s Burgers|Wingboy|The Naked Duck Parramatta Square',
  },
  footscray: {
    Cafés: 'The Local Cafe|Gordon St Bakery|Ollie’s Deli',
    'Dine in': 'Queen of Sheba|Ras Dashen|Viet Tongue|K-Grill Korean BBQ|Small French Bar',
  },
  'south-yarra': {
    Cafés: 'Coffee Geek Brewers|Husband|Warung Coffee|MiddleSouthEast',
    'Dine in': 'Rock Pho|Kai Dining|Cucinetta|Sushi Bar Kakizaki|Cosi Bar Ristorante|Madame Yen',
  },
};
/** @type {Record<string, string>} */
const kinds = {
  Cafés: 'coffee',
  Desserts: 'ice-cream-cone',
  Pizza: 'pizza',
  Burgers: 'hamburger',
  Takeaway: 'sandwich',
};
const priority = Object.keys(locations);
export const dining = areas
  .map((area) => {
    const slug = area.id.slice(4);
    const [postcode, lat, lon] = locations[slug];
    const suffix = [
      'torquay',
      'brunswick',
      'richmond',
      'carlton',
      'perth',
      'northbridge',
      'baldivis',
      'newtown',
    ].includes(slug);
    const region = area.state.toLowerCase();
    const directory =
      'https://menumap.com.au/' +
      region +
      '/' +
      (slug === 'kwinana' ? 'kwinana-town-centre' : slug) +
      (suffix ? '-' + region : '');
    const venues = new Map(area.venues.map((v) => [v.name, v.kind]));
    const menus = [{ id: area.id, label: 'Quick pick', entries: [...venues.keys()] }];
    for (const [label, list] of Object.entries(selections[slug] ?? {})) {
      const entries = list.split('|');
      for (const name of entries) if (!venues.has(name)) venues.set(name, kinds[label] ?? 'utensils');
      menus.push({
        id: area.id + '-' + label.toLowerCase().replace('é', 'e').replace(' ', '-'),
        label,
        entries,
      });
    }
    if (venues.size > area.venues.length)
      menus.push({
        id: area.id + '-all',
        label: 'All listed',
        entries: [...venues.keys()],
      });
    return {
      ...area,
      directory,
      postcode,
      lat,
      lon,
      menus,
      venues: Array.from(venues, ([name, kind]) => ({ name, kind })),
    };
  })
  .sort((a, b) => priority.indexOf(a.id.slice(4)) - priority.indexOf(b.id.slice(4)));
export const diningById = new Map(dining.flatMap((place) => place.menus.map((menu) => [menu.id, place])));
/** @param {{name: string, state: string}} place @param {string} name */
export function diningMap(place, name) {
  return (
    'https://www.google.com/maps/search/?' +
    new URLSearchParams({
      api: '1',
      query: [name, place.name, place.state, 'Australia'].join(', '),
    })
  );
}

const rotationIds = new Set(rotations.flatMap(([, , rows]) => rows.map(([id]) => id)));
export const atlasIds = new Set(['summer-beer','trip-countries','trip-food','trip-landmarks','trip-islands','trip-capitals','trip-wonders','slots']);
/** @param {string} id */
export function packArtwork(id, thumbnail = false) {
  if (atlasIds.has(id)) return '/campaign/spin/atlas/' + id + (thumbnail ? '.webp' : '.jpg');
  if (rotationIds.has(id)) return '/campaign/spin/rotation/' + id + (thumbnail ? '.webp' : '.jpg');
  const place = diningById.get(id);
  const slug = place?.id.slice(4) ?? '';
  const illustrated = [
    'rockingham',
    'baldivis',
    'kwinana',
    'joondalup',
    'mandurah',
    'sunbury',
    'essendon',
    'torquay',
    'footscray',
    'south-yarra',
    'victoria-park',
    'subiaco',
    'bondi-beach',
    'parramatta',
  ];
  let file;
  if (place && id !== place.id) {
    const menu = id.slice(place.id.length + 1);
    file = ['pizza', 'burgers'].includes(menu) ? 'takeaway' : menu;
  } else if (place && illustrated.includes(slug)) file = slug;
  else {
    /** @type {Record<string, string>} */
    const artwork = {
      'fast-food': 'fast-food',
      dinner: 'wide',
      dessert: 'desserts',
      coffee: 'cafes',
      restaurants: 'all',
      takeaway: 'takeaway',
    };
    if (Object.hasOwn(artwork, id)) file = artwork[id];
  }
  if (file) return '/campaign/spin/arcade/' + file + (thumbnail ? '-thumb.webp' : '.jpg');
  return '/spin-brand/packs/' + id + (thumbnail ? '.webp' : '.jpg');
}

/** @param {{latitude: number, longitude: number}} origin @param {{lat: number, lon: number}} destination */
export function distanceKm({ latitude, longitude }, { lat, lon }) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat - latitude) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(latitude * rad) * Math.sin(((lon - longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}
