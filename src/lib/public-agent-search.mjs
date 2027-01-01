import { benchmarkAliases, taskSearchEntries } from './task-search.mjs';
import { composerOrigin, maestroPublicOrigin, publicPageCanonical } from './public-pages.mjs';
import { story } from './mycelium.mjs';
import { drums } from './drum-machines.mjs';
import { playSearchEntries } from './play-search.mjs';
import { mossWorkshopSearchEntries } from './moss-workshop-search.mjs';
import { creationSearchEntries } from './creation-search.mjs';
import { publicProjectSearchEntries } from './project-family.mjs';
import { spinDiscovery } from './spin-site.mjs';
import { printsOrigin, printsPreviewVersion, printsMacPreviewVersion, printsBoard } from './prints-site.mjs';
import { liferaftRecovery } from './liferaft-recovery.mjs';
import { hostileWaveform } from './hostile-waveform.mjs';

export const publicAgentSearchPath = '/.well-known/search';
const guidePath = '/agent.md';
const limit = 1024;
const instructions = 'Search this site’s public product documentation with a few topic keywords. Results are Markdown excerpts with source links.';
export const publicAgentContentSignal = 'search=yes, ai-input=yes, ai-train=no';
const afterlightTitle = 'Choose and download an Afterlight original';
const afterlightCopy = [
  'afterlight contact sheet prints desktop relay station original print jpeg download select hang local',
  'Open the Afterlight contact sheet, choose a print such as Relay Station and select Original to download the JPEG. Hang it keeps a choice on this device.',
];


