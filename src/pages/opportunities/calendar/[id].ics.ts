import type { APIRoute } from 'astro';
import { opportunities, opportunityCalendarDates, opportunityPath } from '../../../lib/opportunities';
import { publicPageCanonical } from '../../../lib/public-pages.mjs';
import { escapeIcsText, foldIcsLine, icsUtcTimestamp } from '../../../lib/share-calendar';

export const GET: APIRoute = ({ params, url }) => {
  const item = opportunities().find(record => record.id === params.id);
  const now = Date.now();
  const slot = item && opportunityCalendarDates(item, now).find(({ kind }) => kind === url.searchParams.get('kind'));
  if (!item || !slot) return new Response('Calendar date unavailable', {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  });

  const canonical = publicPageCanonical(opportunityPath(item.id));
  const title = slot.kind === 'deadline' ? `Deadline: ${item.title}` : item.title;
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Maestro//AI Opportunities//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:opportunity-${item.id}-${slot.kind}@composer.loftwah.com`,
    `DTSTAMP:${icsUtcTimestamp(new Date(now))}`,
    `DTSTART:${icsUtcTimestamp(slot.date)}`,
    ...(slot.end ? [`DTEND:${icsUtcTimestamp(slot.end)}`] : []),
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(item.source)}`,
    `URL:${canonical.href}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(foldIcsLine).join('\r\n') + '\r\n';

  return new Response(body, { headers: {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': `attachment; filename="${item.id}-${slot.kind}.ics"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  }});
};
