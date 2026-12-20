"""Read public pages. Keep reproducible measurements without storing source copy."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from datetime import datetime, timezone
import json
import subprocess
import time

PAGES = {
    "anomaly": "https://anoma.ly/",
    "product": "https://opencode.ai/",
    "companyFacts": "https://opencode.ai/press",
    "publicData": "https://opencode.ai/data",
    "subscription": "https://opencode.ai/console/go",
    "releaseNotes": "https://opencode.ai/changelog",
    "share": "https://opencode.ai/docs/share/",
    "directory": "https://www.ycombinator.com/companies/opencode",
    "claudeCode": "https://claude.com/product/claude-code",
    "copilot": "https://github.com/features/copilot/plans",
    "marketing": "https://alexandria.firecrawl.dev/go/marketing-teardown",
    "growth": "https://alexandria.firecrawl.dev/go/growth-teardown",
    "marketingRelease": "https://www.firecrawl.dev/changelog/marketing-teardown-skill",
    "growthRelease": "https://www.firecrawl.dev/changelog/growth-teardown-skill",
    "repo": "https://api.github.com/repos/anomalyco/opencode",
}
HOSTS = {"opencode.ai", "anoma.ly", "github.com", "www.instagram.com", "rebase.tv",
         "sst.dev", "opentui.com", "models.dev", "opentunnel.xyz", "alexandria.firecrawl.dev"}

class Page(HTMLParser):
    def __init__(self, url):
        super().__init__()
        self.url = url
        self.links, self.text = set(), []
        self.skip = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip = True
        if tag == "a" and (href := dict(attrs).get("href")):
            absolute = urljoin(self.url, href)
            if urlsplit(absolute).scheme in ("https", "http"):
                self.links.add(absolute)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = False

    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)

def measure(item):
    key, url = item
    start = time.monotonic()
    result = {"page": key, "url": url}
    try:
        # A redirect is a result. Never follow destinations from a document.
        raw = subprocess.check_output(["curl","-q","-sS","--max-time","20",
            "--max-filesize","8000000","--write-out","\n%{http_code}",url],
            timeout=24,stderr=subprocess.DEVNULL)
        body, code = raw.rsplit(b"\n",1)
        result["status"] = int(code)
        if code == b"200" and key=="repo":
            repo = json.loads(body)
            result.update({k:repo[k] for k in ("id","created_at","stargazers_count","forks_count")})
        elif code == b"200":
            page = Page(url)
            page.feed(body.decode())
            text = " ".join(" ".join(page.text).split())
            result["textSha256"] = sha256(text.encode()).hexdigest()
            result["links"] = len(page.links)
            result["observedHosts"] = sorted({urlsplit(link).hostname for link in page.links} & HOSTS)
    except (ValueError,KeyError,subprocess.SubprocessError) as failure:
        result["error"] = type(failure).__name__
    result["ms"] = round((time.monotonic()-start)*1000)
    result["utc"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return result

if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=4) as executor:
        print(json.dumps(list(executor.map(measure,PAGES.items())),indent=2))