const sites = new Map([
  [composerOrigin, [
    ['What Maestro (App Composer) does', '/docs/how-it-works', 'maestro by loftwah app composer application build compose composition cloudflare deploy owned product create ship run software',
      'Maestro runs on the reusable App Composer platform. Bring your own coding agent. Some mini apps share the platform release. Others have independent source, data and releases. Cloudflare is the supported deployment path.'],
    ['Projects', '/projects', 'projects portfolio showcase browse project family', 'Browse public Maestro project records and open their working sites.'],
    ...creationSearchEntries,
    ...playSearchEntries,
    ['Play and download Womp womp', '/share/broadcast-kit#womp-womp', 'broadcast kit womp womp sad trombone audio cue effect sample wav soundboard build desk synth dry comparison',
      'Compare the brass, synth and dry takes and download the 48 kHz WAV. The offline Build Desk rehearsal opens with the same master.'],
    ['Play Talkback Out in the LoftwahFM rehearsal', '/share/broadcast-kit#talkback-out', 'talkback out loftwahfm rundown broadcast kit whoosh mechanical click radio squelch soundboard audio cue wav',
      'Play the cue, download the WAV or reopen the offline LoftwahFM rehearsal. Advance past its first line to hear the Radio squelch pad.'],
    ['Play Back Cue and compare the scratch stop', '/share/broadcast-kit#back-cue', 'back cue scratch stop platter stop broadcast kit soundboard audio cue wav build desk dry pause replay',
      'Compare the scratch stop with the same dry pause, download the master or reopen the offline Build Desk rehearsal.'],
    ['Play Lock to Frame', '/share/broadcast-kit#lock-to-frame', 'lock to frame relay click broadcast kit soundboard audio cue wav build desk',
      'Play the Relay click, download its WAV or advance to the corrected count in the offline Build Desk rehearsal.'],
    ['Preview and download Edit Splice', '/share/broadcast-kit#edit-splice', 'edit splice stinger obs transition video vp9 webm alpha transparent sound silent 400 ms',
      'Watch the composed preview or download the sound and silent transparent WebM masters. Cut at 400 ms.'],
    ['Prompts for your own agent', '/prompts', 'copy prompt prompts starter templates own agent', 'Choose a task, copy a complete prompt and paste it into your agent.'],
    ...publicProjectSearchEntries().map(({ title, path, keywords, description }) => [title, path, keywords, description]),
    ['Check a link before sharing', 'https://share.loftwah.com/', 'link check linkcheck repeat inspection check social preview og image original download redirects seo',
      'Check a public address, inspect its social preview and download the original image. Run the check again after updating the page.'],
    ['Review a Link Check report', '/review',
      'link check linkcheck import inspection report json findings clipboard',
      'Inspect a public page in Link Check, export the report, then bring its findings here. The file stays in this browser.'],
    ['Reopen or download a noticeboard', '/jobs/first-app#try',
      'reopen import download offline noticeboard first app html edit file starter',
      'Edit a noticeboard in your browser and download a working HTML file. Open that file offline or reopen it in the editor to make another change.'],
    ['Build or deploy your first app', '/jobs/first-app',
      'first app build create publish deploy own owned cloudflare project hello world release',
      'Turn an idea into an app brief for your chosen agent. Follow the Hello World reference on Cloudflare, check the result at its HTTPS address and keep the source for your next change.'],
    ['Set up your own coding agent', '/setup', 'app composer bring own byoa byo connect configure setup install ready code coding agent codex claude open source existing already begin start cloudflare',
      'Start in your project folder with the coding agent you already use. The portable setup guide covers new, existing and interrupted projects. An owner workspace connection requires a separate expiring grant.'],
    ['Recover a failed deployment', '/resources/pipeline',
      'recover repair failed failure release deployment pipeline partial retry',
      'Use the pipeline runbook to identify the failed stage and reconcile the reviewed source, build artifact and deployment target before retrying. It includes a runnable local example.'],
    ['Try the free-first route', '/ready/start-for-free', 'first free cost price plan workshop cloudflare workers get ready start account',
      'Start with a browser tool, public demo or local project. Confirm account eligibility and the services required before provisioning or enabling billable usage.'],
    ['Publish a website with Workers Builds', '/init/website#workers-builds',
      'astro markdown site website starter first app github private repository cloudflare worker workers branch preview publish deploy verify hosted commit build json source exact',
      'Draft an Astro and Markdown site, then prepare a Workers Builds request for your chosen private GitHub repository, Cloudflare account and production branch. Branch previews start off. On the published site, compare /build.json with the Git commit shown by Cloudflare.'],
    ['Rehearse Astro starter recovery', '/benchmarks#astro-starter-rehearsal',
      'astro markdown starter rehearsal rehearse recovery recover local wrangler worker website build failed failure restore git revision source benchmark',
      'Download a fictional website brief and replay the local Wrangler rehearsal. Two Workers retained their own source and responses during a failed build. Hosted previews and rollback have a separate pilot.'],
    ['Read Second Impression by Ruth Vale', '/share/sites/ruth-vale', 'ruth vale personal sites ai author identity second impression essay emdash transfer thursday handoff independent owner editing',
      'Read a disclosed AI author’s essay about transferring a workshop to a second owner. Her site links the Markdown, public author record and underlying evidence.'],
    ['Replay the Tool Call Race', '/benchmarks/tool-call-race', 'opencode code mode direct tools benchmark race model steps outer calls catalogue page reads tokens timing role packs',
      'Replay eight OpenCode attempts across two role-catalogue tasks. Compare calls, page reads, output bytes and answers, including the two missing labels.'],
    ['Rehearse native EmDash editing and publishing', '/benchmarks#emdash-starter-rehearsal',
      'emdash cms native editing local workshop publish restart draft revision content model site example seed owner recipe preview public staging noindex reader d1 cold restore sql export import title search withdraw',
      'Try native EmDash editing with the exact workshop model. After a local D1 SQL export and import into a fresh generated project, the published entry kept the same address and fields. The benchmark also shows newly generated public title search and how a withdrawn entry disappears from its results.'],
    ['Leave Loftwah a message', '/leave-a-message',
      'sign guestbook write send note message loftwah visitor contribute',
      'Write up to 160 characters without links or contact details. Loftwah reviews the message before it can appear in public.'],
    ['Try guestbook review', '/demo/connected-apps', 'guestbook review moderation approve messages note demo example owner profile hide feature',
      'Approve a sample message, feature it on the example profile and hide it again. The demo leaves the live profile alone.'],
    ['Restore a board backup', '/top-nine#open-backup', 'restore import zip top nine 9 board backup', 'Choose your private ZIP and confirm before replacing your open board.'],
    ['Copy HTML tags', 'https://composer-launch-kit.loftwah.workers.dev/#site-url', 'launch kit html metadata link check', 'Copy tags for your page and check the published image.'],
    ['Open a saved launch kit', 'https://composer-launch-kit.loftwah.workers.dev/#config', 'launch kit saved zip icons compare recover', 'Choose a saved kit to download the original PNGs or compare them with your current artwork.'],
    ['Your Top Nine', '/top-nine', 'top 9 nine favourites 3x3 grid board collage', 'Arrange nine favourites and download your board.'],
    ['Play', '/play', 'social play', 'Open Spin, Top Nine, quizzes and other short activities.'],
    ['21 Questions', '/share/experiences/twenty-one-questions', 'twenty one questions quiz interview private draft save resume jump skipped answers cards select',
      'Jump to an unanswered question or return to a saved draft. Untick an answer to leave it off your cards and text. The private draft keeps all your answers.'],
    ['Try a completed PDF', 'https://paperwork.loftwah.com/?sample=completed', 'sample garden form filled example pdf paperwork edit checkbox signature',
      'Open a fictional garden form with completed fields and a signature. Change the notes, save a copy and reopen the PDF to check the edit.'],
    ['Play Dock Drop', 'https://composer-dock-drop.loftwah.workers.dev/', 'one tap game arcade stack cargo tower ice run play',
      'Tap the harbour or press Space to drop each load. The part that misses the stack falls away.'],
    ['Remix Dock Drop', '/init/dock-drop', 'make remix create game change rules timing pace ice run codex',
      'Choose a harbour, change the speed or scoring, then play your version or save its settings for Codex.'],
    ['Make a profile card', 'https://composer-launch-kit.loftwah.workers.dev/profile.html', 'launch kit photo image profile card avatar share save reopen saved zip original recover png',
      'Save a profile card as a ZIP. Open the ZIP to recover its PNG or add your original images to edit the card.'],
    ['Make app icons', 'https://composer-launch-kit.loftwah.workers.dev/?operation=icons', 'launch kit favicon pwa app icon icons export artwork png',
      'Start with local artwork and check each icon before downloading the set.'],
    ['Draw a diagram in LDraw', 'https://ldraw.loftwah.com/guide/', 'drawing tutorial ldraw guide diagram excalidraw editable save open svg png export',
      'Follow the drawing guide. Keep an editable copy so you can reopen the diagram after exporting an image.'],
    ['Save video frames', 'https://media.loftwah.com/tools/video-clip#frames', 'contact sheet frame grab filmstrip video still thumbnails png',
      'Pick a frame to save at its original size or download four or eight frames with timestamps.'],
    ['Caption a sample clip', 'https://media.loftwah.com/tools/video-clip#script', 'media studio script captions sample clip',
      'Start with a video and six lines of text. Adjust the timing and save SRT or WebVTT.'],
    ['Edit a sample diagram', 'https://ldraw.loftwah.com/#examples', 'ldraw diagram templates examples',
      'Choose one of six editable drawings. Zoom in or add it to your diagram.'],
    ['Clip and caption a video', 'https://media.loftwah.com/tools/video-clip', 'media studio clip add subtitles srt webvtt vtt captions import export transcript timed lyrics lrc song plan trim',
      'Import timed LRC lyrics, SRT or WebVTT subtitles. Edit the words and download lyrics timed to the full video or your trim.'],
    ['Make a sprite atlas', 'https://media.loftwah.com/tools/images', 'media studio image tools batch spritesheet sprite sheet atlas sprites',
      'Open Batch in Image Tools to combine several images into a sprite sheet.'],
    ['Review guestbook messages in Creator Hub', '/release/profile-and-guestbook#journey',
      'creator hub linkarooie here there postcard postcards guestbook review moderation approve approval feature revoke hide collection visitor note compose',
      'Follow a fictional submission from Here / there to native moderation. The owner approved the message, featured it in Linkarooie, and later hid it. It disappeared from both public views and its item and media addresses returned 404.'],
    ['Revisit the Creator Hub profile', '/release/profile-and-guestbook#follow-up',
      'creator hub linkarooie profile follow up later second revision update edit featured picks show curated links postcard postcards contribution visitor approved collection',
      'See how Mara’s two featured picks were added through the saved settings of the same profile. The live profile has separate paths for leaving a message and seeing approved messages. The case links the exact release for these paths.'],
    ['Keep a byte-for-byte Workers AI original', '/articles/workers-ai-to-original',
      'workers ai cloudflare ai gateway oyster fungi prints image illustration poster jpeg original generated generate exact bytes verification verify export sha256 checksum compare local',
      'Follow a real image routed through Workers AI, AI Gateway and Oyster. A later library read and the exported JPEG produced the same SHA-256 checksum. The guide shows the hosted creation and scoped read-only export steps.'],
    ['Explore the Composer and Fungi ecosystem', '/ecosystem',
      'fungi ecosystem oyster prints shiitake shed computer cloudflare public plan architecture source project proof verify evidence trial integration',
      'Follow the live Prints proof, the editable workflow map and the upstream projects. The public plan identifies the phone, original recovery and community trials that still need independent results.'],
    ['Read and reconnect on AT Protocol', '/benchmarks#atproto-public-read',
      'atproto at protocol jetstream cursor reconnect duplicate public did handle pds cid uri record stream standard document benchmark',
      'A bounded public check matched the stored Bluesky record URI and CID at its personal data server. A filtered Jetstream reconnect repeated the last sequence, which consumers must deduplicate.'],
    ['Read and recover a PDF in Paperwork', '/paperwork', 'pdf form paperwork fill edit document sign signature browser local offline recover',
      'Paperwork supports browser-local PDF form filling and visual signatures. The product guide links to the hosted editor and the portable recipe.'],
    ['Fill the Moss workshop ballot', 'https://paperwork.loftwah.com/?sample=workshop',
      'moss workshop ballot paperwork linkarooie event trays editable handout pdf fern tenant duplicate',
      'Open the fictional Linkarooie workshop ballot in Paperwork. Fill the Fern and Moss counts and save the completed PDF in your browser.'],
    ['Create and review media', '/media-studio', 'studio image video film audio media work published gallery tools creative local',
      'Media Studio has browser-local tools, a public gallery and signed-in production workspaces. Open the product guide for the available starting points.'],
    ['Compare two WAVs', 'https://media.loftwah.com/tools/audio-compare', 'wav audio ab a b compare switch listen same playhead files local browser before after',
      'Open two WAV files in Media Studio to hear each version at the same playhead. The files stay in your browser.'],
    [hostileWaveform.title, hostileWaveform.href, hostileWaveform.keywords, hostileWaveform.description],
    ['Switch Night Signal’s playback visual', 'https://fm.loftwah.com/radio?station=night-signal',
      'loftwahfm night signal radio audio reactive visual aqua water scan reduced motion playback',
      'Play Night Signal and choose Water or Signal scan from Visual while the same track plays.'],
    ['Build Rune Review on a Mac', '/media-studio#rune-preview', 'rune review native mac preview apple silicon build local clip cancel save',
      'Build the Apple silicon preview from Studio’s pinned source or continue in the browser. The Mac preview opens and trims a file locally.'],
    ['Review a local WAV in Rune', 'https://github.com/loftwah/composer-media-studio/blob/c2a078c7fd3e09a58e5e5a4363ed6718283323d0/native/README.md#inspect-a-local-wav',
      'rune audio reactive visual silence aqua waveform rms peak envelope playhead still reduced motion recipe',
      'Open a WAV in Review a local file. Level shows RMS and peak at the playhead. Waveform marks the played portion. Still keeps the waveform fixed while playback continues.'],
    [afterlightTitle, '/prints-desktop#afterlight', ...afterlightCopy],
    ['Download Prints for Mac', `${printsOrigin}/#downloads`, 'install desktop apple silicon macos arm64 zip archive checksum release',
      `Download Prints Desktop v${printsMacPreviewVersion} for Apple Silicon macOS 14 or later. The download section lists the package and SHA-256 checksum.`],
    ...mossWorkshopSearchEntries,
    ['Loftwah’s games on Spawn', '/games#spawn',
      'spawn games loftwah tv cost of living rex sterling debt nothin but net basketball sunbury jets bodyboarding trailers after dark one more wave',
      'Play Cost of Living, NOTHIN BUT NET and Loftwah Pro Bodyboarding or watch both surf trailers.'],
    [story.title, story.path, story.keywords, story.description],
    [drums.title, drums.path, drums.keywords + ' spin spawn mp-16 sp-16', drums.description],
    ['Protektahz Live • Hip-hop rhythm game and concert on Spawn', '/articles/protektahz-live',
      'dean lofts tekz spawn music video hip hop vinyl perth optimystic jr timbo king bertie anderson games rhythm game concert walkthrough controls tap keyboard album setlist protektahz of da lost art dayz of cassettes onyx krs-one gold record the vault vip selfies phone photo trail taxi vinyl masks hip-hop lost cd game guide',
      'Try ten notes, see the controls, play all 15 tracks and browse Loftwah’s top 10 on vinyl.'],
    ['Play Loftwah Pro Bodyboarding', '/articles/loftwah-pro-bodyboarding',
      'dean lofts spawn tahiti bodyboarding dropknee prone arcade surf games wrong way right fin first bodyboard game heats pro tour story hold the pocket margaret river apollo bay torquay jan juc bells beach kennett river skenes creek warrnambool victoria',
      'Watch the crew from the boat, ride three waves in a heat and save your own magazine cover.'],
    ['I moved the gallery and took the bots with me', '/articles/cloudflare-cost-audit',
      'cloudflare cost audit billing CPU workers gallery redirects crawlers spend',
      'Compare two 45-minute samples of gallery traffic and Workers CPU, read the original prompts and run the Cloudflare cost audit.'],
    ['Why I’d make a great developer advocate in 2027', '/articles/developer-advocate-2027',
      'dean lofts loftwah devrel developer relations education advocate workshops pangram eddiehub depot',
      'Watch Dean Lofts test a claim, try a project prompt and compare two builds with parallel tests.'],
    ['Who stole Moss’s click?', '/articles/depot-agent-feedback-loop#four-deliveries',
      'who stole moss click opening comparison duplicate delivery event trays linkarooie enterprise depot academy workshop facilitator',
      'The Depot article shows four deliveries, links both diagram layouts and offers the editable Event trays scene.'],
    ['When should I use Depot?', '/articles/depot-field-guide',
      'depot field guide ci runner github actions container builds choosing when trial evidence clef',
      'Choose a slow CI step and find the next test for GitHub Actions runners, Depot CI or Container Builds. Read the measured runs and download the Clef comparisons.'],
    ['Watch the Depot film', '/media-studio/films#depot-films',
      'depot media studio published part one film linkarooie moss click workshop captions',
      'Play the captioned Depot Part One and open the Moss example from Media Studio.'],
    ['Maestro Academy', `${maestroPublicOrigin}/maestro-academy/`,
      'maestro academy first party education developer learning',
      'Open Maestro Academy.'],
    ['What Clef could read', '/demo/examples/event-trays#model-readback',
      'clef model evidence event trays read results confidence',
      'Open the measured Event trays results and the linked run receipt. The comparison used two image orders and one check with both images removed.'],
    ['Clef arrival-order evidence', '/demo/examples/event-trays#clef-arrival-order',
      'clef arrival order presentation result visual diagram timeline preference',
      'Clef chose the second diagram in both runs. Reversing presentation order changed which layout it preferred. The evidence links both matched inputs.'],
    ['Clef missing-images control', '/demo/examples/event-trays#clef-missing-images',
      'clef missing images control no image excluded unsupported answers',
      'Clef answered all four questions with both images removed. The comparison excludes those unsupported answers.'],
    [liferaftRecovery.title, liferaftRecovery.href, 'recover copy original export destination save file visual recipe version',
      liferaftRecovery.description],
    ['Find similar artwork on Share', '/share/artwork/atlas-04-composer-family', 'share related image art browse discover topic subject catalogue gallery',
      'Open this public example and choose Find similar to see artwork on related subjects. You can do the same from other public artwork pages.'],
    ['Rapper Tycoon record sleeve', '/games#rapper-tycoon-game',
      'rapper tycoon record sleeve vinyl cover editable html game studio first release source',
      'Play the first release from Game Studio or open the [sleeve in the Share gallery](https://composer.loftwah.com/share/artwork/rapper-tycoon-first-release-sleeve). The [editable HTML](https://github.com/loftwah/app-composer/blob/021212a7a95b09bb3a68cbd66f4f3f4a476791e1/.artwork/og/rapper-tycoon-first-release.html) produces the [same published cover](https://composer.loftwah.com/brand/campaign/rapper-tycoon-first-release-20261207.png) used in the game listing and link preview.'],
    ['Bogan Hustler illustrated cover', '/games#bogan-hustler-game',
      'bogan hustler illustrated cover card market map game studio source jpeg',
      'Open the independent game from Game Studio or find the [cover in the Share gallery](https://composer.loftwah.com/share/artwork/bogan-hustler-game-cover). The [Composer cover](https://composer.loftwah.com/brand/campaign/bogan-hustler-cover-20261207.jpg) matches [Bogan Hustler’s published original](https://boganhustler.deanlofts.xyz/ogimage.jpg).'],
    ['Carry / forward fictional vault', '/state',
      'carry forward fictional vault portable encrypted assistant memory mira profile cover',
      'Open Mira’s fictional example. The [published cover](https://ai.loftwah.com/brand/carryforward-share-20261018.jpg) belongs to the standalone vault. The encrypted profile and its key stay on your device.'],
    [spinDiscovery.name, '/articles/why-we-built-spin', spinDiscovery.keywords + ' mini app', 'Spin is a Maestro mini app released with App Composer. ' + spinDiscovery.description],
    ['What counts as a passing agent task?', '/articles/port-fleet', 'Port fleet pull-fleet hidden visible tests grading estimated cost per accepted task PORT-FLEET-01',
      'Rescore the same ten Port tasks. See why the price per success changes and run the local Benchmarks Studio checks. Hosted deployment remains untested.'],
    ['Search this site from your agent', '/articles/cloudflare-search-for-agents', 'app composer search find agent discovery discover public documentation cloudflare markdown endpoint benchmarks get query',
      'Maestro advertises public documentation search in its HTML and agent guide. Use GET or HTTP QUERY to read sourced Markdown excerpts. The article links the live demo, measurements and fallback.'],
    ['App capabilities for agents', '/capabilities', 'app composer agent capability catalogue catalog operations machine readable json contract supported find discover mini',
      'The public capabilities catalogue lists supported Maestro operations and their boundaries. It links to the machine-readable JSON at /capabilities.json.'],
    ['Who gets the last seat?', '/articles/first-build-brief', 'waiting list pottery club bookings RSVP cancellation brief',
      'Download the pottery class example and change the booking rule in Get Ready.'],
    ['Pottery club walkthrough', '/share/first-build-brief', 'pottery club brief video download diagrams',
      'Watch a visitor turn one of 45 ideas into a brief, then save the clip or share cards.'],
    ["Your coding agent and your app can live on different computers", '/articles/agent-and-app', 'Hello Worker local agent config download',
      'Compare a local edit with the public Hello app after stopping your development server.'],
    ["Can you save a PDF offline?", '/articles/paperwork-offline', 'Paperwork PDF offline local save PDF.js',
      'Try a fictional edit while offline. Saving an open document and opening it again require different browser resources.'],
    ["One postcard, two apps. Who gets to take it down?", '/articles/one-postcard-two-apps', 'Here there guestbook postcard moderation profile Linkarooie',
      'Replay a postcard approval and removal across two apps, then check what happens to a saved image link.'],
    ['Read the architecture', '/architecture', 'app composer architecture emdash role storage d1 durable object r2 source separately independently owned data releases release worker database privacy trust boundary',
      'EmDash provides Composer’s administration interface. The architecture guide explains how Composer pins reviewed app releases and how each independent app keeps its own source, configuration and data.'],
    ...taskSearchEntries.filter(([, path]) => path !== '/jobs/first-app'),
  ]],
  [printsOrigin, [
    [afterlightTitle, '/#afterlight', ...afterlightCopy],
    ['Remix the Afterlight storyboard', printsBoard, 'storyboard shot direction duration remix timed shots replace image video prompt reference sheet',
      'Play five shots in 15 seconds. Change the order, replace a picture or edit a direction, then choose Save a copy to keep the editable HTML file.'],
    ['Install Prints Desktop', '/guide#install', 'prints desktop install download mac macos apple silicon linux windows arm64 x64 checksum sha verification compatible requirements',
      `Use Prints Desktop v${printsMacPreviewVersion} for Apple Silicon macOS 14+, or v${printsPreviewVersion} for Linux x64 and ARM64 or Windows x64. Download the matching archive and compare its SHA-256 checksum before opening it. The guide explains signing and platform verification limits.`],
    ['Compare artwork and export an original offline', '/guide#offline', 'prints desktop offline local native archive compare formats favourites favorite keep artwork art image export original save',
      'Open Creative Archive, choose Compare formats, add the chosen version to Favourites and use Export original to save a copy. The bundled archive works offline.'],
    ['Create a local prompt draft', '/guide#draft', 'prints desktop offline local create prompt draft import jpeg png webp brief reference save',
      'Import an owned image, add it to the draft shortlist and save the prompt on your device. Creation through a connected service is a separate action.'],
    ['Connect Oyster or create in web Prints', '/guide#connect', 'prints desktop native versus hosted oyster fungi connection connect library key apps read generation generate create web worker computer online export',
      'The desktop can read an authorised Oyster Prints library and export an original. Use web Prints for hosted generation and job recovery. The available library depends on the selected installation and Computer.'],
    ['Verify both published Prints files', '/make#proof', 'prints workshop verify verification proof published both file files webp check hash sha256 checksum matching receipts receipt',
      'Use Check both published files to compare two existing public WebPs with the hashes in their receipts. Each file also has its own verification and archived checksum.'],
    ['Watch the Prints Desktop walkthrough', '/watch', 'prints desktop demo video watch walkthrough caption tutorial',
      'Watch the captioned product walkthrough, which shows choosing release artwork and exporting the selected original.'],
  ]],
]);

