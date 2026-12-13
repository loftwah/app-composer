// Read-only agenda grouping for share calendar items (#663). Callers decide
// which items are in scope; a row's state (past, approved, published, failed)
// does not decide whether its intended date is shown. This module never
// schedules, mutates items or touches storage.

import {
  type ShareCalendarItem,
  melbourneLocalInput,
} from "./share-calendar.ts";

type AgendaDay = { date: string; items: ShareCalendarItem[] };

type ScheduledEntry = {
  item: ShareCalendarItem;
  instant: number;
  order: number;
};

export function shareCalendarAgenda(
  items: readonly ShareCalendarItem[],
): AgendaDay[] {
  const days = new Map<string, ScheduledEntry[]>();

  for (const [order, item] of items.entries()) {
    if (!item.scheduledAt) continue;
    // The stored instant is the intended schedule. Its Melbourne wall-clock
    // date is the day the owner sees in their calendar.
    const local = melbourneLocalInput(item.scheduledAt);
    if (!local) continue; // undated or invalid
    const instant = Date.parse(item.scheduledAt);
    if (Number.isNaN(instant)) continue;

    const date = local.slice(0, 10); // YYYY-MM-DD
    const entries = days.get(date);
    if (entries) entries.push({ item, instant, order });
    else days.set(date, [{ item, instant, order }]);
  }

  return [...days.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, entries]) => ({
      date,
      items: entries
        .sort(
          (left, right) =>
            left.instant - right.instant || left.order - right.order,
        )
        .map((entry) => entry.item),
    }));
}

export function calendarMonth(month: string, days: AgendaDay[]) {
  const start = new Date(month + "-01T00:00:00Z");
  const year = start.getUTCFullYear();
  const index = start.getUTCMonth();
  const offset = (start.getUTCDay() + 6) % 7;
  const shift = (delta: number) =>
    new Date(Date.UTC(year, index + delta, 1)).toISOString().slice(0, 7);
  const inMonth = days.filter((day) => day.date.startsWith(month + "-"));
  const counts = new Map(inMonth.map((day) => [day.date, day.items.length]));
  const cells = Array.from(
    { length: new Date(Date.UTC(year, index + 1, 0)).getUTCDate() },
    (_, i) => {
      const date = month + "-" + String(i + 1).padStart(2, "0");
      return { date, count: counts.get(date) ?? 0, day: i + 1 };
    },
  );
  return {
    label: start.toLocaleDateString("en-AU", {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }),
    previous: shift(-1),
    next: shift(1),
    offset,
    cells,
    inMonth,
  };
}
