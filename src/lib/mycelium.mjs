export const story = {
  path: '/articles/mycelium',
  title: 'What can you build with a shit computer?',
  description: 'We installed eleven little apps in Fungi. Try running an open mic from your phone, take the software home and see how far US$5 goes on Cloudflare.',
  published: '2026-12-29',
  cover: '/mycelium/cover.jpg',
  keywords: 'mycelium fungi oyster bonsai trellis bazaar remote computer personal software spin draw cloudflare costs calculator agent remix',
};

/**
 * @param {number} millions
 * @param {number} ms
 */
export function workersCost(millions, ms) {
  return { base: 5, requests: Math.max(0, millions - 10) * 0.30,
    cpu: Math.max(0, millions * ms - 30) * 0.02 };
}
