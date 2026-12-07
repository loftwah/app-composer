import paperwork from '../../lib/paperwork/source.json';
import freeFirstRehearsal from '../../benchmarks/cloudflare-composition/cases/free-first-01-20261127.json';
import { eventTrayDiagrams, eventTrayExample } from './event-tray-diagrams';
import { hostileWaveform } from './hostile-waveform.mjs';

interface Image {
  src: string;
  width: number;
  height: number;
  alt: string;
}

interface Source {
  href: string;
  label: string;
  note: string;
}

interface ExampleItem {
  title: string;
  image: Image;
  href: string;
  action: string;
  description: string;
  source: Source;
  download?: boolean;
  exerciseHref?: string;
  related?: readonly { href: string; label: string }[];
}

export interface ShareExample {
  id: string;
  title: string;
  description: string;
  href: string;
  lead: Image;
  items: readonly ExampleItem[];
  facets?: readonly string[];
}

const launchKit = 'https://composer-launch-kit.loftwah.workers.dev';
const nightSignal = {
  src: '/launch-kit/cards/night-signal-board-20261112.webp', width: 1200, height: 630,
  alt: 'Cream Night Signal type beside a violet radio and a moth in a moonlit window.',
};

const signalAndType: ShareExample = {
  id: 'signal-and-type',
  title: 'Signal & Type',
  description: 'Editable Launch Kit covers for a profile, a release or a story.',
  href: '/demo/examples/signal-and-type',
  lead: nightSignal,
  items: [
    {
      title: 'Night Signal',
      image: nightSignal, href: launchKit + '/profile.html?example=night-signal-artwork', action: 'Open editable cover',
      description: 'A moth and radio sit beside cream lettering in a dark illustration.',
      source: { href: '/launch-kit/cards/night-signal-artwork.png', label: 'Original PNG', note: 'Fictional Launch Kit example. Generated background with type composed locally.' },
    },
    {
      title: 'Night Signal music cover',
      image: {
        src: '/launch-kit/cards/night-signal-music.png', width: 1200, height: 630,
        alt: 'Night Signal’s fictional music cover.',
      },
      href: launchKit + '/profile.html?example=night-signal-music', action: 'Open editable cover',
      description: 'Start with a music cover and give the illustration room beside the title.',
      source: {
        href: '/launch-kit/cards/night-signal-music.png', label: 'Original PNG',
        note: 'Fictional Launch Kit music cover.',
      },
    },
    {
      title: 'River',
      image: { src: '/launch-kit/cards/river-typography.png', width: 1200, height: 630, alt: 'The River cover built from type and flat colour.' },
      href: launchKit + '/profile.html?example=river-typography', action: 'Open editable cover',
      description: 'A name and short introduction sit against a simple colour palette.',
      source: { href: '/launch-kit/cards/river-typography.png', label: 'Original PNG', note: 'Fictional Launch Kit typography recipe.' },
    },
    {
      title: 'Field Notes',
      image: { src: '/launch-kit/cards/field-notes-editorial.png', width: 1200, height: 630, alt: 'Green geometric hills and a pale sun above a cream Field Notes title block.' },
      href: launchKit + '/profile.html?example=field-notes-editorial', action: 'Open editable cover',
      description: 'An illustrated horizon sits above a clean text block. The banner and the words can change independently.',
      source: { href: '/launch-kit/cards/field-notes-editorial.png', label: 'Original PNG', note: 'Fictional Launch Kit editorial recipe with a geometric landscape.' },
    },
  ],
};

