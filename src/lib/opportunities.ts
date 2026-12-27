import entries from '../editorial/opportunities/opportunities.json' with { type: 'json' };

export const regions = {
  'north-west': 'Sunbury and Melbourne north-west',
  melbourne: 'Greater Melbourne',
  victoria: 'Victoria',
  australia: 'Australia and remote',
  watch: 'International watch',
};
export const categories = {
  adoption: 'Small business and adoption', consulting: 'Consulting and procurement',
  challenge: 'Hackathons and challenges', community: 'Community programmes',
  funding: 'Funding and startup support', meetup: 'Meetups and events',
};
export const statuses = {
  open: 'Open', ongoing: 'Ongoing', upcoming: 'Upcoming', watch: 'Watch',
  withdrawn: 'Withdrawn', paused: 'Paused', past: 'Past event', closed: 'Closed',
};
export type Opportunity = (typeof entries)[number];
const day = 86_400_000;
const freshnessDays = 30;
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit' });

export function opportunityStatus(record: Opportunity, now: number): keyof typeof statuses {
  if (record.status === 'withdrawn') return 'withdrawn';
  if (record.endsAt && Date.parse(record.endsAt) <= now) return 'past';
  if (record.closesAt && Date.parse(record.closesAt) <= now) return 'closed';
  if (record.lastDay && today.format(now) > record.lastDay) return 'closed';
  return record.status as keyof typeof statuses;
}

export function staleOpportunity(record: Opportunity, now: number) {
  const reviewBy = new Date(Date.parse(record.verifiedOn) + freshnessDays * day).toISOString().slice(0, 10);
  return today.format(now) > reviewBy;
}

const sourceDate = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' });
const melbourneDate = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Melbourne' });
const melbourneDateTime = new Intl.DateTimeFormat('en-AU', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Australia/Melbourne' });

export function opportunityDate(date: string) {
  return sourceDate.format(new Date(date));
}

export function opportunityCalendarDates(record: Opportunity, now: number) {
  if (!actionable.has(opportunityStatus(record, now)) || staleOpportunity(record, now)) return [];
  return [
    { kind: 'deadline', date: record.closesAt, end: undefined },
    { kind: 'event', date: record.startsAt, end: record.endsAt || undefined },
  ].flatMap(({ kind, date, end }) => date && Date.parse(date) > now ? [{ kind, date, end }] : []);
}

export function opportunityShortDate(date: string) {
  return melbourneDate.format(new Date(date));
}

export function opportunityDateTime(date: string) {
  return melbourneDateTime.format(new Date(date));
}

export function opportunities() {
  return entries;
}

export function opportunityPath(id: string) {
  return '/opportunities/' + id;
}

// Feed subscriptions follow public region and type choices. A one-off search
// or visibility setting does not become part of the subscription address.
export function opportunityFeedScope(input: URLSearchParams) {
  const scope = new URLSearchParams();
  const region = input.get('region') ?? '';
  const category = input.get('category') ?? '';
  if (Object.hasOwn(regions, region)) scope.set('region', region);
  if (Object.hasOwn(categories, category)) scope.set('category', category);
  return scope;
}

// A blank selection is normal in the directory's GET form. Published links
// omit it. Never turn a mistyped or repeated selection into a wider feed.
export function validOpportunityScope(input: URLSearchParams, form = false) {
  for (const [key, choices] of [['region', regions], ['category', categories]] as const) {
    const values = input.getAll(key);
    if (values.length > 1) return false;
    if (values.length && !(form && values[0] === '') && !Object.hasOwn(choices, values[0])) return false;
  }
  const flags = input.getAll('changes');
  return !flags.length || (flags.length === 1 && ['0', '1'].includes(flags[0]));
}

export const selectionError = 'Choose a single listed region and type, or omit either filter. Use changes=1 for updates only.';

const actionable = new Set(['open', 'ongoing', 'upcoming']);
export function participationGuide(record: Opportunity, now: number) {
  if (!record.proof || staleOpportunity(record, now) || !actionable.has(opportunityStatus(record, now))) return null;
  const { required, evidence, missing, experiment, next } = record.proof;
  return { required, evidence, missing, experiment, next };
}

export function opportunityNextDate(record: Opportunity, now: number) {
  return opportunityCalendarDates(record, now).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0] ?? null;
}

