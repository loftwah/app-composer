import type { APIRoute } from 'astro';
import { preparationPack, opportunityAction, opportunityResults, opportunityPath, opportunityStatus, participationGuide, staleOpportunity, validOpportunityScope, selectionError } from '../../lib/opportunities.ts';
import { publicPageCanonical } from '../../lib/public-pages.mjs';

function boundedNumber(value: string | null, fallback: number, maximum: number) {
  return value && /^\d{1,6}$/.test(value) ? Math.min(Number(value), maximum) : fallback;
}

export const GET: APIRoute = ({ url }) => {
  if (!validOpportunityScope(url.searchParams)) {
    return Response.json({ error: selectionError }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const now = Date.now();
  const matches = opportunityResults(url.searchParams, now);
  // Keep collection reads small. Only a single unambiguous listing can supply a draft.
  const detail = url.searchParams.getAll('id').length === 1 && matches.length === 1;
  const pack = detail ? preparationPack(matches[0], now) : null;
  const offset = boundedNumber(url.searchParams.get('offset'), 0, 100_000);
  const limit = Math.max(1, boundedNumber(url.searchParams.get('limit'), 20, 50));
  // Publish only the same editorial fields readers can find in the directory.
  const items = matches.slice(offset, offset + limit).map(item => ({
    id: item.id,
    url: publicPageCanonical(opportunityPath(item.id)).href,
    title: item.title,
    organiser: item.organiser,
    region: item.region,
    location: item.location,
    category: item.category,
    status: opportunityStatus(item, now),
    summary: item.summary,
    eligibility: item.eligibility,
    terms: item.terms,
    source: item.source,
    action: opportunityAction(item, now),
    startsAt: item.startsAt,
    endsAt: item.endsAt,
    closesAt: item.closesAt ?? null,
    lastDay: item.lastDay ?? null,
    timeZone: 'Australia/Melbourne',
    firstListedOn: item.firstListedOn,
    change: item.change ?? null,
    editions: item.editions ?? [],
    draft: !detail ? undefined : pack ? {
      format: 'composer.opportunity-draft/1', listing: item.id, checked: item.verifiedOn, text: pack.text,
    } : null,
    proof: participationGuide(item, now),
    verifiedOn: item.verifiedOn,
    updatedOn: item.updatedOn,
    needsRecheck: staleOpportunity(item, now),
  }));

  return Response.json({
    schema: 'composer.opportunities/1',
    total: matches.length,
    offset,
    limit,
    nextOffset: offset + limit < matches.length ? offset + limit : null,
    items,
  }, { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
};
