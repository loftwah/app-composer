import asset from '../../../data/broadcast-kit-talkback.json';

export const prerender = true;

export function GET() {
  return Response.json(asset);
}
