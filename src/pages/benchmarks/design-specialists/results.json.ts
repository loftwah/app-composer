import type { APIRoute } from 'astro';
import result from '../../../../benchmarks/design-specialists/result.json';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(JSON.stringify(result, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
