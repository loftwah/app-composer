import { filterOpportunities, opportunityPath, opportunityStatus, regions, staleOpportunity } from './opportunities.ts';
import { publicPageCanonical } from './public-pages.mjs';

export const regionalWidgetPath = '/widgets/regional-opportunities-v1.json';

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (text: string) => text.replace(/[&<>"']/g, char => entities[char]);

export function regionalWidget(region: string, now: number) {
  if (!Object.hasOwn(regions, region)) return null;
  const label = regions[region as keyof typeof regions];
  const params = new URLSearchParams({ region, sort: 'verified' });
  const entries = filterOpportunities(params, now).matches.filter(item => {
    const status = opportunityStatus(item, now);
    return !staleOpportunity(item, now) &&
      (status === 'open' || status === 'ongoing' || status === 'upcoming' ||
        (region === 'watch' && status === 'watch'));
  }).slice(0, 3).map(item => ({
    title: item.title,
    verifiedOn: item.verifiedOn,
    url: publicPageCanonical(opportunityPath(item.id)).href,
  }));
  const home = publicPageCanonical('/opportunities');
  home.searchParams.set('region', region);
  const feed = publicPageCanonical('/opportunities/feed.xml');
  feed.search = home.search;

  // Published copies cannot expire themselves. Date every entry and send readers
  // to its current brief instead of promising availability or linking to apply.
  const list = entries.length ? '<ul>\n' + entries.map(item =>
    '  <li><a href="' + escape(item.url) + '">' + escape(item.title) +
    '</a> · Source checked ' + escape(item.verifiedOn) + '</li>'
  ).join('\n') + '\n</ul>' : '<p>No recent checks to show.</p>';
  const html = [
    '<aside aria-label="AI opportunities">',
    '<strong>AI opportunities · ' + escape(label) + '</strong>',
    list,
    '<a href="' + escape(home.href) + '">Check the latest listings</a>',
    '</aside>',
  ].join('\n');
  return { version: 1, region, label, entries, directory: home.href, feed: feed.href, html };
}
