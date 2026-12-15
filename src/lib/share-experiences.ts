import { questions as loreCards } from "./workshop-questions.ts";

export const experiences = {
  "pick-a-door": {
    title: "Pick a Door",
    description: "Three entrances. Ten endings. One very questionable building.",
    slug: "pick-door",
    imageDescription: "Three strange doors down a violet corridor.",
    theme: "cinema",
  },
  "top-nine": {
    title: "Your Top Nine",
    description: "Give nine things you love their own exhibition.",
    slug: "top-nine",
    imageDescription: "Nine exhibits in a violet museum.",
    theme: "museum",
  },
  "tech-bingo": {
    title: "Tech Hot-Take Bingo",
    description: "Mark the things you’ve heard. Bring receipts when you get five in a row.",
    slug: "hot-take-bingo",
    imageDescription: "A red and black punk print full of familiar tech arguments.",
    theme: "gig",
  },
  "this-or-that": {
    title: "This or That",
    description: "Five friendly either-ors about how you make things. Pick a side, undo if you change your mind.",
    // The stage reuses the owned Internet Workshop “million-question” billboard,
    // itself a maker’s either-or; see public/campaign/internet-workshop-20261122/provenance.json.
    slug: "million-question",
    imageDescription: "A vivid game-show billboard: a tired maker at a lit desk chooses between a red card reading a year of free time and one reading a million dollars.",
    theme: "billboard",
  },
  "twenty-one-questions": {
    title: "21 Questions",
    description: "Twenty-one questions about your life online. Choose which answers go on your cards.",
    // The stage reuses the owned Internet Workshop “internet-specimen” slide, a
    // museum label for a creature of the internet; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "internet-specimen",
    imageDescription: "An amber museum slide holding a small white owl with keyboard-pattern feathers, labelled Internet Specimen.",
    theme: "museum",
  },
  "developer-type": {
    title: "Developer Type Quiz",
    description: "Eight small situations about how you work on a project. Find your type and learn about a service that fits.",
    // The stage reuses the owned Internet Workshop “which-cloudflare”
    // collectible card; see public/campaign/internet-workshop-20261122/provenance.json.
    slug: "which-cloudflare",
    imageDescription: "An antique silver etching of an orbital library on a midnight-blue collectible card.",
    theme: "museum",
  },
  "language-type": {
    title: "Language Type Quiz",
    description: "Eight ordinary project moments about how you like to make things. Find your type and meet a language that fits.",
    // The stage reuses the owned Internet Workshop “what-build” exhibition
    // poster; see public/campaign/internet-workshop-20261122/provenance.json.
    slug: "what-build",
    imageDescription: "A vast canyon of impossible small working inventions under huge type reading “What would you build?”.",
    theme: "exhibition",
  },
  "tier-list": {
    title: "Tier List",
    description: "Sort a short list of things into four rows of your own keeping. The board starts empty and stays in this browser.",
    // The stage reuses the owned Internet Workshop “tier-list” press sheet; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "tier-list",
    imageDescription: "An engraved wine-red poster of four stern judges studying a rubber duck beside a tall ranking scale.",
    theme: "sorting",
  },
  "one-must-go": {
    title: "One Must Go",
    description: "Eliminate one of four choices, or pass the phone and compare picks. Your round stays in this tab.",
    // The stage reuses the owned Internet Workshop “one-must-go” poster and its
    // Music · Games · Code · The Web round; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "one-must-go",
    imageDescription: "A noir-orange awards stage where four spotlit objects — a dial-up modem, a music player, a code editor and a game console — stand under the words “One must go.” and “Music · Games · Code · The Web”.",
    theme: "noir",
  },
  "wrong-answers": {
    title: "Wrong Answers Only",
    description: "Give a deliberately wrong answer to a workshop question. Answers stay in this tab.",
    // The stage reuses the owned Internet Workshop “wrong-answers” textbook
    // cover and its saffron blueprint direction; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "wrong-answers",
    imageDescription: "A vintage textbook cover holds a serious diagram of tiny chairs and a kettle inside a database cabinet, stamped “Wrong Answers Only”.",
    theme: "textbook",
  },
  "hot-take-factory": {
    title: "Hot Take Factory",
    description: "Choose a prompt, write your take and stamp a share card. Opinions stay in this tab.",
    // The stage reuses the owned Internet Workshop stamping-machine poster;
    // see public/campaign/internet-workshop-20261122/provenance.json.
    slug: "hot-takes",
    imageDescription: "An industrial stamping machine prints a hot take about meetings and README files.",
    theme: "factory",
  },
  "red-flag-court": {
    title: "Red Flag Court",
    description: "Call eleven small computer habits green or red, one case at a time. Your verdicts stay in this tab.",
    // The stage reuses the owned Internet Workshop “red-flag-court” tabloid
    // courtroom poster and its 47-tabs case; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "red-flag-court",
    imageDescription: "A lurid tabloid courtroom judge in glasses stamps a stack of red and green case files beside the words “47 browser tabs”.",
    theme: "tabloid",
  },
  "tech-tournament": {
    title: "Internet World Cup",
    description: "Pick winners across seven matches and download your champion card.",
    // The stage reuses the owned Internet Workshop “tech-tournament” poster and
    // its Terminal versus GUI opening match; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "tech-tournament",
    imageDescription: "A screenprinted tournament bracket: a trophy shaped from two mirrored cable connectors stands between Terminal and GUI under the words “Internet World Cup”.",
    theme: "tournament",
  },
  "cursed-choices": {
    title: "Cursed Choices",
    description: "Eleven either-or curses. Pick a side, meet its consequence, and keep the card. Choices stay in this tab.",
    // The stage reuses the owned Internet Workshop “cursed-choices” split
    // poster and its library-versus-modems dilemma; see
    // public/campaign/internet-workshop-20261122/provenance.json.
    slug: "cursed-choices",
    imageDescription: "A split game-show poster sets a green library against a wall of magenta modems under marquee lights.",
    theme: "gameshow",
  },
} as const;

