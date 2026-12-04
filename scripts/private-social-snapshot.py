#!/usr/bin/env python3
"""Derive an owner-only review snapshot from the existing verified R2 archive."""

import argparse
import json
import os
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo


TWEETS = re.compile(r"data/tweets(?:-part\d+)?\.js")
LIKES = re.compile(r"data/like(?:-part\d+)?\.js")
TOPICS = {
    "Cloud and developer tools": r"\b(cloudflare|aws|docker|kubernetes|k8s|terraform|devops|github|linux|workers)\b",
    "AI and software": r"\b(ai|chatgpt|codex|openai|claude|gpt|software|coding|programming|javascript|rust)\b",
    "Music and radio": r"\b(music|rap|hip.hop|album|radio|loftwahfm|beatsmiff|track|producer|dj)\b",
    "Games": r"\b(games?|gaming|minecraft|fortnite|steam|nintendo|playstation|xbox)\b",
    "Australia and local life": r"\b(australia|australian|perth|rockingham|melbourne|aussie)\b",
}
HUMOUR = re.compile(r"\b(lol|lmao|lmfao|haha+|jok(e|ing)|meme)\b|😂|🤣", re.I)
MELBOURNE = ZoneInfo("Australia/Melbourne")
SNOWFLAKE_EPOCH = 1288834974657


def ytd(archive, name, wrapper=None):
    raw = archive.read(name)
    header, assignment, document = raw.partition(b"=")
    if not assignment or not re.fullmatch(rb"(?:window\.)?[A-Za-z_$][A-Za-z0-9_$.]*", header.strip()):
        raise ValueError(f"Unrecognised X export member {name}")
    result = json.loads(document)
    if wrapper:
        return (entry[wrapper] for entry in result)
    return result


def x_id(value):
    value = str(value or "")
    return value if re.fullmatch(r"[1-9][0-9]{0,19}", value) else None


def count(value):
    if value is None:
        return None
    value = str(value)
    return int(value) if value.isdecimal() else None


def snowflake(value):
    if not value or len(value) < 15:
        return None
    milliseconds = (int(value) >> 22) + SNOWFLAKE_EPOCH
    return datetime.fromtimestamp(milliseconds / 1000, timezone.utc).isoformat()


def remember(row, handle, kind, post_id, date, cutoff, target=None):
    if handle and re.fullmatch(r"[A-Za-z0-9_]{1,15}", handle):
        if date >= row.get("handleAt", ""):
            row.update(handle=handle, handleAt=date)
    row["counts"][kind] += 1
    row["recent"] += date >= cutoff
    row["last"]["interaction"] = max(date, row["last"].get("interaction", ""))
    if target and (date_of_post := snowflake(target)) and date_of_post <= date:
        if date_of_post > row["last"].get("accountPost", ""):
            row["last"].update(accountPost=date_of_post, accountPostId=target)
    examples = row["examples"]
    examples.append({"kind": kind, "id": post_id, "date": date})
    examples.sort(key=lambda item: item["date"], reverse=True)
    del examples[4:]


def recommend(row):
    counts = row["counts"]
    repeat = counts["reply"] + counts["mention"] + counts["repost"]
    if row["recent"] >= 2:
        return "keep", "Recent repeated interactions give you a concrete reason to keep this account in your feed."
    if row["mutual"] or repeat:
        return "review", "There is an archive connection to discuss. Your current reason for following is still a question."
    return "defer", "The export lacks a direct interaction by account ID. The reason for following and current activity are uncertain."


