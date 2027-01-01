/** @type {Map<string, Record<string, string>>} */
const questions = new Map();
/** @param {string} ids @param {Record<string, string>} options */
function add(ids, options) {
  for (const id of ids.split(' ')) questions.set(id, { ...questions.get(id), ...options });
}

add('chainsaw-man chainsaw-man-anime', {
  meowy: 'Who would Power trust to look after Meowy?',
  hotel: 'Who finds a way off the eighth floor?',
  toast: 'Who ate Denji’s last slice of toast?',
  chores: 'Who’s actually doing the dishes at Aki’s place?',
  movies: 'Who gets to pick the last film of the marathon?',
  pochita: 'Who would Pochita curl up next to?',
  training: 'Who turns up early for training with Kishibe?',
  report: 'Who has to explain the damage to Public Safety?',
  karaoke: 'Who’s singing KICK BACK at karaoke?',
  manga: 'Who gets a spin-off told from their point of view?',
  lunch: 'Who blew the mission budget on lunch?',
  cosplay: 'Who should I cosplay?',
  roadtrip: 'Who gets the aux cord on a road trip?',
});
add('chainsaw-man', {
  aquarium: 'Who finds the exit at the aquarium?',
  school: 'Who joins the school Devil Hunter Club?',
  date: 'Who plans the worst aquarium date?',
  panel: 'Who goes on the cover of the next volume?',
});
add('chainsaw-man-duos', {
  shift: 'Which pair gets the night shift at Public Safety?',
  diner: 'Which duo walks out of a café without paying?',
  lease: 'Which pair would Aki regret living with?',
  rescue: 'Which pair would I call to find Meowy?',
  cover: 'Which two deserve a buddy comedy?',
  con: 'Which pair should we take to the con?',
});
add('chainsaw-man-devils', {
  contract: 'Which devil offers a deal too good to trust?',
  fear: 'Which devil would get stronger during exam week?',
  office: 'Which devil is hiding in the Public Safety lift?',
  cute: 'Which devil should I turn into a cute sticker?',
  pet: 'Which devil would Denji try to adopt?',
  costume: 'Which devil gets a costume design?',
});
add('chainsaw-man-closet', {
  swap: 'Whose outfit would Power borrow and never return?',
  thrift: 'Who can I style with one op shop find?',
  casual: 'Who needs a day off from the Public Safety uniform?',
  style: 'Who should I dress for a day at the aquarium?',
});
add('madoka-magica', {
  wish: 'Who would find a loophole in Kyubey’s deal?',
  loop: 'Who would notice the time loop first?',
  tea: 'Who’s bringing cake to Mami’s tea party?',
  labyrinth: 'Who would I follow out of a witch’s labyrinth?',
  gem: 'Whose Soul Gem would I make into a charm?',
});
add('nana', {
  rent: 'Who forgot to pay rent on apartment 707?',
  blast: 'Who would sneak me backstage at a BLAST gig?',
  train: 'Who’s in the seat beside me on the train to Tokyo?',
  glass: 'Who broke the strawberry glass?',
  song: 'Who would I write a punk ballad about?',
});
add('the-summer-hikaru-died', {
  voice: 'Who notices something wrong with Hikaru’s voice?',
  summer: 'Who would I cycle home with as the cicadas start up?',
  secret: 'Who would I tell what I saw on the mountain?',
  photo: 'Who’s lurking in every summer photo?',
});
add('evangelion', {
  sync: 'Who would get the strangest sync test result?',
  lift: 'Who breaks the silence in the NERV lift?',
  penpen: 'Who forgot to feed Pen Pen?',
  dinner: 'Who’s on dinner duty at Misato’s?',
  train: 'Who’s waiting on the last train out of Tokyo-3?',
});
add('death-note', {
  kira: 'Who would figure out Kira’s identity first?',
  apple: 'Who left an apple for Ryuk?',
  sweets: 'Who ate the last slice of L’s cake?',
  alibi: 'Who would spot the hole in my alibi?',
  bag: 'Who notices the camera in the crisp packet?',
});
add('alien-stage', {
  encore: 'Who gets an encore on ALIEN STAGE?',
  cover: 'Who should cover My Clematis?',
  garden: 'Who would I rehearse with at Anakt Garden?',
  duet: 'Who gets the other mic in my duet?',
});
add('alien-stage-duos', {
  harmony: 'Which pair should swap vocal parts?',
  encore: 'Which duet deserves a rematch?',
  poster: 'Which duo goes on our concert poster?',
});
add('danganronpa danganronpa-2 danganronpa-v3', {
  trial: 'Who would I trust to lead the class trial?',
  truth: 'Who spots the contradiction in my testimony?',
  bear: 'Who would talk back to Monokuma?',
  talent: 'Who needs a new Ultimate talent?',
  alibi: 'Who would back up my alibi?',
});
add('danganronpa', {
  school: 'Who finds a way out of Hope’s Peak?',
  breakfast: 'Who misses the morning meeting in the dining hall?',
});
add('danganronpa-2', {
  beach: 'Who throws a Jabberwock Island beach party?',
  pet: 'Who’s looking after my virtual pet?',
});
add('danganronpa-v3', {
  piano: 'Who would join Kaede for a piano duet?',
  debate: 'Who takes my side in a Debate Scrum?',
});
add('ddlc', {
  file: 'Who notices a missing game file first?',
  festival: 'Who’s helping me set up the school festival?',
  poem: 'Who would I trade poems with?',
  cupcakes: 'Who sneaks the last cupcake out of the clubroom?',
});
add('project-sekai', {
  sekai: 'Whose SEKAI would I visit first?',
  leader: 'Who leads my next co-op show?',
  card: 'Who gets the next four-star card?',
  cover: 'Who should sing my favourite chart?',
  event: 'Who gets a whole event written about them?',
});
add('project-sekai-units', {
  cover: 'Which unit should swap songs with Nightcord?',
  show: 'Which unit opens the virtual show?',
  card: 'Which unit gets a new costume set?',
});
add('south-park', {
  bus: 'Who gets left at the bus stop?',
  kenny: 'Who actually understood what Kenny said?',
  school: 'Who gets sent to Mr Mackey’s office?',
  episode: 'Who deserves a whole episode to themselves?',
});
add('rick-and-morty', {
  portal: 'Who left the portal gun on the bus?',
  pickle: 'Who would turn themselves into a pickle?',
  smith: 'Who ruins the Smith family dinner?',
  tv: 'Who gets their own Interdimensional Cable show?',
});
add('total-drama-island', {
  dock: 'Who’s walking the Dock of Shame tonight?',
  marshmallow: 'Who gets the last marshmallow?',
  alliance: 'Who would I form a secret alliance with?',
  confessional: 'Who accidentally leaves the confessional mic on?',
  win: 'Who wins the whole season?',
});
add('scott-pilgrim', {
  battle: 'Who wins the battle of the bands?',
  bass: 'Who fills in on bass for Sex Bob-Omb?',
  bread: 'Who has to explain bread to Scott?',
  arcade: 'Who beats my high score at the arcade?',
});
add('vocaloid', {
  duet: 'Who gets the second verse of my duet?',
  producer: 'Who should sing my first original song?',
  outfit: 'Who needs a new outfit for a hologram concert?',
  tuning: 'Whose voice would I tune for a rock cover?',
});
add('newjeans', {
  song: 'Who opens our Super Shy cover?',
  video: 'Whose Ditto look should I recreate?',
  dance: 'Whose part in Hype Boy should I learn?',
  cam: 'Whose fancam should I use to learn Attention?',
});
add('illit', {
  song: 'Who starts our Magnetic dance relay?',
  outfit: 'Whose Lucky Girl Syndrome look should I try?',
  dance: 'Whose part in Cherish should I learn?',
  cam: 'Whose dance practice should I follow today?',
});
add('youtube', {
  collab: 'Who would I film a 24-hour challenge with?',
  edit: 'Whose editing style should I study?',
  archive: 'Whose earliest upload should we watch?',
});
add('youtube-cosplay', {
  build: 'Whose prop build should I try with cardboard?',
  wig: 'Who would I ask to rescue my convention outfit?',
  workshop: 'Whose workshop would I visit for a day?',
});
add('youtube-tech', {
  review: 'Who would I trust to review my setup?',
  intro: 'Whose video intro should I study?',
  guest: 'Who would I invite to explain a new gadget?',
});
add('tech-twitter', {
  thread: 'Whose technical threads should I dive into?',
  talk: 'Whose conference talks should I look up?',
  code: 'Who would I invite to review my side project?',
});
add(
  'madoka-magica nana the-summer-hikaru-died evangelion death-note alien-stage danganronpa danganronpa-2 danganronpa-v3 ddlc project-sekai south-park rick-and-morty total-drama-island scott-pilgrim vocaloid',
  {
    cosplay: 'Who should I cosplay?',
    sketch: 'Who should I sketch in 60 seconds?',
    swap: 'Who would I swap lives with for a day?',
  },
);