const printShopPress = {
  src: '/paperwork/press-20261024.webp', width: 1152, height: 768,
  alt: 'Orange stamp press and pencil arm marking a form.',
};
const printShop: ShareExample = {
  id: 'print-shop',
  title: 'The Print Shop',
  description: 'An ink-textured press, the working PDF editor and a finished fictional form.',
  href: '/demo/examples/print-shop',
  lead: printShopPress,
  items: [
    {
      title: 'The Paperwork press',
      image: printShopPress, href: '/paperwork', action: 'See the Paperwork story',
      description: 'The orange press illustrates Paperwork’s print-shop identity: writing on a page and marking it finished.',
      source: { href: '/paperwork/press-20261024.webp', label: 'Original illustration', note: 'Published Paperwork artwork from the owner-selected print-shop direction.' },
    },
    {
      title: 'At the workbench',
      image: { src: '/paperwork/editor-20261024-printshop.webp', width: 1440, height: 1100, alt: 'Paperwork editor with a fictional lab form and editing tools visible.' },
      href: paperwork.origin + '/?sample=lab', action: 'Open the fictional sample',
      description: 'Try the form in the live editor. Its controls and additions stay in the browser while you work.',
      source: { href: 'https://github.com/loftwah/app-composer/blob/main/docs/paperwork-acceptance.md', label: 'Paperwork acceptance record', note: 'Capture of the working editor with the fictional lab form, 24 October 2026.' },
    },
    {
      title: 'A finished form',
      image: { src: '/paperwork/lab-page-20261112.webp', width: 708, height: 1000, alt: 'First page of the completed fictional form, showing filled fields and a checked box.' },
      href: '/paperwork/lab-completed-20261024b.pdf', action: 'Open the finished PDF',
      description: 'Inspect the actual export from the editor. The four-page sample includes interactive field values, handwriting and a demonstration signature.',
      source: { href: 'https://github.com/loftwah/app-composer/blob/main/docs/paperwork-acceptance.md', label: 'Paperwork acceptance record', note: 'First-page render from the published fictional PDF. The original remains available.' },
    },
  ],
};

const rehearsalCover = {
  src: '/articles/free-first-rehearsal-20261127.jpg', width: 1200, height: 630,
  alt: 'Two Cloudflare app trials. App Composer’s operator rehearsal pairs a Paperwork capture with a Prints illustration.',
};

const firstAppRehearsal: ShareExample = {
  id: 'first-app-rehearsal',
  title: 'Two Cloudflare app trials',
  description: 'A live PDF recovery, a local app remix and a retained Workers AI original from an operator rehearsal.',
  href: '/demo/examples/first-app-rehearsal',
  lead: rehearsalCover,
  items: [
    {
      title: 'Share the rehearsal',
      image: rehearsalCover,
      href: rehearsalCover.src, action: 'Download the link cover', download: true,
      description: 'A wide App Composer card for the workshop results.',
      source: { href: '/articles/cloudflare-app-rehearsal', label: 'Run notes', note: 'Composer campaign layout using a live reference capture and the published Prints illustration.' },
    },
    {
      title: 'A fictional PDF, edited and reopened',
      image: { src: '/articles/paperwork-rehearsal-20261127.webp', width: 1440, height: 900, alt: 'Paperwork showing a native form field after reopening the saved fictional lab report.' },
      href: paperwork.origin + '/?sample=lab', action: 'Try the live sample',
      description: 'Fill a field, save a copy and reopen it in Paperwork. The editing happens in your browser.',
      source: { href: '/benchmarks#free-first-01', label: 'Benchmark Studio receipt', note: 'Live captured Paperwork reference, 27 November 2026.' },
    },
    {
      title: 'Club Forms with the follow-up instruction',
      image: { src: '/articles/club-forms-followup-20261127.webp', width: 1440, height: 900, alt: 'The local Club Forms opening screen tells members to save the completed PDF and bring it to the workshop.' },
      href: '/init/paperwork', action: 'Configure a copy in Init',
      description: 'Reuse the configured editor and tell club members what to do with the finished PDF.',
      source: { href: paperwork.repository + '/tree/' + freeFirstRehearsal.static.source, label: 'Rehearsal source', note: 'Capture of the separate local remix.' },
    },
    {
      title: 'The retained Prints illustration',
      image: { src: '/articles/workers-ai-original-20261126.jpg', width: 1200, height: 630, alt: 'Orange workshop press producing a blue print and paper slip.' },
      href: '/articles/workers-ai-to-original', action: 'Trace the original file',
      description: 'See how Workers AI output was retained and exported from Prints.',
      source: { href: 'https://github.com/loftwah/app-composer/issues/997#issuecomment-7162591975', label: 'Owner-run evidence', note: 'Published App Composer illustration using Lucid Origin.' },
    },
  ],
};

