"""Read public catalogue fields only. Review the output before replacing the dated snapshot."""
import datetime
import html
import json
import re
import time
from urllib.request import Request, urlopen


def get(url):
    request = Request(url, headers={'User-Agent': 'Maestro-Plugin-Comparison/1.0 (+https://composer.loftwah.com)'})
    with urlopen(request, timeout=15) as response:
        raw = response.read(4_000_001)
        if len(raw) > 4_000_000 or response.url != url:
            raise ValueError('Inspect the response size or changed location manually')
        return raw.decode('utf-8')


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


url = 'https://api.wordpress.org/plugins/info/1.2/?action=query_plugins&request%5Bbrowse%5D=popular&request%5Bper_page%5D=20'
plugins = json.loads(get(url))['plugins']
sample = [{k: p[k] for k in ('slug', 'version', 'active_installs')} for p in plugins[:11]]
assert len(sample) == 11 and len({p['slug'] for p in sample}) == 11
output = dict(source=url, checked=now(), top=sample[:10], next=sample[10], candidates={})
for package in ('@moorage.dev/seo', '@masonjames.com/contact-forms', '@solspace.com/freeform',
                '@ecommerceave.com/emdash-stripe-checkout', '@eisbachcode.de/analytics'):
    time.sleep(1)
    page = 'https://plugins.emdashcms.com/plugins/' + package
    raw = get(page)
    schema = next(record for block in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', raw, re.S)
                  if 'softwareVersion' in (record := json.loads(block)))
    requests = [html.unescape(item) for item in re.findall(r'class="permission-label"[^>]*>([^<]+)<', raw)]
    assert requests
    output['candidates'][package] = dict(url=page, checked=now(), version=schema['softwareVersion'],
                                         licence=schema['license'], permissions=requests)
print(json.dumps(output, indent=2))
