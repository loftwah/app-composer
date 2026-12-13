// IDs and choice order are part of the link format. Give a changed lineup a new ID.
/** @type {Array<[string, string, Array<[string, string, string, string[]]>]>} */
export const rotations = [
  ['rewatch', 'Movies & comfort TV', [
    ['comfort-tv', 'Comfort TV', 'What can we put on halfway through?', [
      'American Dad!', 'Bob’s Burgers', 'Futurama', 'Rick and Morty', 'Seinfeld', 'The Simpsons', 'South Park', 'Archer',
    ]],
    ['sitcoms', 'One more episode', 'Which show gets another episode?', [
      'Brooklyn Nine-Nine', 'Seinfeld', 'BoJack Horseman', 'Silicon Valley', 'Rick and Morty', 'Futurama',
    ]],
    ['cult-comedy', 'Cult comedies', 'Which comedy are we quoting tomorrow?', [
      'Clerks II', 'Clerks III', 'EuroTrip', 'Anchorman', 'Jay and Silent Bob Strike Back', 'Spy', 'Scary Movie', 'A Night at the Roxbury',
    ]],
    ['tech-films', 'Tech on film', 'What are we watching after the build finishes?', [
      'The Matrix', 'Hackers', 'The Social Network', 'BlackBerry', 'The Founder',
    ]],
    ['statham', 'Jason Statham night', 'Cars, sharks or a ticking clock?', [
      'The Transporter', 'Crank', 'Crank: High Voltage', 'The Meg', 'Meg 2: The Trench',
    ]],
    ['final-destination', 'Final Destination', 'Which Final Destination are we watching?', [
      'Final Destination', 'Final Destination 2', 'Final Destination 3', 'The Final Destination', 'Final Destination 5', 'Final Destination Bloodlines',
    ]],
    ['midnight-films', 'Midnight movies', 'Which movie are we staying up for?', [
      'Blood In Blood Out', 'The Warriors', 'The Matrix', 'The Transporter', 'Final Destination 2', 'Crank', 'Hackers',
    ]],
    ['animation-night', 'Animation night', 'Which animated film should we watch?', [
      'Coraline', 'Lilo & Stitch', 'The Emperor’s New Groove', 'Mulan', 'Big Hero 6', 'Treasure Planet', 'The Nightmare Before Christmas',
    ]],
    ['page-to-screen', 'Comics on screen', 'Which adaptation goes on tonight?', [
      'Scott Pilgrim vs. the World', 'Scott Pilgrim Takes Off', 'Chainsaw Man – The Movie: Reze Arc', 'Death Note', 'Sailor Moon', 'Dragon Ball Z',
    ]],
    ['comedy-clips', 'Comedy clips', 'Who should we find a funny clip of?', [
      'Kevin Smith', 'Jason Mewes', 'Melissa McCarthy', 'Will Ferrell', 'Charlie Murphy', 'Dave Chappelle',
    ]],
    ['out-of-context', 'Out of context', 'What should we watch a clip from?', [
      'Chappelle’s Show', 'Comedians in Cars Getting Coffee', 'Top Gear', 'Kitchen Nightmares', 'Brooklyn Nine-Nine', 'The Simpsons', 'Total Drama Island',
    ]],
  ]],
  ['listen', 'Music & playlists', [
    ['electro', 'Electronic rotation', 'Who gets the first track?', [
      'Pendulum', 'Justice', 'deadmau5', 'Metrik', 'OVERWERK', 'MALO', 'Boys Noize', 'MSTRKRFT', 'Digitalism', 'The Bloody Beetroots', 'Crookers',
    ]],
    ['bass-lines', 'Bass after dark', 'What should the next mix sound like?', [
      'Drum and bass', 'Future garage', 'Witch house', 'Phonk', 'House', 'Techno', 'Progressive house', 'Dark electro', 'Cinematic electronic', 'French electro',
    ]],
    ['rap-rotation', 'Hip-hop rotation', 'Who should we put on next?', [
      'Dr. Dre', 'Eminem', 'D12', '2Pac', 'KRS-One', 'Onyx', 'Sadat X', 'Lords of the Underground', 'Run the Jewels', 'Desiigner', 'Chris Webby',
    ]],
    ['beat-starter', 'Beat starter', 'What kind of beat am I making?', [
      'Boom bap', 'Golden-era hip-hop', 'Underground hip-hop', 'West Coast hip-hop', 'Gangsta rap', 'Trap', 'Instrumental hip-hop', 'Lo-fi', 'Drum and bass', 'French electro',
    ]],
    ['malo', 'MALO tracks', 'Which MALO track starts the drive?', [
      'March of Progress', 'Mimo’s Theme', 'Old Soul', 'Suffermore', 'Midnight Child',
    ]],
    ['album-pick', 'Album roulette', 'Whose album should we play right through?', [
      'Alabama Shakes', 'Band of Horses', 'Glass Animals', 'JJ Grey & Mofro', 'Radiohead', 'Nirvana', 'Foo Fighters', 'Florence + the Machine', 'The Beatles', 'Queen', 'Sia', 'Taylor Swift', 'Dixon Dallas', '311', 'Mitski',
    ]],
    ['aux-cord', 'Road trip mixtape', 'What’s the first song out of the driveway?', [
      'Awaken The Heart', 'Panda · Desiigner', 'Sound & Color · Alabama Shakes', 'Gooey · Glass Animals', 'High and Dry · Radiohead', 'Everlong · Foo Fighters', 'Blackbird · The Beatles', 'Under Pressure · Queen & David Bowie', 'Chandelier · Sia', 'To Build a Home · The Cinematic Orchestra', 'Love Song · 311', 'Scotty Doesn’t Know · Lustra', 'Childish War · Giga', 'Midnight Child · MALO',
    ]],
    ['pop-crossing', 'Pop crossover', 'Who gets the next song?', [
      'Hatsune Miku', 'ILLIT', 'Mitski', 'MALICE MIZER', 'Wonderlands × Showtime', 'Kagamine Rin & Len', 'Sia', 'Taylor Swift',
    ]],
    ['study-sounds', 'Study sounds', 'What goes in the headphones while I work?', [
      'Lofi Girl', 'Chillhop Music', 'Ramin Djawadi', 'The Cinematic Orchestra', '8-Bit Misfits', 'Instrumental hip-hop', 'Orchestral soundtracks', 'Future garage',
    ]],
  ]],
  ['arcade', 'Arcade & multiplayer', [
    ['quakeworld', 'QuakeWorld Team Fortress', 'Which map is up next?', [
      '2fort4', '2fort5r', '2fort', 'Well', 'Rock', 'Canalzon', 'Blitzkrieg2', 'Mbases', 'Bam4', '32smooth', 'Aztec1', 'Border', 'Hunted', 'Spaz4',
    ]],
    ['retro-games', 'Retro game night', 'What are we firing up tonight?', [
      'QuakeWorld Team Fortress', 'Quake', 'Super Smash TV', 'Sid Meier’s Pirates!', 'Fishing Diary', 'Bubble shooter', 'Phase 10',
    ]],
    ['multiplayer', 'Multiplayer night', 'What should the group play?', [
      'Rocket League', 'Fortnite', 'Roblox', 'Phase 10', 'QuakeWorld Team Fortress', 'Super Smash TV', 'Mario Kart', 'Jackbox',
    ]],
    ['roblox', 'Roblox night', 'Which Roblox game do we jump into?', [
      'Bee Swarm Simulator', 'Mall Tycoon', 'Strongman Simulator', 'Work at a Pizza Place', 'Natural Disaster Survival', 'Theme Park Tycoon 2',
    ]],
    ['score-attack', 'High score challenge', 'How are we playing the next round?', [
      'One life each', 'Swap every minute', 'Beat yesterday’s score', 'Three tries each', 'Pass the pad on a miss', 'Five-minute sprint', 'Lowest score picks next',
    ]],
    ['arcade-build', 'Arcade prototype', 'What should I build this weekend?', [
      'Twin-stick shooter', 'One-button platformer', 'Bubble shooter', 'Two-player fighting game', 'Fishing arcade', 'Mall tycoon', 'Card game', 'Rhythm game', 'Life simulation',
    ]],
  ]],
  ['club', 'Anime & creative nights', [
    ['anime-club', 'Anime club', 'Which anime gets a first episode?', [
      'Chainsaw Man', 'Puella Magi Madoka Magica', 'Nana', 'Neon Genesis Evangelion', 'Death Note', 'The Summer Hikaru Died', 'Danganronpa', 'Sailor Moon', 'Dragon Ball Z', 'Wistoria: Wand and Sword', 'That Time I Got Reincarnated as a Slime',
    ]],
    ['fan-night', 'Fandom night', 'Which world are we diving into?', [
      'Alien Stage', 'Project SEKAI', 'Danganronpa', 'Doki Doki Literature Club', 'Tomodachi Life', 'Wonderlands × Showtime', 'Vocaloid', 'Scott Pilgrim', 'Total Drama Island',
    ]],
    ['sketchbook', 'Sketchbook roulette', 'Who should I draw from memory?', [
      'Monokuma', 'Hatsune Miku', 'Gucci Morty', 'Coraline', 'Scott Pilgrim', 'Sailor Moon', 'Power', 'L', 'Kagamine Rin', 'Nana Osaki',
    ]],
    ['con-day', 'Convention day', 'What should we do before the next panel?', [
      'Browse artist alley', 'Trade cosplay photos', 'Find a new zine', 'Look for a keychain', 'Take a quiet break', 'Try a rhythm game', 'Sketch a costume detail',
    ]],
    ['japan-day', 'Japan in Melbourne', 'What should we plan for a day in Melbourne?', [
      'Anime shop crawl', 'Japanese drumming class', 'Manga book hunt', 'Japanese language exchange', 'Karaoke', 'Japanese snack tasting', 'Cosplay photo walk',
    ]],
    ['sing-along', 'Karaoke styles', 'What should we sing next?', [
      'Vocaloid', 'K-pop', 'Visual kei', 'J-pop', 'Anime opening', 'Disney duet', 'Alternative rock', 'Project SEKAI cover',
    ]],
    ['together', 'Two of us', 'What should we do together tonight?', [
      'Draw each other in 60 seconds', 'Swap favourite music videos', 'Chase a retro high score', 'Watch a Disney film', 'Sing a Vocaloid duet', 'Make a meme', 'Pick an anime pilot', 'Plan a road trip',
    ]],
  ]],
  ['rabbit-holes', 'YouTube & reading', [
    ['channel-surf', 'YouTube shuffle', 'Which channel should we check out?', [
      'ThePrimeagen', 'Fireship', 'Adam Koots', 'Flamingo', 'Laughability', 'Adult Swim', 'Chillhop Music', 'Lofi Girl', 'Code Pioneers', '2Pac', '2nd Generation Wu',
    ]],
    ['rabbit-hole', 'YouTube rabbit holes', 'What do I feel like watching?', [
      'Programming', 'AI developments', 'Stand-up comedy', 'Rocket League esports', 'Music production', 'Retro computing', 'Internet history', 'Cybersecurity stories', 'Political commentary', 'Unusual documentaries', 'Celebrity interviews', 'Internet culture', 'Engineering demos', 'Roblox creators', 'TikTok compilations', 'Vocaloid covers', 'Anime essays', 'Project SEKAI charts',
    ]],
    ['bookshelf', 'Bookshelf', 'Which book should I open tonight?', [
      'Ghost in the Wires', 'The Art of War', 'The 48 Laws of Power', 'The Hitchhiker’s Guide to the Galaxy', 'The Rose That Grew from Concrete', 'Long Walk to Freedom', 'Think and Grow Rich', 'Secrets of the Autistic Millionaire', 'Zero Day',
    ]],
  ]],
];