const searchCover = {
  src: '/articles/agent-search-01-20261127.jpg', width: 1200, height: 630,
  alt: 'Benchmarks Studio showing the search form and three Codex comparison arms.',
};

const agentSearchExample: ShareExample = {
  id: 'agent-search-01',
  title: 'Can AI agents find our website faster?',
  description: 'Codex, OpenCode and 72 sessions across three ways to browse public documentation.',
  href: '/demo/examples/agent-search-01',
  lead: searchCover,
  items: [
    {
      title: 'Try the retrieved documentation',
      image: searchCover,
      href: '/benchmarks#agent-search-01',
      action: 'Try the live endpoint and compare',
      description: 'Open the Markdown reply and inspect the coding-agent requests and citations.',
      source: { href: '/benchmarks/agent-search-01/results.json', label: 'Run results', note: 'Observed sessions against the recorded production build.' },
    },
    {
      title: 'Download the link cover',
      image: searchCover,
      href: searchCover.src,
      action: 'Download JPEG',
      download: true,
      description: 'A capture of the Benchmarks Studio release preview with the measured results.',
      source: { href: '/articles/cloudflare-search-for-agents', label: 'Developer article', note: 'Methods, findings and reproducible commands.' },
    },
  ],
};

const animateCover = {
  src: '/benchmarks/animate-01/cover.jpg', width: 1200, height: 630,
  alt: 'A close crop of Get Ready with Cursor selected and the Copy agent handoff button.',
};

const animateExample: ShareExample = {
  id: 'animate-01',
  title: 'A tiny film you can rebuild',
  description: 'Watch a real App Composer handoff, the live Hello reference and the proof behind the film.',
  href: '/demo/examples/animate-01',
  lead: animateCover,
  items: [
    {
      title: 'Watch Dispatch',
      image: animateCover,
      href: '/articles/rebuild-a-tiny-film',
      action: 'Play the film and read the comparison',
      description: 'A 15-second film, two visual approaches and a title edit checked frame by frame.',
      source: { href: '/benchmarks#animate-01', label: 'Benchmarks Studio', note: 'Timed local builds, decoded hashes and editable sources.' },
    },
  ],
};

const raceCover = {
  src: '/articles/tool-call-race/cover.jpg', width: 1200, height: 630,
  alt: 'One call, two reads. The manifest branches to the QA and programmer files.',
};
const toolCallRace: ShareExample = {
  id: 'tool-call-race',
  title: 'Tool Call Race',
  description: 'Watch the race, download the short and compare eight recorded attempts at two catalogue jobs.',
  href: '/demo/examples/tool-call-race',
  lead: raceCover,
  items: [
    {
      title: 'Run the two traces side by side',
      image: raceCover, href: '/benchmarks/tool-call-race', action: 'Open the replay',
      description: 'Follow each recorded tool call, page read and model step. The fastest run finished in 20.95 seconds.',
      source: { href: '/articles/one-call-many-reads', label: 'Read the experiment', note: 'The raw answer from that run failed a plain JSON parse.' },
    },
    {
      title: 'Find the two missing labels',
      image: raceCover, href: '/benchmarks/tool-call-race/six-packs', action: 'Replay the six-document task',
      description: 'One program returned shorter excerpts and lost the last field in two role documents.',
      source: { href: '/benchmarks/tool-call-race/six-packs.json', label: 'Download the four traces', note: 'Every run read the same 58,388 bytes from the catalogue.' },
    },
    {
      title: 'Take the link cover',
      image: { src: '/articles/tool-call-race/directions.webp', width: 1110, height: 233, alt: 'Three cover studies: a speedway poster, a read log and the selected branching map.' },
      href: raceCover.src, action: 'Download the cover', download: true,
      description: 'The selected map shows the two documents read inside a single execute call.',
      source: { href: 'https://github.com/loftwah/app-composer/tree/main/.artwork/tool-call-race', label: 'Cover sources and comparison', note: 'Three original compositions compared at feed size. The map led both orderings in the Clef review.' },
    },
  ],
};