def build(archive, source_sha):
    names = archive.namelist()
    manifest = ytd(archive, "data/manifest.js")
    generated = manifest["archiveInfo"]["generationDate"]
    as_of = datetime.fromisoformat(generated.replace("Z", "+00:00"))
    cutoff = (as_of - timedelta(days=365)).isoformat()
    follower_rows = list(ytd(archive, "data/follower.js", "follower"))
    following_rows = list(ytd(archive, "data/following.js", "following"))
    followers = {x_id(row["accountId"]) for row in follower_rows}
    following = {x_id(row["accountId"]) for row in following_rows}
    if None in following or None in followers:
        raise ValueError("Unrecognised account ID in an X relationship export")
    accounts = {
        ident: {"id": ident, "mutual": ident in followers, "counts": Counter(), "recent": 0, "last": {}, "examples": []}
        for ident in sorted(following, key=int)
    }
    formats = Counter()
    metric_coverage = Counter()
    ranked = []
    observed_ids = set()
    replied_to = {}
    media = Counter()
    shards = {}
    for name in sorted(member for member in names if TWEETS.fullmatch(member)):
        shards[name] = 0
        for ordinal, tweet in enumerate(ytd(archive, name, "tweet")):
            shards[name] += 1
            identifier = x_id(tweet.get("id_str") or tweet.get("id"))
            if not identifier:
                raise ValueError(f"Missing post ID in {name} at record {ordinal}")
            if identifier in observed_ids:
                continue
            observed_ids.add(identifier)
            date = parsedate_to_datetime(tweet["created_at"])
            iso = date.isoformat()
            text = tweet.get("full_text") or ""
            entities = tweet.get("entities") or {}
            reply_id = x_id(tweet.get("in_reply_to_user_id_str") or tweet.get("in_reply_to_user_id"))
            reply_target = x_id(tweet.get("in_reply_to_status_id_str") or tweet.get("in_reply_to_status_id"))
            repost = text.startswith("RT @") or bool(tweet.get("retweeted_status"))
            kind = "repost" if repost else "reply" if reply_id or reply_target else "original"
            formats[kind] += 1
            media[kind] += bool((tweet.get("extended_entities") or {}).get("media") or entities.get("media"))
            if reply_id in accounts:
                remember(accounts[reply_id], tweet.get("in_reply_to_screen_name"), "reply", identifier, iso, cutoff, reply_target)
                if reply_target:
                    replied_to.setdefault(reply_target, set()).add(reply_id)
            mentions_seen = {reply_id}
            for pos, mention in enumerate(entities.get("user_mentions", [])):
                ident = x_id(mention.get("id_str") or mention.get("id"))
                if ident in mentions_seen or ident not in accounts:
                    continue
                mentions_seen.add(ident)
                remember(accounts[ident], mention.get("screen_name"), "repost" if repost and pos == 0 else "mention", identifier, iso, cutoff)
            if kind != "original":
                continue
            likes, reposts = count(tweet.get("favorite_count")), count(tweet.get("retweet_count"))
            metric_coverage["likes"] += likes is not None
            metric_coverage["reposts"] += reposts is not None
            if likes is None or reposts is None or not text.strip():
                continue
            linked = entities.get("urls") or []
            is_quote = any(re.search(r"(?:twitter|x)\.com/[^/]+/status/\d+", url.get("expanded_url", "")) for url in linked)
            format_name = "Media" if (tweet.get("extended_entities") or {}).get("media") or entities.get("media") else "Quote link" if is_quote else "Link" if linked else "Text"
            local = date.astimezone(MELBOURNE)
            ranked.append({
                "id": identifier, "date": iso, "text": text, "likes": likes, "reposts": reposts,
                "format": format_name, "member": name, "ordinal": ordinal,
                "topics": [topic for topic, match in TOPICS.items() if re.search(match, text, re.I)],
                "hour": local.hour, "year": local.year, "humourCue": bool(HUMOUR.search(text)),
            })
    ranked.sort(key=lambda post: (-(post["likes"] + post["reposts"]), -post["likes"], -int(post["id"])))
    top = ranked[:100]
    likes_inventory = {}
    identifiable_likes = 0
    matched_likes = set()
    for name in sorted(member for member in names if LIKES.fullmatch(member)):
        count_rows = 0
        for liked in ytd(archive, name, "like"):
            count_rows += 1
            liked_id = x_id(liked.get("tweetId"))
            authors = replied_to.get(liked_id, ())
            if len(authors) == 1 and liked_id not in matched_likes:
                accounts[next(iter(authors))]["counts"]["like"] += 1
                matched_likes.add(liked_id)
            # Generic status URLs don't identify an author. Handles alone cannot establish a stable ID.
            identifiable_likes += bool(re.match(r"https?://(?:twitter|x)\.com/(?!i/)[\w]+/status/\d+", liked.get("expandedUrl", "")))
        likes_inventory[name] = count_rows
    for row in accounts.values():
        row.pop("handleAt", None)
        action, reason = recommend(row)
        row.update(action=action, reason=reason)
    # Start with the accounts for which the archive gives the owner something to answer.
    queue = sorted(accounts.values(), key=lambda row: (
        not bool(row["counts"]), row["action"] != "review",
        -sum(row["counts"].values()), not row["mutual"], int(row["id"]),
    ))
    def breakdown(posts):
        return {
            "format": dict(Counter(post["format"] for post in posts)),
            "topics": dict(Counter(topic for post in posts for topic in post["topics"])),
            "year": dict(sorted(Counter(str(post["year"]) for post in posts).items())),
            "hour": [sum(post["hour"] == hour for post in posts) for hour in range(24)],
            "humour": sum(post["humourCue"] for post in posts),
        }
    return {
        "schema": 1, "generated": generated, "sourceSha": source_sha,
        "partial": bool(manifest["archiveInfo"]["isPartialArchive"]),
        "coverage": {
            "following": len(following), "followers": len(followers),
            "followingRows": len(following_rows), "followerRows": len(follower_rows),
            "mutual": len(following & followers), "direct": sum(bool(row["counts"]) for row in queue),
            "postActivity": sum(bool(row["last"].get("accountPost")) for row in queue),
            "handles": sum(bool(row.get("handle")) for row in queue),
            "formats": formats, "media": media, "ranked": len(ranked), "metrics": metric_coverage,
            "likes": sum(likes_inventory.values()), "handleBearingLikeLinks": identifiable_likes, "joinedLikes": len(matched_likes),
            "tweetMembers": shards, "likeMembers": likes_inventory,
            "postMediaFiles": sum(name.startswith("data/tweets_media/") and not name.endswith("/") for name in names),
            "dateStart": min((row["date"] for row in ranked), default=None),
            "dateEnd": max((row["date"] for row in ranked), default=None),
        },
        "writing": {"top": breakdown(top), "all": breakdown(ranked)},
        "accounts": queue, "posts": top,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive_tools", type=Path, help="Existing private archive directory")
    parser.add_argument("output", type=Path, help="Private JSON destination outside the source tree")
    args = parser.parse_args()
    import sys
    sys.path.insert(0, str(args.archive_tools.resolve()))
    from archive_source import ArchivedZips, archive_manifest
    candidates = [entry for entry in archive_manifest(args.archive_tools) if entry["object_key"].startswith("raw/x/")]
    item = max(candidates, key=lambda entry: entry["object_key"])
    os.umask(0o077)
    with ArchivedZips(force_remote=True).open(item) as archive:
        snapshot = build(archive, item["sha256"])
    args.output.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    pending = args.output.with_suffix(".pending")
    with pending.open("x", encoding="utf-8") as stream:
        json.dump(snapshot, stream, ensure_ascii=False, separators=(",", ":"))
    pending.replace(args.output)
    print(json.dumps({"generated": snapshot["generated"], "partial": snapshot["partial"],
                      "coverage": snapshot["coverage"], "topPosts": len(snapshot["posts"])}))


if __name__ == "__main__":
    main()
