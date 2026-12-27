import asset from '../../../data/broadcast-kit-edit-splice.json';

export const prerender = true;

export function GET() {
  return Response.json(asset);
}