export type ExperienceId = keyof typeof experiences;
export const experiencePath = (id: ExperienceId) => `/share/experiences/${id}`;
export const experienceArt = (id: ExperienceId) =>
  `/campaign/internet-workshop-20261122/${experiences[id].slug}-v1.jpg`;
export const experienceOg = (id: ExperienceId) =>
  // These posters are already the 1200 × 630 artwork used for their social
  // cards; no additional file is introduced.
  id === "tier-list" || id === "one-must-go" || id === "wrong-answers" || id === "hot-take-factory" || id === "tech-tournament" || id === "cursed-choices"
    ? `/campaign/internet-workshop-20261122/${experiences[id].slug}-v1.jpg`
    : `/campaign/internet-workshop-20261122/${experiences[id].slug}-og-v1.jpg`;

export const doorRooms = [
  ["The Patch Room", "A workshop that only opens for unfinished business."],
  ["The Department of Tabs", "A perfectly ordinary office with 4,096 open windows."],
  ["The Unlisted Garden", "The Internet’s smallest community has planted a new page."],
] as const;

export const doorChoices = [
  ["Repair the prototype", "Pull the orange lever", "Read the logbook"],
  ["Close all the tabs", "Inspect the last tab", "Follow the printer", "Try the lift"],
  ["Open the seed packet", "Take the paper map", "Leave a tool behind"],
] as const;

export const doorEndings = [
  ["The Do-Over", "The prototype works after one tiny change. Somebody left excellent notes. You write one of your own."],
  ["The Maintenance Disco", "The lights go out. The backup comes on with a bass line. Apparently the UPS has a resident DJ."],
  ["The Footnote", "The first maintainer signed this log in 1998. The last entry reads: someone will be glad you wrote this down."],
  ["The Quiet Desktop", "You close every window. A final alert thanks you for freeing 47 tabs from their contractual obligations."],
  ["The Forever Bookmark", "The last tab opens a hand-built directory. One link still works. It points to a tiny app that solves your whole afternoon."],
  ["The Receipt Goblin", "The printer produces one page: what shipped, when, and who can turn it off. It asks you to frame it."],
  ["The Waiting Room", "The lift will arrive right after the build. You meet three excellent friends and start a project together."],
  ["The Public Patch", "Each seed grows a tool anyone can use. The packet says to keep a few seeds for the next person."],
  ["The Small Web", "The map leads to a bench where people leave links to things they actually made. There’s room for one more."],
  ["The Borrowed Spanner", "Someone takes the tool, fixes the gate and leaves it sharper than before. The garden gains a new entrance."],
] as const;

