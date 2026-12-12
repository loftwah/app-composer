import asset from '../../../data/broadcast-kit-womp.json';

export const prerender = true;

export function GET() {
  return Response.json(asset);
}
