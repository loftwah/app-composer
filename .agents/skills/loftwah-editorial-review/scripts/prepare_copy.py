#!/usr/bin/env python3
"""Write exact reader prose, an RTF transport and a local input receipt."""
import argparse
import hashlib
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re


def markdown_prose(markdown):
    without_code = re.sub(
        r"(?ms)^[ \t]*(```+|~~~+)[^\n]*\n.*?^[ \t]*\1[ \t]*$",
        "",
        markdown,
    )
    without_comments = re.sub(r"<!--.*?-->", "", without_code, flags=re.S)
    without_references = re.sub(
        r"(?m)^\s*\[[^\]]+\]:\s*https?://.*$", "", without_comments
    )
    text = re.sub(r"!?\[([^\]]+)\]\([^\n)]*\)", r"\1", without_references)
    text = re.sub(r"\[([^\]\n]+)\]\[[^\]\n]*\]", r"\1", text)
    text = re.sub(r"<[^>\n]+>|https?://[^\s>]+", "", text)
    text = re.sub(r"(?m)^\s*\|?[ :|-]{3,}\|?\s*$", "", text)
    text = re.sub(r"(?m)^\s{0,3}(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?)", "", text)
    text = text.replace("**", "").replace("`", "").replace("|", "  ")
    return unescape(re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", text)).strip()


class MaestroArticleParser(HTMLParser):
    """Collect the reader prose from the Maestro Article layout."""

    void = set("area base br col embed hr img input link meta param source track wbr".split())
    skipped = set("style script pre video audio svg noscript button".split())
    blocks = set("h1 h2 h3 h4 p li time figcaption summary td th blockquote".split())

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.lines = []
        self.fragments = []
        self.article_count = 0

    def flush(self):
        line = " ".join("".join(self.fragments).split())
        if line:
            self.lines.append(line)
        self.fragments.clear()

    def handle_starttag(self, tag, attrs):
        if tag in self.void:
            return
        attributes = dict(attrs)
        classes = (attributes.get("class") or "").split()
        _, parent_in_article, parent_skipped = self.stack[-1] if self.stack else ("", False, False)
        is_article = tag == "article" and "field-note" in classes
        in_article = parent_in_article or is_article
        skipped = (
            parent_skipped or tag in self.skipped or "hidden" in attributes
            or attributes.get("aria-hidden") == "true" or "back" in classes
        )
        self.article_count += int(is_article)
        self.stack.append((tag, in_article, skipped))
        if in_article and not skipped and tag in self.blocks:
            self.flush()

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            name, in_article, skipped = self.stack[index]
            if name == tag:
                if in_article and not skipped and tag in self.blocks:
                    self.flush()
                del self.stack[index:]
                return

    def handle_data(self, data):
        if self.stack:
            _, in_article, skipped = self.stack[-1]
            if in_article and not skipped:
                self.fragments.append(data)


def maestro_article_prose(html):
    article = MaestroArticleParser()
    article.feed(html)
    article.close()
    article.flush()
    if article.article_count != 1 or not article.lines:
        raise ValueError("Expected one rendered Maestro article with reader prose")
    return "\n\n".join(article.lines)


def rtf_text(text):
    pieces = []
    for character in text:
        if character == "\n":
            pieces.append("\\par\n")
        elif character in "\\{}":
            pieces.append("\\" + character)
        elif character.isascii():
            pieces.append(character)
        else:
            units = character.encode("utf-16-le")
            for i in range(0, len(units), 2):
                value = int.from_bytes(units[i:i + 2], "little", signed=True)
                pieces.append(f"\\u{value}?")
    return "{\\rtf1\\ansi\\uc1 " + "".join(pieces) + "}\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Markdown, plain text or rendered Maestro article HTML")
    parser.add_argument("output", type=Path, help="New directory for the three output files")
    parser.add_argument("--maestro-article", action="store_true", help="Extract the rendered Maestro Article layout")
    args = parser.parse_args()
    source = args.source.read_text(encoding="utf-8")
    if args.maestro_article:
        try:
            text = maestro_article_prose(source)
        except ValueError as error:
            parser.error(str(error))
    else:
        text = markdown_prose(source) if args.source.suffix.lower() in {".md", ".markdown"} else source.strip()
    args.output.mkdir()
    stem = args.source.stem
    (args.output / f"{stem}.txt").write_text(text, encoding="utf-8")
    (args.output / f"{stem}.rtf").write_text(rtf_text(text), encoding="ascii")
    receipt = {
        "source": str(args.source),
        "words": len(text.split()),
        "sha256": hashlib.sha256(text.encode()).hexdigest(),
    }
    (args.output / "input.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt))


if __name__ == "__main__":
    main()
