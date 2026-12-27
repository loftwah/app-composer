import asset from '../../../data/broadcast-kit-lock-to-frame.json';

export const prerender = true;

export function GET() {
  return Response.json(asset);
}
