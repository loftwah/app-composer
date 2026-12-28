import { calendarEngine, melbournePublication } from '../../lib/calendar-day.ts';
import type { APIRoute } from 'astro';
import { categories, filterOpportunities, opportunityUpdates, opportunityFeedScope, opportunityPath, opportunityStatus, regions, staleOpportunity, statuses, validOpportunityScope, selectionError } from '../../lib/opportunities.ts';
import { publicPageCanonical } from '../../lib/public-pages.mjs';

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xml = (text: string) => text.replace(/[&<>"']/g, match => entities[match]);

export const GET: APIRoute = ({ url }) => {
  if (!validOpportunityScope(url.searchParams)) {
    return new Response(selectionError, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const now = Date.now();
  const scope = opportunityFeedScope(url.searchParams);
  const home = publicPageCanonical('/opportunities');
  home.search = scope.toString();
  const labels = [regions[scope.get('region') as keyof typeof regions], categories[scope.get('category') as keyof typeof categories]].filter(Boolean);
  const changes = url.searchParams.get('changes') === '1';
  if (changes) home.hash = 'changes';
  const title = ['Australian AI opportunities', ...labels, ...(changes ? ['Changes'] : [])].join(' · ');
  scope.set('show', 'all');
  const records = changes ? opportunityUpdates(scope, now) : filterOpportunities(scope, now).matches;
  records.sort((a, b) => b.updatedOn.localeCompare(a.updatedOn));
  const items = records.map(item => {
    const url = publicPageCanonical(opportunityPath(item.id)).href;
    const date = melbournePublication(item.updatedOn);
    const status = statuses[opportunityStatus(item, now)];
    const edition = item.editions?.at(-1);
    const history = edition ? ` Directory edition ${edition.revision.slice(0,8)} · ${url}#history` : '';
    const checked = `Source checked ${item.verifiedOn}${staleOpportunity(item, now) ? ' · Needs recheck' : ''}`;
    return `<item><title>${xml(item.title)}</title><link>${xml(url)}</link><guid>${xml(url)}</guid><pubDate>${date}</pubDate><description>${xml(`${status} · ${item.location}. ${item.summary} ${item.change ? item.change + ' ' : ''}${checked}. ${item.source}${history}`)}</description></item>`;
  }).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${xml(title)}</title><link>${xml(home.href)}</link><description>Verified opportunities and status changes.</description>${items}</channel></rss>\n`, {
    headers: { 'X-Calendar-Engine': calendarEngine, 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
