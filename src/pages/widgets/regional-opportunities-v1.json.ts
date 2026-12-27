import type { APIRoute } from 'astro';
import { regionalWidget } from '../../lib/opportunity-widget.ts';

export const GET: APIRoute = ({ url }) => {
  const choices = url.searchParams.getAll('region');
  const result = choices.length === 1 && regionalWidget(choices[0], Date.now());
  return Response.json(result || { error: 'Choose one listed region.' }, {
    status: result ? 200 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
};
