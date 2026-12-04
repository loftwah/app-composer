import example from '../../../data/release-promotion-maestro.json' with { type: 'json' };

export const prerender = true;

export function GET() {
  return Response.json(example);
}
