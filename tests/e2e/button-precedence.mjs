import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const origin = process.argv[2] ?? 'https://composer.loftwah.com/';
const paths = [
  '/', '/discover', '/prompts', '/manage', '/me', '/create', '/learn', '/apps',
  '/launch-kit', '/activity', '/spin', '/init', '/share', '/ready', '/setup',
  '/media-studio', '/projects', '/guide', '/appearance',
];

async function inspect(path) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200, path);
    const ready = {
      '/activity': '.ex-player button',
      '/prompts': '[data-copy-template]',
      '/me': '.member-actions button',
      '/spin': '[data-spin-now]:enabled',
      '/apps': '.entry-open',
      '/init': '#copy',
    };
    await page.locator(ready[path] ?? '.site-header').first().waitFor({ state: 'visible' });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const errors = await page.evaluate(() => {
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('horizontal overflow');
        for (const el of document.querySelectorAll('a.button, a.home-button, button, summary')) {
          if (!el.getClientRects().length || el.hasAttribute('download')) continue;
          const label = el.innerText.trim();
          const icons = [...el.querySelectorAll('svg.lucide')].filter(svg => svg.getBoundingClientRect().width);
          if (el.matches('.site-account,.apps-trigger') && !label) {
            if (icons.length !== 1 || !el.ariaLabel) issues.push('compact header control');
            continue;
          }
          if (!label) continue;
          const opens = el.matches('a, .apps-trigger, [data-share], [data-page-native], .gallery-apply, .directory-filters summary, .setup-options summary, .app-settings summary, #project-direction summary, .ex-actions:not(.ex-sections) button:not(.ex-copy)') &&
            (!el.closest('.ex') || ['Music detail', 'Studio detail', 'Coverage'].includes(label));
          const action = /^(Copy |Download |Save |Reset|Refresh |Clear all|CSV$|Use 4.2s|Start a fresh draft|Add a card|Play chart)/.test(label)
            || el.matches('.ex-presets button, .ex-tools button');
          function hasTextBesideIcon(before) {
            const range = document.createRange();
            range.selectNodeContents(el);
            if (before) range.setEndBefore(icons[0]);
            else range.setStartAfter(icons[0]);
            return Boolean(range.toString().trim());
          }
          if (opens) {
            if (icons.length !== 1 || !icons[0].matches('[class*="lucide-chevron-"]') || hasTextBesideIcon(false))
              issues.push(label + ' needs a trailing chevron');
          } else if (action && (icons.length !== 1 || hasTextBesideIcon(true) || icons[0].matches('[class*="lucide-chevron-"]'))) {
            issues.push(label + ' needs a leading icon');
          } else if (['Use this starting point', 'Press the sample'].includes(label) && icons.length) {
            issues.push(label + ' should be plain');
          }
        }
        return issues;
      });
      assert.deepEqual(errors, [], path + ' at ' + width + 'px ' + errors.join(', '));
    }
    console.log('Passed', path);
  } finally {
    await page.close();
  }
}

try {
  const failures = [];
  for (let i = 0; i < paths.length; i += 3) {
    const results = await Promise.allSettled(paths.slice(i, i + 3).map(inspect));
    for (const result of results) if (result.status === 'rejected') failures.push(result.reason);
  }
  if (failures.length) throw new AggregateError(failures, 'Button checks failed');
} finally {
  await browser.close();
}
