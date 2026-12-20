export const ideas = [
  [
    "Cancellation Club",
    "Friends who’d rather stay home",
    "Collect guilt-free rain checks and suggest another night.",
    "Two friends find a time they both want to keep.",
    "composition",
  ],
  [
    "Last Bus Radio",
    "Musicians getting home after a gig",
    "Collect late-night tracks for the ride home.",
    "A passenger finds a new local act before their stop.",
    "showcase",
  ],
  [
    "The Spare Chair",
    "New arrivals at a board game night",
    "Show which tables have room for one more.",
    "Someone joins a game without asking the whole room.",
    "composition",
  ],
  [
    "Offcut Exchange",
    "People with leftover timber",
    "List spare pieces with dimensions and pickup windows.",
    "A neighbour finds enough wood to finish a shelf.",
    "guestbook",
  ],
  [
    "Patch Notes for Mum",
    "Family members providing tech support",
    "Keep the fixes that worked last time in one place.",
    "Someone reconnects the printer without making a call.",
    "showcase",
  ],
  [
    "Five Minute Soundcheck",
    "Volunteer stage crews",
    "Collect the little things each band needs before doors open.",
    "A new volunteer gets the next act ready on time.",
    "guestbook",
  ],
  [
    "Borrow My Eyes",
    "People stuck on a design",
    "Show two drafts and collect one specific observation.",
    "The designer changes one detail after reading a response.",
    "composition",
  ],
  [
    "Rain Delay",
    "Parents at weekend sport",
    "Put wet weather decisions and venue links together.",
    "A family finds the new ground before leaving home.",
    "showcase",
  ],
  [
    "Second Serve",
    "Community kitchen volunteers",
    "Collect recipes for the odd ingredients left on Friday.",
    "A cook uses the last three vegetables in one dish.",
    "guestbook",
  ],
  [
    "The Quiet Hour",
    "People who prefer a quieter day out",
    "List local low-noise sessions and gather first-hand notes.",
    "A visitor finds a suitable session and checks the venue link.",
    "composition",
  ],
] as const;
export function exampleIndex(query: string) {
  const p = new URLSearchParams(query);
  const v = p.get("v1");
  return p.size === 1 && v && /^[0-9]$/.test(v) ? Number(v) : 0;
}
export const tracks = ["Listen", "Make", "Try it"] as const;
export function plan(mode: string, units: number[]) {
  if (
    !["time", "money"].includes(mode) ||
    units.length !== 3 ||
    units.some((n) => !Number.isInteger(n) || n < 0) ||
    units.reduce((a, b) => a + b, 0) !== 10
  )
    throw Error("Allocate all ten tokens.");
  const parts = units.map(
    (n, i) =>
      tracks[i] +
      " " +
      (mode === "time"
        ? n * 5 + " weeks"
        : "$" + (n * 100000).toLocaleString("en-US")),
  );
  return (
    (mode === "time"
      ? "A free year with two weeks off. "
      : "A fictional $1 million. ") + parts.join(" · ")
  );
}