export function filterOpportunities(params: URLSearchParams, now: number) {
  const q = (params.get('q') ?? '').trim().slice(0, 120);
  const region = params.get('region') ?? '';
  const category = params.get('category') ?? '';
  const show = params.get('show') === 'all' ? 'all' : 'current';
  const sortParam = params.get('sort');
  const sort = sortParam === 'date' || sortParam === 'verified' || sortParam === 'deadline' ? sortParam : 'local';
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rank = Object.keys(regions);
  const deadline = (item: Opportunity) => opportunityStatus(item, now) === 'open'
    ? item.closesAt ?? item.lastDay ?? '9999' : '9999';
  const matches = entries.filter(record => {
    if (show === 'current' && region !== 'watch' && !actionable.has(opportunityStatus(record, now))) return false;
    if ((region && record.region !== region) || (category && record.category !== category)) return false;
    const search = [record.title, record.organiser, record.location, record.summary, record.eligibility, record.terms, ...Object.values(record.proof ?? {})].join(' ').toLowerCase();
    return words.every(word => search.includes(word));
  }).sort((a, b) => {
    const eventOrder = (a.startsAt ?? '9999').localeCompare(b.startsAt ?? '9999');
    const deadlineOrder = deadline(a).localeCompare(deadline(b));
    const verifiedOrder = b.verifiedOn.localeCompare(a.verifiedOn);
    return (sort === 'date' ? eventOrder : sort === 'verified' ? verifiedOrder : sort === 'deadline' ? deadlineOrder : 0) ||
      rank.indexOf(a.region) - rank.indexOf(b.region) || verifiedOrder || a.title.localeCompare(b.title);
  });
  return { matches, q, region, category, sort, show };
}

// Use the same freshness and eligibility window as the on-page guide.
export function preparationPack(item: Opportunity, now: number) {
  const guide = participationGuide(item, now);
  if (!guide) return null;
  const phone = item.id === 'twilio-voice-ai';
  const lesson = item.id === 'elevenlabs-ambassador';
  const example = phone || lesson;
  const effort = phone ? 'Allow 30 minutes to map the call and list the recordings you still need.'
    : lesson ? 'Allow 30 minutes to outline a lesson and write the first exercise.'
    : 'Allow 15 minutes to draft your first example and list what you still need.';
  const outline = [
    item.title,
    'Source checked ' + item.verifiedOn + ' · ' + item.source,
    'Check eligibility and dates again before applying.',
    item.eligibility, item.terms,
    'What the organiser asks for', guide.required,
    'Build brief', guide.experiment,
    'Starting point', guide.evidence,
    ...(example ? [
      'Published example · https://maestro.loftwah.com/talk-to-loftwah',
      'Test notes · https://maestro.loftwah.com/articles/i-gave-my-ai-voice-a-job',
      phone ? 'The example runs in a browser. A recorded phone call is still missing.'
        : 'The example includes text simulations. A learner still needs to try the lesson.',
    ] : []),
    'Evidence to gather', guide.missing,
    'Preparation estimate', effort,
    'Application outline',
    'Who needs this and what are they trying to do?',
    'What can the reviewer try? Include a link and one step to repeat.',
    'What did you observe? List any limits and unfinished work.',
    'Next step', guide.next,
  ];
  return { example, effort, text: outline.join('\n\n') };
}

// A subscription follows the region and category, never a reader's search or draft.
export function opportunityUpdates(input: URLSearchParams, now: number) {
  const scope = opportunityFeedScope(input);
  scope.set('show', 'all');
  return filterOpportunities(scope, now).matches.filter(item => item.change?.trim())
    .sort((a, b) => b.updatedOn.localeCompare(a.updatedOn) || a.id.localeCompare(b.id));
}

export function opportunityResults(input: URLSearchParams, now: number) {
  const records = filterOpportunities(input, now).matches;
  const id = input.get('id');
  const changes = input.get('changes') === '1';
  return records.filter(item => (id === null || item.id === id) && (!changes || item.change?.trim()));
}

export function opportunityAction(item: Opportunity, now: number) {
  return actionable.has(opportunityStatus(item, now)) && !staleOpportunity(item, now)
    ? item.action ?? null : null;
}
