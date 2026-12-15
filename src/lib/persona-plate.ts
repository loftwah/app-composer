import { personaFor } from "./persona-packs.ts";

// Original line illustrations for the public type guide. Each key belongs
// to an authored outcome. No user-supplied label, score or image is rendered.
const illustrations: Record<string, string> = {
  workers: "M12 92V40L60 12L108 40V92L60 118ZM12 40L60 68L108 40M60 68V118M36 26L84 54V80L96 73V48L48 20",
  "durable-objects": "M60 30V45M60 75V90M30 60H45M75 60H90M45 60A15 15 0 1 0 75 60A15 15 0 1 0 45 60M48 6H72V30H48ZM48 90H72V114H48ZM6 48H30V72H6ZM90 48H114V72H90Z",
  r2: "M14 36V104H106V36M8 15H112V36H8ZM42 51H78V67H42ZM32 87H88M60 15V36",
  d1: "M12 18H108V102H12ZM12 42H108M12 62H108M12 82H108M42 42V102M74 42V102M23 30H31M45 30H54",
  "workers-kv": "M49 71A29 29 0 1 1 70 49L110 89V109H90V95H74V82H60ZM29 36A7 7 0 1 0 43 36A7 7 0 1 0 29 36",
  queues: "M10 28H89V46M23 45H99V61M36 62H110V108H36ZM36 62L73 90L110 62M3 82H21M9 97H25",
  workflows: "M9 12H45V44H9ZM75 76H111V108H75ZM45 28H90V58M78 46L90 58L102 46M75 92H28V60M16 72L28 60L40 72",
  "workers-ai": "M13 93L60 12L107 93ZM3 56H34L59 64L112 48M59 64L115 67M59 64L114 86",
  ruby: "M13 107L65 14L103 7L110 42L13 107M65 14L79 38L110 42M13 107L79 38L103 7M36 107H110",
  python: "M9 46A37 37 0 1 0 83 46A37 37 0 1 0 9 46M72 73L105 110L114 101L82 67M24 46H68M46 24V68",
  rust: "M12 104L104 12V104ZM46 89L89 46V89ZM104 34H96M104 56H96M104 78H96M104 94H96",
  typescript: "M9 31V14H50L60 25H110V102H9ZM9 45H110M28 65L39 76L59 56M68 65H94M68 81H94",
  javascript: "M41 90V27L101 12V76M41 43L101 28M41 90A16 12 0 1 0 9 90A16 12 0 1 0 41 90M101 76A16 12 0 1 0 69 76A16 12 0 1 0 101 76",
  go: "M60 13A47 47 0 1 0 107 60M60 33A27 27 0 1 0 87 60M60 60L109 11M84 16V36H104",
  elixir: "M10 32H110M10 60H110M10 88H110M25 19V45H37V19ZM76 47V73H88V47ZM42 75V101H54V75Z",
  php: "M10 21H110V99H10ZM10 41H110M22 31H26M38 31H42M32 56L20 69L32 82M88 56L100 69L88 82M68 54L52 86",
};

export function personaPlate(game: string, id: string) {
  const pack = personaFor(game);
  const outcome = pack?.outcome(id);
  if (!pack || !outcome || !Object.hasOwn(illustrations, id)) return null;
  const number = pack.ids.indexOf(id) + 1;
  return { pack, outcome, id, number, path: pack.path + "/types/" + id };
}

export function personaPlateSvg({ pack, outcome, id, number }: NonNullable<ReturnType<typeof personaPlate>>) {
  const midnight = pack.game === "developer-type";
  const [paper, ink, accent] = midnight
    ? ["#101e38", "#e4f2ff", "#94d9f7"]
    : ["#41182b", "#fff1dd", "#ffad74"];
  const xml = (text: string) => text.replace(/[<>&]/g, c => "&#" + c.charCodeAt(0) + ";");
  const words = outcome.archetype.split(" ");
  const last = words.pop()!;
  const lines = outcome.archetype.length <= 16 ? [outcome.archetype] : [words.join(" "), last];
  const ticks = Array.from({length: 72}, (_, i) =>
    '<path transform="rotate(' + (i * 5) + ')" d="M0 -209v' + (i % 9 === 0 ? 25 : i % 3 === 0 ? 14 : 6) + '"/>').join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="${paper}"/>
    <g fill="none" stroke="${accent}">
      <rect x="22" y="22" width="1156" height="586"/>
      <path d="M68 133H670 M68 495H670" opacity=".6"/>
      <g transform="translate(914 315)">
        <circle r="219"/><circle r="175"/><circle r="170"/>
        <g stroke-width="2">${ticks}</g>
        <circle transform="rotate(${(number - 1) * 45})" cy="-219" r="10" fill="${accent}"/>
        <path d="${illustrations[id]}" transform="translate(-120 -120) scale(2)" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>
    <g font-family="Space Grotesk" font-weight="700" fill="${ink}">
      <text x="68" y="98" font-size="29" fill="${accent}">${pack.cardLabel}   /   0${number} OF 08</text>
      ${lines.map((line, i) => `<text x="62" y="${(lines.length === 1 ? 306 : 251) + i * 86}" stroke="${ink}" stroke-width="1.6" font-size="${Math.min(89, Math.floor(940 / line.length))}">${xml(line)}</text>`).join("")}
      <text x="68" y="432" font-size="46" fill="${accent}" stroke="${accent}" stroke-width=".8">${xml(outcome.subject)}</text>
      <text x="68" y="563" font-size="31">App Composer   /   Find your type</text>
    </g>
  </svg>`;
}