add('cosplay', {
  group: 'Which fandom gets a group photo?',
  crossover: 'Which world should my original character visit?',
  booth: 'Which fandom should we build a booth around?',
});
add('cosplay-remix hikaru-scenes', {
  photo: 'Where should we stage the photo shoot?',
  story: 'Where does our short film open?',
  scene: 'Where should the characters meet again?',
});
add('cosplay-pose cosplay-budget', {
  timer: 'What can we pull off in ten minutes?',
  duo: 'What should we try together?',
  video: 'What should we film for the group chat?',
});
add('cosplay-colours madoka-magica-design nana-band kpop-concept vocaloid-remix', {
  poster: 'What should inspire the tour poster?',
  outfit: 'What should we build a stage outfit around?',
  cover: 'What belongs on our album cover?',
});
add('ddlc-poem', {
  secret: 'What secret is hidden in the poem?',
  title: 'What should I title my poem?',
  line: 'What should appear in the last line?',
});
add('scott-pilgrim-band', {
  tour: 'What’s my role on tour?',
  rehearsal: 'What am I in charge of at rehearsal?',
  video: 'What should I do in the music video?',
});
add('kpop', {
  concert: 'Which group headlines our dream festival?',
  marathon: 'Whose music videos should we binge?',
  outfit: 'Which group inspires the dress code?',
});
add('newjeans-dance illit-dance', {
  intro: 'Which song should we guess from the first second?',
  dance: 'Which track gets a double-speed dance?',
  karaoke: 'What should we sing at karaoke?',
});
add('kpop-challenge game-challenge discord', {
  rematch: 'What’s the twist for the rematch?',
  stream: 'What should we try live on Discord?',
  vote: 'What challenge should the whole group judge?',
});
add('cozy-games co-op rhythm-games game two-player party-no-gear play', {
  teach: 'What should I teach a friend to play?',
  night: 'What gets the first round on game night?',
  stream: 'What should we play on stream?',
});
add('movie-night movie-animation movie-mystery tv-night anime-night watch movies', {
  soundtrack: 'What should we pick for the soundtrack alone?',
  poster: 'What should I draw a new poster for?',
  watch: 'What should we watch and review together?',
  pitch: 'What do I have 30 seconds to pitch to my friends?',
});
add('watch-party', {
  pilot: 'How do we start our watch party?',
  rerun: 'How should we pick a rerun?',
  final: 'How do we choose the last episode of the night?',
});
add('music listening-night', {
  drive: 'What’s the plan for a long drive?',
  mix: 'What should inspire our next playlist?',
  headphones: 'What should we try with headphones on?',
});
add('tech-challenge', {
  demo: 'What should I demo at a meetup?',
  hour: 'What can I prototype in an hour?',
  pair: 'What should we build together?',
});
add('restaurants cafes takeaway fast-food-three fast-food', {
  stop: 'Where should we stop on the way home?',
  friends: 'What should we suggest for a group lunch?',
  rate: 'What should we try and rate out of ten?',
});
add('dinner lunch breakfast dessert cuisine vegetarian-takeaway cook pantry-dinner coffee', {
  try: 'What should I try making at home?',
  menu: 'What goes on our weekend menu?',
  review: 'What should we try and rate out of ten?',
});
add('home-or-order', {
  rain: 'What’s the plan if it rains?',
  guests: 'What should we do when friends come over?',
  late: 'What should we do after a long day?',
});
add('weekend-show today exercise weekend hour-outdoors low-cost-day go date learn', {
  friends: 'What should I invite a friend to try?',
  sunday: 'What’s the plan for Sunday morning?',
  photo: 'What should we make a photo diary about?',
});
add('chores', {
  trade: 'Which chore can I swap with someone?',
  timer: 'Which chore should I race the clock on?',
  music: 'What should I finish before this song ends?',
});
add('yes', { again: 'Should we go again?', now: 'Do we start now?', invite: 'Should I invite the group?' });
add('coin', {
  start: 'Which side gets first pick?',
  host: 'Which side hosts next time?',
  win: 'Which side wins the tiebreak?',
});
add('rock-paper-scissors', {
  open: 'What’s my opening move?',
  bluff: 'What should I pretend to throw?',
  tie: 'What breaks the tie?',
});
add('time-block', {
  break: 'How long is our break?',
  focus: 'How long should we focus?',
  timer: 'How long do we get for this challenge?',
});
add('number', {
  rounds: 'How many rounds should we play?',
  score: 'How many points for a win?',
  songs: 'How many songs go on our playlist?',
});
add('first person team', {
  host: 'Who hosts the next round?',
  pick: 'Who gets first pick?',
  judge: 'Who judges the tiebreak?',
});