export const mossWorkshopDoorEndings = [
  ["The Scoped Repair", "You keep the tenant name beside each event ID. Fern's repeat stays out and Moss gets its click back."],
  ["The Dashboard Is Fine", "The light turns green. The total still says two. Moss asks you to show its tray."],
  ["Four Entries", "The logbook shows Fern A, Fern A, Fern B and Moss A. Only the second line repeats a delivery."],
  ["The Evidence Is Gone", "You close every tab, including the only open replay. The total survives. Its explanation doesn't."],
  ["A Missing Click", "The last tab shows Moss A arrived fourth. The chart can tell you only that somebody lost one."],
  ["A Receipt with Names", "The printer labels the receipts Fern and Moss. Now the two deliveries called A can sit side by side."],
  ["The Fifth Delivery", "You wait for one more Moss delivery. The forecast says it should count if it has a new ID."],
  ["Two Rows of Seeds", "You plant the A seeds in separate rows. Fern and Moss each get one seedling."],
  ["The Map with Arrows", "You mark each delivery on the map in order. The missing click turns up beside the fourth arrow."],
  ["The Spare Tray", "You leave the editable model behind. The next group adds a delivery and checks the count for itself."],
] as const;

export const exhibitionPrompts = [
  "Nine games that made me", "My internet hall of fame", "Nine albums I took everywhere",
  "Tools I keep coming back to", "Favourite places on the small web", "Films I still think about",
  "Nine things I learned the hard way", "Books I wish I could reread for the first time",
  "Favourite pieces of hardware", "Nine projects I’m glad exist",
] as const;

export const developerBingo = [
  "Just rewrite it", "Clear your cache", "We need a queue", "It’s DNS", "Works on my machine",
  "Have you tried rolling back?", "Put it behind a flag", "One quick refactor", "Who owns this?", "Ship it Friday",
  "PR is ready", "Rebase again", "Change is in staging", "Zero downtime", "Quick sync?",
  "Use a monorepo", "Split the monorepo", "It’s just config", "Where are the logs?", "That’s tech debt",
  "The flaky test passed", "Write a README", "Can we self-host?", "Let’s do it Monday",
] as const;

export const agentBingo = [
  "Open a fresh chat", "It lost the context", "Try a smaller model", "The next model fixes it", "Bump the thinking",
  "It says it deployed", "Ask a second agent", "No, the other branch", "That screenshot is old", "Give it the logs",
  "Fifty tool calls later", "Don’t touch main", "It reformatted everything", "The prompt is the spec", "The brief was one line",
  "Show the diff", "Who approved that?", "That URL is fake", "It made a checklist", "Use my actual account",
  "The build is still running", "Please just finish", "It removed the tests", "Check production yourself",
] as const;

export const internetBingo = [
  "Bring back forums", "Where’s the RSS feed?", "I miss IRC", "Lost media", "It was on a webring",
  "Internet is dead", "Download the archive", "Bring back guestbooks", "Did you save the page?", "Try the Wayback Machine",
  "This domain expired", "Join our Discord", "That’s an old screenshot", "No account needed", "I used to run a blog",
  "That sounds like dial-up", "My friend had that avatar", "The embed broke", "Read the source", "Bring back Winamp",
  "Nobody updates this wiki", "Scroll to the credits", "Make a personal site", "Somebody mirror this",
] as const;

// Checklist for replaying event-trays revision 1 in the Linkarooie lesson.
export const mossWorkshopBingo = [
  "Open the editable diagram", "Point to Fern’s tray", "Point to Moss’s tray", "Read the arrival numbers", "Find the repeated letter",
  "Predict Moss’s count", "Run the first replay", "Record both tenant counts", "Spot the missing click", "Name the duplicate key",
  "Keep the tenant name", "Keep the event ID", "Try the scoped repair", "Replay the four events",
  "Read Moss’s new count", "Check the Fern repeat", "Add a delivery", "Predict the next count", "Run the changed replay",
  "Check the forecast", "Save your changed scene", "Export a readable picture", "Read back another result", "Give someone the replay",
] as const;

