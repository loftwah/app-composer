export function withBenchmarkPack(path: string, id = document.querySelector<HTMLElement>('.bench-nav')?.dataset.selectedPack) {
  if (!id) return path;
  const url = new URL(path, location.href);
  url.searchParams.set('pack', id);
  return url.pathname + url.search + url.hash;
}

export function retainBenchmarkPack(id: string) {
  const nav = document.querySelector<HTMLElement>('.bench-nav');
  const current = nav?.querySelector<HTMLElement>('[data-current-pack]');
  if (!nav || !current) return;
  nav.dataset.selectedPack = id;
  current.hidden = false;
  current.textContent = id;
  const destinations = new Set(Array.from(nav.querySelectorAll('a'), link => link.pathname));
  for (const link of document.querySelectorAll<HTMLAnchorElement>('main a[href^="/benchmarks"], .bench-nav a')) {
    if (link.hasAttribute('download') || !destinations.has(link.pathname)) continue;
    link.href = withBenchmarkPack(link.href, id);
  }
}
