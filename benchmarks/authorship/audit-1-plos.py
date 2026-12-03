#!/usr/bin/env python3
"""Select matched, archival PLOS ONE prose without any detector calls."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import html
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

DOMAINS = {
    "terrestrial-ecology": 'subject:Ecology AND title:(forest OR meadow OR grassland OR woodland OR prairie) AND -title:(malaria OR disease OR pathogen OR epidemic)',
    "language-cognition": 'subject:Linguistics AND title:(reading OR language OR vocabulary OR lexical OR sentence)',
    "transportation-research": 'title:("traffic flow" OR "public transport" OR "public transportation" OR "traffic congestion" OR "urban mobility" OR "road network" OR "road traffic" OR "vehicular traffic" OR "transportation network" OR "transportation cycling" OR "active travel" OR walkability OR commuting)',
}
EXCLUDED = {"0058020", "0161387", "0018694", "0038437", "0085295", "0020109", "0133253", "0015764", "0008934", "0016117", "0054165", "0075165"}
ROOT = "https://journals.plos.org/plosone/article"
TRANSPORT_TITLE = re.compile(r"\b(?:traffic(?:[ -](?:flow|congestion))?|transportation|transport network|public transport|urban mobility|road network|active travel|walkability|commuting|bicycle|cycling)\b", re.I)
TRANSPORT_EXCLUDED = re.compile(r"\b(?:retract\w*|mortal\w*|fatal\w*|accident\w*|crash\w*|injur\w*|disease\w*|noise|contagion|virus\w*|SARS|influenza|HIV|infect\w*|epidemi\w*|tuberculosis|malaria|dengue|myocardial|pollution|expos\w*|pregnan\w*|birth|biobank\w*|transcriptom\w*|mental disorders|health|patients|fatness|biomarkers)\b", re.I)
SEED = "maestro-authorship-archival-prose-v1"
DYE = re.compile(r"(?<=[.!?])(?:[”\")]*)?(?=\s+[A-Z“\"(]|$)")
ABBREVIATION = re.compile(r"(?:\b(?:e\.g|i\.e|et al|etc|vs|Fig|Figs|Dr|Mr|Mrs|Ms|Prof|Ref|Refs|No|vol|p|pp)|\b(?:[A-Za-z]\.)+[A-Za-z])\.$", re.I)


def digest(data):
    return sha256(data).hexdigest()


def fetch(url):
    request = Request(url, headers={"User-Agent": "MaestroAuthorshipResearch/2.0 (PLOS open-access public research corpus)"})
    with urlopen(request, timeout=15) as response:
        return response.read()


def flatten(element, *, inline=False):
    if element is None:
        return ""
    values = [element.text or ""]
    for child in element:
        skip_reference = child.tag == "xref" and child.attrib.get("ref-type") == "bibr"
        if not (inline and skip_reference):
            values.append(flatten(child, inline=inline))
        values.append(child.tail or "")
    return "".join(values)


def normalized(raw):
    return re.sub(r"\s+", " ", raw).strip()


def select_intro(body):
    sections = [node for node in body.findall("sec") if normalized(flatten(node.find("title"))).casefold() in {"introduction", "background"}]
    if len(sections) != 1:
        raise ValueError("missing unique Introduction or Background")
    section = sections[0]
    paragraphs = []
    for paragraph in section.findall("p"):
        for node in paragraph.iter():
            if node.tag in {"disp-quote", "disp-formula", "inline-formula", "graphic", "table-wrap", "list", "code", "preformat", "verse-group"}:
                raise ValueError("encountered non-prose or embedded quotation before cutoff")
        prose = normalized(flatten(paragraph, inline=True))
        # Remove spaces left before closing punctuation by withheld bibliography markers.
        prose = re.sub(r" +([.,;])", r"\1", prose)
        if prose:
            paragraphs.append(prose)
        prefix = "\n\n".join(paragraphs)
        for boundary in DYE.finditer(prefix):
            text = prefix[:boundary.end()].rstrip()
            count = len(text.split())
            if 180 <= count <= 220 and not ABBREVIATION.search(text.rstrip('”")')):
                return section, text
        if len(prefix.split()) > 220:
            raise ValueError("no eligible first-prefix sentence boundary")
    raise ValueError("Introduction too short")


def consider(domain, entry):
    doi = entry["id"]
    xml_url = f"{ROOT}/file?" + urlencode({"id": doi, "type": "manuscript"})
    raw = fetch(xml_url)
    doc = ET.fromstring(raw)
    metadata = doc.find("front/article-meta")
    if doc.get("article-type") != "research-article":
        raise ValueError("JATS does not confirm research article")
    if metadata.findtext("article-id[@pub-id-type='doi']") != doi:
        raise ValueError("JATS DOI mismatch")
    rights = metadata.find("permissions/license")
    if rights is None:
        raise ValueError("missing licence")
    notice = normalized(flatten(rights.find("license-p")))
    href = rights.get("{http://www.w3.org/1999/xlink}href")
    if "Creative Commons Attribution" not in notice or re.search(r"non.commercial|no.deriv|public domain", notice, re.I):
        raise ValueError("CC BY notice not confirmed")
    if href and not re.match(r"^https?://creativecommons\.org/licenses/by/(?:[0-9.]+/?)?$", href):
        raise ValueError("licence URL inconsistent with attribution-only")
    authors = []
    for contributor in metadata.findall("contrib-group/contrib[@contrib-type='author']"):
        person = contributor.find("name")
        if person is None:
            raise ValueError("author name not machine-readable")
        authors.append(normalized(f"{person.findtext('given-names', '')} {person.findtext('surname', '')}"))
    if not authors or not all(authors):
        raise ValueError("authors missing")
    date = next((element for element in metadata.findall("pub-date") if element.get("pub-type") == "epub"), None)
    if date is None:
        raise ValueError("JATS publication date missing")
    date_iso = f"{int(date.findtext('year')):04d}-{int(date.findtext('month')):02d}-{int(date.findtext('day')):02d}"
    if date_iso != entry["publication_date"][:10] or not ("2012-01-01" <= date_iso <= "2018-12-31"):
        raise ValueError("publication date mismatch or ineligible")
    title = normalized(flatten(metadata.find("title-group/article-title")))
    section, text = select_intro(doc.find("body"))
    return {
        "id": f"plos-{doi.rsplit('.', 1)[-1]}",
        "domain": domain,
        "doi": doi,
        "title": title,
        "sourceUrl": f"{ROOT}?id={doi}",
        "xmlUrl": xml_url,
        "sourceSha256": digest(raw),
        "publicationDate": date_iso,
        "authors": authors,
        "license": "Creative Commons Attribution (CC BY)",
        "licenseUrl": href,
        "licenseNotice": notice,
        "copyrightNotice": normalized(flatten(metadata.find("permissions/copyright-statement"))),
        "locator": {"section": normalized(flatten(section.find("title"))), "sectionId": section.get("id"), "normalizedCodePointStart": 0, "normalizedCodePointEnd": len(text)},
        "text": text,
        "wordCount": len(text.split()),
        "sha256": digest(text.encode()),
    }


def collect_domain(task):
    domain, query = task
    query = 'journal:"PLOS ONE" AND article_type:"Research Article" AND publication_date:[2012-01-01T00:00:00Z TO 2018-12-31T23:59:59Z] AND ' + query
    params = {"q": query,"fq": "doc_type:full", "fl": "id,title_display,publication_date,author_display", "rows": 80 if domain == "transportation-research" else 40, "wt": "json", "sort": "id asc"}
    search_url = "https://api.plos.org/search?" + urlencode(params)
    found = json.loads(fetch(search_url))["response"]
    ordered = sorted(found["docs"], key=lambda doc: digest(f"{SEED}/{domain}/{doc['id']}".encode()))
    accepted = []
    rejected = []
    seen_authors = set()
    for doc in ordered:
        doi = doc["id"]
        first_author = doc.get("author_display", [""])[0].strip().casefold()
        if not re.fullmatch(r"10\.1371/journal\.pone\.[0-9]+", doi) or doi.rsplit(".", 1)[-1] in EXCLUDED or not first_author or first_author in seen_authors:
            rejected.append({"doi": doi, "reason": "search metadata exclusion or repeated first author"})
            continue
        title = html.unescape(re.sub(r"<[^>]*>", "", doc.get("title_display", "")))
        if domain == "transportation-research" and (not TRANSPORT_TITLE.search(title) or TRANSPORT_EXCLUDED.search(title)):
            rejected.append({"doi": doi, "reason": "outside the transportation-planning title filter"})
            continue
        try:
            sample = consider(domain, doc)
        except Exception as error:
            rejected.append({"doi": doi, "reason": str(error)})
            continue
        accepted.append(sample)
        seen_authors.add(first_author)
        print(f"{domain} {len(accepted)}/11 {doi} {sample['wordCount']}w", file=sys.stderr, flush=True)
        if len(accepted) >= 11:
            break
    return domain, search_url, found["numFound"], [x["id"] for x in ordered], accepted, rejected


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with ThreadPoolExecutor(max_workers=3) as executor:
        outcomes = list(executor.map(collect_domain, DOMAINS.items()))
    corpus = []
    trace = []
    seen_ids, seen_first = set(), set()
    for domain, search_url, found, ranked, accepted, rejected in outcomes:
        selected = []
        for candidate in accepted:
            first = candidate["authors"][0].casefold()
            if candidate["doi"] in seen_ids or first in seen_first:
                continue
            seen_ids.add(candidate["doi"])
            seen_first.add(first)
            selected.append(candidate)
            if len(selected) == 10:
                break
        if len(selected) != 10:
            raise RuntimeError(f"Only {len(selected)} eligible articles in {domain}")
        corpus.extend(selected)
        trace.append({"domain": domain, "searchUrl": search_url, "searchResultCount": found, "rankedDois": ranked, "screenedOut": rejected})
    payload = {"schemaVersion": 1, "collectedAtUtc": datetime.now(timezone.utc).isoformat(), "selectionSeed": SEED, "sourceNote": "PLOS ONE JATS text with author and source attribution; no detector queried", "cohortCounts": dict(Counter(x["domain"] for x in corpus)), "candidates": corpus, "selectionTrace": trace}
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