/** @param {string} id @returns {Record<string, string>} */
export function packQuestions(id) {
  if (['trip-landmarks','trip-wonders','trip-countries','trip-islands','trip-food','trip-capitals'].includes(id)) return {
    photo: 'What belongs on the front of our postcard?',
    wishlist: 'What goes on our travel wishlist?',
    research: 'Which place should we look up together?',
    video: 'Where should we take a virtual tour?',
  };
  if (id?.startsWith('trip-'))
    return {
      weekend: 'Where should we spend a long weekend?',
      camera: 'Where should we go for a photo walk?',
      foodtour: 'Where should we go on a food tour?',
      postcard: 'Where should I send a postcard from?',
      dream: 'Where would we go with a free ticket?',
    };
  if (id?.startsWith('eat-'))
    return {
      meetup: 'Where should we meet for a catch-up?',
      birthday: 'Where should we celebrate a birthday?',
      review: 'Which place should we review together?',
      visitors: 'Where should we take friends from out of town?',
    };
  return questions.get(id) ?? {};
}

add('comfort-tv sitcoms out-of-context', {
  dinner: 'Which show goes on while we eat?',
  pilot: 'Which pilot should we revisit?',
  quote: 'Which show can we quote without looking?',
});
add('tech-films cult-comedy midnight-films animation-night page-to-screen statham final-destination', {
  trailer: 'Which trailer do we watch first?',
  double: 'What opens our double feature?',
  club: 'Which one should we pitch for movie night?',
});
add('comedy-clips channel-surf', {
  short: 'Who gets five minutes to make us laugh?',
  swap: 'Whose clip should I send to a friend?',
  queue: 'Who goes next in the queue?',
});
add('electro rap-rotation pop-crossing album-pick', {
  deep: 'Whose least familiar track should I try?',
  live: 'Who should we look up playing live?',
  swap: 'Whose songs do we each pick one of?',
});
add('aux-cord malo', {
  replay: 'Which track gets an instant replay?',
  end: 'Which track closes the playlist?',
  share: 'Which song should I play for a friend?',
});
add('beat-starter bass-lines study-sounds', {
  headphones: 'What should I listen to on the train?',
  layers: 'What should I use as a production reference?',
  change: 'What should I try for a change of pace?',
});
add('quakeworld', {
  warmup: 'Which map gets the warm-up round?',
  decider: 'Which map settles the tie?',
  memory: 'Which map could I draw from memory?',
});
add('retro-games multiplayer roblox', {
  show: 'What should I introduce a friend to?',
  stream: 'Which game should we watch someone play?',
  revisit: 'What should we give another go?',
});
add('score-attack', {
  final: 'What’s the rule for the final round?',
  swap: 'What should we try when we swap players?',
  weekly: 'What’s our challenge for the week?',
});
add('arcade-build', {
  controls: 'What could I make with just two buttons?',
  jam: 'What’s the theme for our game jam?',
  paper: 'What should we prototype on paper?',
});
add('anime-club fan-night', {
  art: 'What should inspire our next drawing?',
  costume: 'What should our group cosplay be based on?',
  theme: 'What’s the theme for our next watch party?',
});
add('sketchbook', {
  timer: 'Who gets a one-minute portrait?',
  style: 'Who should we draw in each other’s style?',
  outfit: 'Who needs a new outfit?',
});
add('con-day japan-day together', {
  first: 'What should we try first?',
  backup: 'What’s our backup plan?',
  vote: 'What should I suggest to the group?',
});
add('sing-along', {
  duet: 'What should we sing as a duet?',
  opener: 'What opens karaoke night?',
  encore: 'What’s our last song?',
});
add('rabbit-hole', {
  lunch: 'What should I watch over lunch?',
  swap: 'What should we each find a video about?',
  long: 'What deserves a full documentary?',
});
add('bookshelf', {
  travel: 'What should I take on the train?',
  club: 'Which book should I pitch to the book club?',
  sample: 'Which first chapter should I try?',
});

add('summer-beer', {
  summer: 'Which beer suits a summer afternoon?',
  match: 'Which beer should we pair with fish and chips?',
  list: 'Which beer belongs on our summer shortlist?',
});
