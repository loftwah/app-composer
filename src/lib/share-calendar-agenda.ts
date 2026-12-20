// Read-only agenda grouping for share calendar items (#663). Callers decide
// which items are in scope; a row's state (past, approved, published, failed)
// does not decide whether its intended date is shown. This module never
// schedules, mutates items or touches storage.

import {
  type ShareCalendarItem,
  melbourneLocalInput,
} from "./share-calendar.ts";

type AgendaDay = { date: string; items: ShareCalendarItem[] };

export function shareCalendarAgenda(
  items: readonly ShareCalendarItem[],
): AgendaDay[] {
  const days = new Map<
    string,
    { item: ShareCalendarItem; instant: number }[]
  >();
  for (const item of items) {
    if (!item.scheduledAt) continue;
    // The wall clock sets the day, even when two instants show the same time.
    const date = melbourneLocalInput(item.scheduledAt).slice(0, 10);
    if (!date) continue;
    const group = days.get(date) ?? [];
    group.push({ item, instant: Date.parse(item.scheduledAt) });
    days.set(date, group);
  }

  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, group]) => ({
      date,
      // Stable sort preserves the input order for equal instants.
      items: group
        .sort((a, b) => a.instant - b.instant)
        .map(({ item }) => item),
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
