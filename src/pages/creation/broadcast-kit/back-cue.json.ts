import asset from '../../../data/broadcast-kit-back-cue.json';

export const prerender = true;

export function GET() {
  return Response.json(asset);
}