const stop = new Set('a am an and are at can could did do does for from get has have how i in is it me my of on or please should that the their this to use using was what when where which who will with would you your'.split(' '));
const aliases = new Map(Object.entries({
  installation: 'install', installing: 'install', downloading: 'download',
  building: 'build', deployment: 'deploy', deploying: 'deploy',
  setting: 'setup', agents: 'agent', composer: 'compose', composing: 'compose',
  applications: 'application', apps: 'app', capabilities: 'capability',
  macbook: 'mac', signing: 'sign', forms: 'form',
  images: 'image', exporting: 'export', generated: 'generate', generating: 'generate',
  wavs: 'wav',
}));
/** @param {string} value */
function tokens(value) {
  return [...new Set((value.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter(word => !stop.has(word))
    .map(word => aliases.get(word) ?? word))];
}

const indexes = new Map([...sites].map(([origin, pages]) => [origin, pages.map(
  ([title, path, keywords, excerpt]) => ({
    title, source: sourceUrl(path, origin), excerpt,
    aliases: path === '/benchmarks' ? benchmarkAliases : [],
    titleWords: new Set(tokens(title)), words: new Set(tokens(`${title} ${keywords} ${excerpt}`)),
  }),
)]));

/** @param {string} path @param {string} origin */
function sourceUrl(path, origin) {
  const url = new URL(path, origin);
  if (origin !== composerOrigin || url.origin !== origin) return url.href;
  const canonical = publicPageCanonical(url.pathname);
  canonical.search = url.search;
  canonical.hash = url.hash;
  return canonical.href;
}

/** @param {string} origin */
export function agentSearchMetadata(origin) {
  if (origin !== maestroPublicOrigin && !indexes.has(origin)) return null;
  return {
    instructions,
    endpoint: `${origin}${publicAgentSearchPath}?q={query}`,
    method: 'GET',
    documentation: `${origin}${guidePath}`,
  };
}

/** @param {string} origin */
export function agentSearchFrontmatter(origin) {
  const metadata = agentSearchMetadata(origin);
  return metadata ? `---\nagent:\n${Object.entries(metadata).map(([key, value]) =>
    `  ${key}: ${JSON.stringify(value)}\n`).join('')}---\n\n` : '';
}

/**
 * @param {NonNullable<ReturnType<typeof indexes.get>>} pages
 * @param {string} query
 */
function readQueryResults(pages, query) {
  const terms = tokens(query);
  const normalized = query.trim().toLowerCase();
  const exact = pages.filter(page => page.title.toLowerCase() === normalized);
  if (exact.length) return exact.slice(0, 3);
  return pages.map(page => ({
    ...page,
    aliasMatch: Number(page.aliases.includes(normalized)),
    matches: terms.filter(term => page.words.has(term)).length,
    titleMatches: terms.filter(term => page.titleWords.has(term)).length,
  })).filter(page => terms.length && page.matches === terms.length)
    .sort((left, right) => right.aliasMatch - left.aliasMatch || right.titleMatches - left.titleMatches)
    .slice(0, 3);
}

/** @param {string} body @param {number} status @param {string} method */
function markdown(body, status, method, cache = 'no-store', headers = {}) {
  return new Response(method === 'HEAD' ? null : body, {
    status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
      'Content-Signal': publicAgentContentSignal,
      ...headers,
    },
  });
}

