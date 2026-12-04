"""Compare two campaign-level Meta Ads Manager CSV exports offline."""
import argparse
import csv
import json
import re
import sys
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from zoneinfo import ZoneInfo

FIXED_COLUMNS = {"Account ID", "Campaign ID", "Reporting starts", "Reporting ends",
                 "Attribution setting", "Impressions", "Link clicks"}
SCOPE_KEYS = ("timezone", "selection", "conversion_column")
TOTALS = ("spend", "impressions", "link_clicks", "conversions")
DIGITS = re.compile(r"(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?")
MISSING = {"", "—", "–", "-", "--", "N/A"}


class ExportValidationError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise ExportValidationError(message)


def reporting_date(cell, row):
    try:
        require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", cell),
                f"Row {row}: reporting dates must use YYYY-MM-DD.")
        return date.fromisoformat(cell)
    except ValueError:
        raise ExportValidationError(f"Row {row}: supply valid reporting dates in YYYY-MM-DD.") from None


def number(cell, column, row):
    if cell in MISSING:
        return None
    require(DIGITS.fullmatch(cell) and len(cell) <= 24,
            f"Row {row}: {column} must be a non-negative English-format number or an empty value.")
    value = Decimal(cell.replace(",", ""))
    if column in {"impressions", "link_clicks"}:
        require(value == value.to_integral_value(), f"Row {row}: {column} must be a count.")
    return value


def ratio(numerator, denominator, factor=1):
    if numerator is None or denominator is None or denominator == 0:
        return None
    return numerator * factor / denominator


def read_period(root, spec):
    require(isinstance(spec, dict) and all(isinstance(spec.get(k), str) and spec[k].strip()
            for k in (*SCOPE_KEYS, "file")), "Supply file, timezone, selection and conversion_column for each export.")
    try:
        ZoneInfo(spec["timezone"])
    except (KeyError, ValueError):
        raise ExportValidationError("Supply a valid IANA reporting timezone.") from None
    event = spec["conversion_column"]
    require(event not in FIXED_COLUMNS | {"Campaign name"}
            and not re.search(r"\b(results|cost|value|rate|roas|unique|amount)\b|%", event, re.I),
            "Select a distinct additive event count column, such as Website purchases.")
    totals = dict.fromkeys(TOTALS, Decimal(0))
    campaigns = set()
    identity = None
    with (root / spec["file"]).open(encoding="utf-8-sig", newline="") as source:
        rows = csv.reader(source, strict=True)
        header = next(rows, [])
        spend_columns = [c for c in header if re.fullmatch(r"Amount spent \([A-Z]{3}\)", c)]
        require(len(spend_columns) == 1, "Include one Amount spent (CCC) column with the account currency.")
        spend = spend_columns[0]
        required = FIXED_COLUMNS | {spend, event}
        require(len(set(header)) == len(header) and set(header) in (required, required | {"Campaign name"}),
                "Use the documented campaign-level columns only. Remove breakdowns, subtotals and duplicate columns.")
        columns = dict(zip(TOTALS, (spend, "Impressions", "Link clicks", event)))
        for line, fields in enumerate(rows, 2):
            require(len(fields) == len(header), f"Row {line}: column count differs from the header.")
            row = dict(zip(header, (cell.strip() for cell in fields)))
            account, campaign = row["Account ID"], row["Campaign ID"]
            require(re.fullmatch(r"[0-9]+", account) and re.fullmatch(r"[0-9]+", campaign),
                    f"Row {line}: supply intact numeric account and campaign IDs. Remove total rows.")
            require(campaign not in campaigns, f"Row {line}: repeated campaign. Export one row per campaign for the full period.")
            campaigns.add(campaign)
            start, end = (reporting_date(row[key], line) for key in ("Reporting starts", "Reporting ends"))
            attribution = row["Attribution setting"]
            require(start <= end and re.search(r"\b[0-9]+[- ]day (?:click|view|engaged)", attribution, re.I)
                    and not re.search(r"multiple|mixed", attribution, re.I),
                    f"Row {line}: supply valid reporting dates and explicit click/view attribution windows.")
            settings = (account, attribution, start, end)
            require(identity in (None, settings), f"Row {line}: mixed accounts, attribution settings or date windows.")
            identity = settings
            for metric, label in columns.items():
                value = number(row[label], metric, line)
                if value is None:
                    totals[metric] = None
                elif totals[metric] is not None:
                    totals[metric] += value
    require(identity is not None, "No campaign rows. An empty export cannot establish zero activity.")
    account, attribution, start, end = identity
    totals.update(link_ctr_pct=ratio(totals["link_clicks"], totals["impressions"], 100),
                  cost_per_link_click=ratio(totals["spend"], totals["link_clicks"]),
                  cost_per_conversion=ratio(totals["spend"], totals["conversions"]))
    return {"scope": (account, attribution, spend[-4:-1], *(spec[k] for k in SCOPE_KEYS)),
            "start": start, "end": end, "campaigns": len(campaigns), "metrics": totals}


def display(metric, value):
    if value is None:
        return None
    if metric in {"impressions", "link_clicks"}:
        return int(value)
    if metric in TOTALS:
        return format(value, "f")
    return format(value.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP), "f")


def compare(path):
    spec = json.loads(path.read_text(encoding="utf-8"))
    require(isinstance(spec, dict) and spec.get("source") in ("synthetic", "owned-export"),
            "Label the input source synthetic or owned-export.")
    before, after = [read_period(path.parent, spec.get(k)) for k in ("before", "after")]
    require(before["scope"] == after["scope"],
            "Account, currency, attribution, timezone, selection and conversion column must match across exports.")
    require(before["end"] < after["start"] and before["end"] - before["start"] == after["end"] - after["start"],
            "Supply two ordered, non-overlapping windows with the same number of days.")
    _, attribution, currency, timezone, _, event = before["scope"]
    metrics = {}
    for key, first in before["metrics"].items():
        last = after["metrics"][key]
        delta = None if first is None or last is None else last - first
        metrics[key] = dict(zip(("before", "after", "change"),
                                (display(key, v) for v in (first, last, delta))))
    return {"source": spec["source"], "currency": currency, "timezone": timezone,
            "attribution_setting": attribution, "conversion_column": event,
            "windows": [{"start": p["start"].isoformat(), "end": p["end"].isoformat(),
                         "campaign_rows": p["campaigns"]} for p in (before, after)], "metrics": metrics}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(compare(args.manifest), indent=2))
    except ExportValidationError as exc:
        parser.exit(2, f"Cannot compare exports: {exc}\n")
    except OSError:
        parser.exit(2, "Cannot compare exports: check that the manifest and both export files are readable.\n")
    except (ValueError, csv.Error):
        parser.exit(2, "Cannot compare exports: check the manifest JSON and CSV encoding and format.\n")