/** This or That starter, #1064 early slice: five friendly explicit choices
 * sharing one motif — the habits of making things with code and craft.
 * Each entry is the question prompt, then the two choices, always in that order. */
export const thisOrThatQuestions = [
  ["A free Saturday lands in your lap.", "Start something brand new", "Finish the nearly-done thing"],
  ["Your best making hour is…", "Early morning, first coffee", "Late night, headphones on"],
  ["The build stops cooperating.", "Walk away and come back fresh", "Push through, it’s nearly there"],
  ["A shiny new tool crosses your feed.", "Try it this weekend", "Stick with the tools I know"],
  ["It finally works.", "Write it down while it’s fresh", "Show someone right away"],
] as const;
export const thisOrThatResultTitle = "Your maker rhythm";

/** #1064 food starter: five original sweet-or-spicy either-ors, all written
 * from the point of view of someone making food for people they like. Each
 * entry is the prompt, then the two exact choice texts, always in that order. */
export const sweetOrSpicyQuestions = [
  ["You have one tray left in the oven.", "Sticky cinnamon buns", "Harissa roasted cauliflower"],
  ["A friend texts: bring a snack.", "Honey shortbread", "Chilli lime cashews"],
  ["It’s your turn to pick the film food.", "Caramel popcorn", "Chilli salt popcorn"],
  ["The recipe asks for one bold pinch.", "Cardamom and orange zest", "Smoked paprika and chilli"],
  ["There’s one bite left on the shared plate.", "The honey-glazed one", "The chilli-dusted one"],
] as const;
export const sweetOrSpicyResultTitle = "Your sweet-or-spicy side";

/** #1068 games starter: five original PC-or-console either-ors about how
 * someone plays, all written from one point of view. Each entry is the prompt,
 * then the two exact choice texts, always in that order. Purely authored text:
 * no game artwork, franchise or external asset is reused. */
export const gamesQuestions = [
  ["Your perfect setup starts with…", "A mechanical keyboard and a big monitor", "A controller and the couch"],
  ["Game night with friends means…", "A headset and a busy voice chat", "Pass the controller around the sofa"],
  ["The upgrade you save for is…", "A faster graphics card", "A bigger television"],
  ["After a great run, you want to keep…", "A clip of the last ten seconds", "A screenshot of the final score"],
  ["When a new game lands, you…", "Dial in the graphics settings", "Press start and learn as you go"],
] as const;
export const gamesResultTitle = "Your play style";

/** #1064 named starters: five more packs, each five original either-ors about
 * an ordinary part of life. Written for a phone card — a short prompt and two
 * natural labels — with no borrowed franchise, title or character. Each pack
 * keeps its own concise result heading. */
export const filmAndTvQuestions = [
  ["Film night, sofa claimed.", "Lights off, phone in a drawer", "Chatting through the first scene"],
  ["A series hooks you at episode two.", "Watch the rest tonight", "Ration one a night"],
  ["The credits start rolling.", "Sit through to the very end", "Straight up for the kettle"],
  ["Someone asks what to watch.", "An old favourite, again", "Something none of us have seen"],
  ["The plot wobbles halfway.", "Give it twenty more minutes", "Switch to the backup pick"],
] as const;
export const filmAndTvResultTitle = "Your watch habit";

export const booksAndMusicQuestions = [
  ["A slow afternoon opens up.", "Finish the book you started", "Play an album start to finish"],
  ["An hour of deep focus.", "Instrumental on repeat", "Silence and a closed door"],
  ["A friend lends you something.", "Novel with a cracked spine", "Record with a note inside"],
  ["The last page, the final track.", "Sit with it a while", "Start the next one"],
  ["Packing for a long trip.", "Two books and headphones", "One book and a window seat"],
] as const;
export const booksAndMusicResultTitle = "Your quiet company";

export const travelQuestions = [
  ["A free weekend appears.", "A train to somewhere new", "The same coast as always"],
  ["Packing the small bag.", "One outfit, worn twice", "Options for every weather"],
  ["First morning away.", "Walk until you find breakfast", "Ask the front desk"],
  ["The map has one gap.", "Follow the thin road", "Head back to the square"],
  ["Last hour before heading home.", "One more museum", "Coffee and people-watching"],
] as const;
export const travelResultTitle = "Your travel pace";

