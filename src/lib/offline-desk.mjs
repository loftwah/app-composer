// Serve the file as a download so edge HTML rewriting cannot alter an offline show.
/** @param {string} html */
export function offlineDesk(html) {
  return new Response(html, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="Build-Desk.html"',
      'Cache-Control': 'no-transform',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
