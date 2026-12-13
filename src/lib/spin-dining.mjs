const guide = (city, suburb) => 'https://www.broadsheet.com.au/' + city + '/guides/best-restaurants-' + suburb;
function area(id, name, state, source, spots) {
  const venues = spots.split('|').map((item) => {
    const [name, kind] = item.split('/');
    return { name, kind };
  });
  return { id: 'eat-' + id, name, state, source, venues };
}
export const dining = [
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
    'Bob Sugar/soup|Bomboras/fish|Christo’s Greek Kitchen/salad|Doc Hughes/utensils|Jashn Courtyard/cooking-pot|Ms BBK Torquay Thai Kitchen/soup|Squires Loft/beef|Torquay Hotel/hamburger',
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
];
export const diningById = new Map(dining.map((place) => [place.id, place]));
export function diningMap(place, name) {
  return (
    'https://www.google.com/maps/search/?' +
    new URLSearchParams({ api: '1', query: [name, place.name, place.state, 'Australia'].join(', ') })
  );
}