export const technologyQuestions = [
  ["A new device arrives.", "Set it up before dinner", "Leave it boxed till the weekend"],
  ["The update prompt appears.", "Install it now", "Remind me next week"],
  ["Your cable drawer opens.", "Keep one of each", "Bin what I can’t name"],
  ["Something stops working.", "Search for the exact error", "Restart and hope"],
  ["You recommend one thing.", "Keyboard I’ve had for years", "App that saves me an hour"],
] as const;
export const technologyResultTitle = "Your setup instinct";

export const everydayQuestions = [
  ["The alarm goes off early.", "Up and out the door", "Ten more minutes, properly"],
  ["The fridge is nearly empty.", "Cook whatever’s left", "Walk to the corner shop"],
  ["A free evening at home.", "Tidy one small corner", "Nothing, and enjoy it"],
  ["Your phone buzzes in a queue.", "Answer it now", "Let it wait"],
  ["Sunday night, week ahead.", "Write the list", "Keep it in my head"],
] as const;
export const everydayResultTitle = "Your ordinary week";

// Companion to the original event-trays revision 1 and the live Academy replay.
const mossWorkshopChoices = [
  ["What helps you spot Moss’s click?", "Two tenant trays", "One arrival timeline"],
  ["What would you mark first?", "Colour the tenants", "Write the tenant names"],
  ["Where would you show the failed count?", "On the drawing", "Beside the actual output"],
  ["What should a facilitator hand over first?", "Editable scene", "Annotated picture"],
  ["What would you change in a fresh replay?", "Add a delivery", "Swap two arrival positions"],
] as const;

/** All starters share one controller. The pack key travels in a result link
 * so a shared result reopens the exact starter; an absent or unknown key keeps
 * the original maker rhythm, unchanged. */
export const thisOrThatPacks = {
  maker: {
    questions: thisOrThatQuestions,
    title: thisOrThatResultTitle,
    description: experiences["this-or-that"].description,
  },
  food: {
    questions: sweetOrSpicyQuestions,
    title: sweetOrSpicyResultTitle,
    description: "Five original sweet-or-spicy either-ors from the kitchen. Pick a side, undo if you change your mind.",
  },
  games: {
    questions: gamesQuestions,
    title: gamesResultTitle,
    description: "Five choices about your setup and how you play.",
  },
  "film-tv": {
    questions: filmAndTvQuestions,
    title: filmAndTvResultTitle,
    description: "Five choices about how you watch, from opening credits to the last scene.",
  },
  "books-music": {
    questions: booksAndMusicQuestions,
    title: booksAndMusicResultTitle,
    description: "Five either-ors for pages, playlists and the sound of a slow afternoon.",
  },
  travel: {
    questions: travelQuestions,
    title: travelResultTitle,
    description: "Five small decisions from the first train out to the last hour away.",
  },
  technology: {
    questions: technologyQuestions,
    title: technologyResultTitle,
    description: "Five choices about the devices, updates and cables in your everyday orbit.",
  },
  everyday: {
    questions: everydayQuestions,
    title: everydayResultTitle,
    description: "Five ordinary moments, and the small call you make in each one.",
  },
  "moss-workshop": {
    questions: mossWorkshopChoices,
    title: "Your Moss workshop choices",
    description: "Choose how you’d make the missing click easier to spot and explain.",
  },
} as const;
export type ThisOrThatPack = keyof typeof thisOrThatPacks;

/** #1064 twenty-one questions: one authored naturalist’s interview about a
 * person’s life online — habitat, rhythm, reading, making, memory and one
 * closing line. Written for the specimen stage; every answer is the player’s
 * own and never leaves the current screen. */
