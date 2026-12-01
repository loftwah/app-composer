import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = () => {
  const workersBuild = process.env.WORKERS_CI === '1';
  const commit = workersBuild ? process.env.WORKERS_CI_COMMIT_SHA ?? '' : null;
  if (commit !== null && !/^[a-f0-9]{40}$/.test(commit)) {
    throw new Error('Workers Builds must provide its full WORKERS_CI_COMMIT_SHA. Check the build variables and retry.');
  }
  return Response.json({ commit });
};
