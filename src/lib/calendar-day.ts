// A datetime-local input has no timezone. The owner's calendar is kept in
// Australia/Melbourne, so the entered wall clock is converted explicitly rather
// than silently using the browser's zone. A spring-forward gap returns null; an
// autumn overlap offers two different instants.
function zoneOffsetMinutes(time: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  }).formatToParts(new Date(time));
  const name =
    parts.find((entry) => entry.type === "timeZoneName")?.value ?? "GMT";
  const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

// Keep only the two zones used across calendar rows. Other zones are caller supplied.
export function calendarFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  const create = (timeZone: string) => new Intl.DateTimeFormat(locale, { ...options, timeZone });
  let melbourne: Intl.DateTimeFormat | undefined;
  let utc: Intl.DateTimeFormat | undefined;
  return (timeZone: string) => {
    if (timeZone === "Australia/Melbourne") return (melbourne ??= create(timeZone));
    if (timeZone === "UTC") return (utc ??= create(timeZone));
    return create(timeZone);
  };
}

const partsFormatter = calendarFormatter("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function zonedParts(
  time: number,
  timeZone: string,
): { date: string; time: string } {
  const parts = partsFormatter(timeZone).formatToParts(new Date(time));
  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

// A skipped minute has no instant. The repeated hour has two, in UTC order.
// The queue historically chose the later one. Keep that behaviour on all engines.
type CalendarRuntime = {
  ZonedDateTime: { from(value:string, options:{disambiguation:"earlier"|"later"}): {epochMilliseconds:number} };
};
export function wallClockInstants(value:string, zone:string,
  runtime:CalendarRuntime|null = (globalThis as {Temporal?:CalendarRuntime}).Temporal ?? null): string[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return [];
  const [, year, month, day, hour, minute] = match.map(Number);
  if (year < 100 || hour > 23 || minute > 59) return [];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  if (new Date(wall).toISOString().slice(0,16) !== value) return [];
  const candidates = new Set<number>();
  if (runtime) {
    for (const disambiguation of ["earlier","later"] as const) {
      candidates.add(runtime.ZonedDateTime.from(value+"["+zone+"]",{disambiguation}).epochMilliseconds);
    }
  } else {
    // Engines without Temporal can sample both sides of the offset change.
    for (const delta of [-86400000,86400000]) {
      candidates.add(wall - zoneOffsetMinutes(wall+delta, zone)*60000);
    }
  }
  return [...candidates].sort((a,b)=>a-b).filter(time=>{
    const parts = zonedParts(time,zone);
    return parts.date+"T"+parts.time === value;
  }).map(time=>new Date(time).toISOString());
}

type DayRuntime = {
  PlainDate: {from(day: string): {toZonedDateTime(zone: string): {epochMilliseconds: number}}};
};
const nativeDay = (globalThis as { Temporal?: DayRuntime }).Temporal ?? null;
export const calendarEngine = nativeDay ? 'temporal' : 'intl';

// Editorial day labels mark midnight in Melbourne, including the winter offset.
export function melbournePublication(day: string, runtime: DayRuntime | null = nativeDay) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new RangeError('Expected a calendar date');
  const zone = 'Australia/Melbourne';
  if (runtime) return new Date(runtime.PlainDate.from(day).toZonedDateTime(zone).epochMilliseconds).toUTCString();
  const [instant] = wallClockInstants(day + 'T00:00', zone, null);
  if (!instant) throw new RangeError('Invalid calendar date');
  return new Date(instant).toUTCString();
}