export const twentyOneQuestions = [
  "When does your internet day usually start?",
  "What does your main screen sit on?",
  "Name the tab you never close.",
  "What do you read most online?",
  "Which sound means a good session?",
  "How many tabs are open right now, honestly?",
  "Where do your bookmarks actually live?",
  "Which website feels most like home?",
  "Name a small site you’d hate to lose.",
  "What do you make most often?",
  "Which tool opens first when you work?",
  "Where do your unfinished drafts go?",
  "What do you do when something breaks late at night?",
  "Which online habit are you trying to quit?",
  "What’s one thing the internet taught you the hard way?",
  "Who taught you the most online?",
  "What do you back up that others wouldn’t think to?",
  "Which message from this year stayed with you?",
  "What do you check even when nothing’s new?",
  "What would you show someone brand new here?",
  "Finish it: the internet is…",
] as const;
export const twentyOneResultTitle = "Your internet specimen";

/** #1064 Creative life: twenty-one original, medium-neutral prompts about the
 * tools, habits, detours and small victories behind making things. Every prompt
 * is authored text sized for the existing question stage and result cards. */
export const creativeLifeQuestions = [
  "What’s the first thing you made that you still keep?",
  "Which tool would you replace before any other?",
  "Where does an idea usually begin for you?",
  "What’s within arm’s reach while you make something?",
  "Name a material, sound or phrase that keeps returning to your work.",
  "What do you do with the first rough version?",
  "Which unfinished piece keeps pulling you back?",
  "What do you make when nobody is watching?",
  "Who gives you feedback you can actually use?",
  "What’s the smallest useful step you take when stuck?",
  "Which mistake taught you something worth keeping?",
  "What’s a small making ritual you won’t skip?",
  "What do you do in the ten minutes before you start?",
  "Which constraint helps you make better work?",
  "When do you know a piece is finished?",
  "What do you remove before you call something done?",
  "Which project changed the way you work?",
  "What’s one reference you return to, and why?",
  "How do you keep track of ideas you might lose?",
  "Which collaboration made the work better?",
  "Finish it: my best work begins with…",
] as const;

// The original grouped diagram becomes a three-part reflection in 21 Questions.
const mossWorkshopPrompts = [
  "Which delivery did you notice first?",
  "What helped you keep Fern and Moss separate?",
  "What did the arrival numbers tell you?",
  "When did the repeated letter become important?",
  "What did you expect Moss’s count to be?",
  "What did the first replay actually show?",
  "Which detail would you point to on the drawing?",
  "Why did the two A deliveries look alike to the cache?",
  "Which field told Fern’s A and Moss’s A apart?",
  "How did you tell a repeat from a separate delivery?",
  "What did you change before replaying?",
  "Which count changed after that edit?",
  "Which count stayed the same?",
  "How would you explain the repair in one sentence?",
  "What extra delivery would you try next?",
  "What result would you predict before running it?",
  "How could someone else check your result?",
  "Which drawing would you put in a workshop handout?",
  "What would you label differently in that drawing?",
  "What would you keep in the editable handoff?",
  "Where else would separating repeated events help?",
] as const;

/** The starters share one private answer contract. The original internet
 * specimen remains the bare-route default. */
export const twentyOnePacks = {
  internet: {
    name: "Life online",
    questions: twentyOneQuestions,
    title: twentyOneResultTitle,
    description: experiences["twenty-one-questions"].description,
  },
  "creative-life": {
    name: "Creative life",
    questions: creativeLifeQuestions,
    title: "Your creative life",
    description: "Twenty-one original prompts about the tools, habits, detours and small victories behind making things.",
  },
  "tech-lore": {
    name: "Tech lore",
    title: "My tech lore",
    description: "Old hardware, strange fixes and internet memories. Answer the questions you like. Pick what goes on your cards.",
    // Three poster captions need shorter versions for the 72-character editor.
    questions: loreCards.map(({ text }, index) => {
      if (index === 4) return "What did you post online that got your first reply from a stranger?";
      if (index === 12) return "What would you still do by hand if a machine could do it perfectly?";
      if (index === 13) return "When was checking an AI answer more interesting than the answer?";
      return text;
    }),
  },
  "moss-workshop": {
    name: "Moss workshop",
    questions: mossWorkshopPrompts,
    title: "Your Moss workshop notes",
    description: "Walk through the deliveries, the repair and what you would try next. Choose which answers go on your cards.",
  },
} as const;
export type TwentyOnePack = keyof typeof twentyOnePacks;