const eventTraysPath = '/diagrams/event-trays';
const tenantTrays = eventTrayDiagrams["tenant-trays"];
const arrivalOrder = eventTrayDiagrams["arrival-order"];
const eventTrays: ShareExample = {
  id: eventTrayExample.id,
  title: 'Four deliveries, two trays',
  description: 'Show a duplicate event, separate tenants and trace queue time with editable LDraw diagrams.',
  href: eventTrayExample.path,
  facets: ['Linkarooie', 'Labelled diagrams', 'Local rendering', 'US$0 provider charge for the diagrams', 'Clef Flash readback'],
  lead: tenantTrays,
  items: [
    {
      title: 'Group by tenant',
      image: tenantTrays,
      href: tenantTrays.editable,
      action: 'Download the editable trays',
      download: true,
      description: 'Keep each tenant’s deliveries together and show arrival order with small numbers.',
      exerciseHref: '/depot-academy/linkarooie#ci',
      source: { href: '/articles/depot-agent-feedback-loop#four-deliveries', label: 'See it in the article', note: 'Original illustration of the fictional Linkarooie exercise.' },
    },
    {
      title: 'Group by arrival order',
      image: arrivalOrder,
      href: arrivalOrder.editable,
      action: 'Download the editable sequence',
      download: true,
      description: 'Read the same four deliveries from left to right.',
      source: { href: eventTraysPath + '/recipe.json', label: 'Open the recipe', note: 'Compare both treatments with the same four events.' },
    },
    {
      title: 'Show where the time goes',
      image: {
        src: eventTraysPath + '/depot-queue-v1.png', width: 1056, height: 696,
        alt: '8 seconds waiting plus 12 seconds running makes 20 seconds elapsed.',
      },
      href: eventTraysPath + '/depot-queue-v1.excalidraw',
      action: 'Download the editable queue diagram',
      download: true,
      description: 'Apply the same labelled groups to waiting and running in the Depot fixture.',
      source: { href: '/articles/depot-agent-feedback-loop#queue-time-diagram', label: 'Try the queue fixture', note: 'Synthetic teaching inputs.' },
    },
  ],
};

const hostileSource = '/recipes/hostile-waveform';
const loftwahfmCover = {
  src: '/brand/portfolio/loftwahfm-20261117.jpg', width: 760, height: 760,
  alt: 'LoftwahFM illustration of a record below a coloured waveform.',
};
const hostileSignal: ShareExample = {
  ...hostileWaveform,
  lead: loftwahfmCover,
  facets: ['LoftwahFM', 'FFmpeg', 'RMS and peak', 'Quiet intro', 'Still waveform'],
  items: [
    {
      title: 'Measure the recording',
      image: loftwahfmCover,
      description: 'The script measures RMS and peak in 200 ms windows. Both read 0% at 0:00. At 0:05, RMS is 11% and peak is 43%.',
      href: hostileSource + '/measure.py',
      action: 'Download the measurement script',
      download: true,
      source: {
        href: hostileSource + '/hostile-v1.json',
        label: 'Open the measured data',
        note: 'The waveform follows playback in the locally installed Apple silicon build. Still mode keeps the shape fixed.',
      },
      related: [
        { href: 'https://github.com/loftwah/loftwahfm/issues/425#issuecomment-7463876372', label: 'Mac verification (LoftwahFM members)' },
        { href: 'https://fm.loftwah.com/radio?station=night-signal', label: 'Listen to Night Signal on the web' },
      ],
    },
  ],
};

export const shareExamples = [eventTrays, hostileSignal, toolCallRace, animateExample, agentSearchExample, firstAppRehearsal, signalAndType, printShop];


// Old pages and their tool names still open the same public examples.
export function legacyExampleDestination(id: string | undefined): string | null {
  if (!id) return '/demo/examples';
  if (id === 'creator-hub') return '/release/profile-and-guestbook';
  const exampleId = id === 'paperwork' ? 'print-shop' : id === 'launch-kit' ? 'signal-and-type' : id;
  return shareExamples.find((example) => example.id === exampleId)?.href ?? null;
}