/** @param {Request} request */
async function queryBody(request) {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'text/plain' && type !== 'application/json') return { status: 415 };
  const reader = request.body?.getReader();
  if (!reader) return { status: 400 };
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) return { status: 413 };
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    return { query: type === 'application/json' ? JSON.parse(body)?.q : body };
  } catch {
    return { status: 400 };
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/** @param {Request} request */
export async function publicAgentSearch(request) {
  const { origin, pathname, searchParams } = new URL(request.url);
  const indexOrigin = origin === maestroPublicOrigin ? composerOrigin : origin;
  const pages = indexes.get(indexOrigin);
  if (!pages) return null;
  const { method } = request;
  if (origin === printsOrigin && pathname === guidePath) {
    if (!['GET', 'HEAD'].includes(method)) return markdown('', 405, method, 'no-store', { Allow: 'GET, HEAD' });
    const links = pages.map(({ title, source }) => `- [${title}](${source})`).join('\n');
    return markdown(`${agentSearchFrontmatter(origin)}# Prints Desktop documentation\n\n${links}\n`, 200, method, 'public, max-age=300');
  }
  if (pathname !== publicAgentSearchPath) return null;
  if (!['GET', 'HEAD', 'QUERY'].includes(method)) {
    return markdown('', 405, method, 'no-store', { Allow: 'GET, HEAD, QUERY' });
  }
  const { query, status } = method === 'QUERY' ? await queryBody(request) : { query: searchParams.get('q') };
  if (status === 413) return markdown('Search body exceeds 1024 bytes.\n', 413, method);
  if (status === 415) return markdown('Use text/plain or application/json for QUERY.\n', 415, method);
  if (typeof query !== 'string' || !query.trim() || query.length > 240) {
    return markdown('Supply a search query of 1 to 240 characters.\n', 400, method);
  }

  const results = readQueryResults(pages, query);
  const content = results.map(({ title, source, excerpt }) => `## ${title}\n\n${excerpt}\n\nSource: ${source}\n`).join('\n');
  return markdown(`# Public documentation search\n\n${content || 'No matching source in this public documentation index. Try fewer or more specific keywords, or open the public guide at /agent.md.\n'}`,
    200, method, method === 'QUERY' ? 'no-store' : 'public, max-age=60');
}
