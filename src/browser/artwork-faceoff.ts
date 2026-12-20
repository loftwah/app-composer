import {
  criteria,
  matches,
  rank,
  parseBallot,
  roundKey,
  type Entry,
  type Criterion,
  type Vote,
} from "../lib/artwork-faceoff";
export function mountFaceoff(root: HTMLElement) {
  const items: Entry[] = JSON.parse(root.dataset.match!);
  const criterion = root.dataset.look as Criterion;
  const key = roundKey(items, criterion);
  const pairs = matches(items.length);
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    root.querySelector<T>(id)!;
  const question = get("#question"),
    contest = get("#contest"),
    outcome = get("#outcome"),
    notice = get("#notice");
  const [a, b] = root.querySelectorAll<HTMLButtonElement>(".pick");
  const undo = get<HTMLButtonElement>("#undo"),
    tie = get<HTMLButtonElement>("#tie"),
    zoom = get<HTMLButtonElement>("#zoom"),
    retry = get("#retry");
  const input = get<HTMLInputElement>("#outcome input");
  const compare = get("#agreement");
  const id = history.state?.faceId || crypto.randomUUID();
  const storage = "maestro-face:" + id;
  history.replaceState({ ...history.state, faceId: id }, "");
  let votes: Vote[] = [];
  let epoch = 0;
  // A random tab-local ID keeps sides stable on undo and reload.
  const flip = [...id.slice(0, pairs.length)].map((char) => parseInt(char, 16));
  const ballot = () => JSON.stringify({ version: 1, key, votes });
  try {
    const raw = sessionStorage.getItem(storage);
    if (raw) votes = parseBallot(raw, key, items.length, false);
  } catch {}
  function save() {
    try {
      sessionStorage.setItem(storage, ballot());
    } catch {
      notice.textContent =
        "Tab storage is unavailable. Finish before leaving this page.";
    }
  }
  function draw(focus = true) {
    const current = ++epoch;
    notice.textContent = "";
    compare.replaceChildren();
    input.value = "";
    undo.disabled = !votes.length;
    const done = votes.length === pairs.length;
    contest.hidden = done;
    outcome.hidden = !done;
    get("#round").textContent = done
      ? pairs.length + " of " + pairs.length + " complete"
      : "Pair " + (votes.length + 1) + " of " + pairs.length;
    question.textContent = done ? "Your ranking" : criteria[criterion];
    if (focus) question.focus();
    if (done) {
      const scores = rank(items.length, votes);
      get("#outcome ol").replaceChildren(
        ...scores.map(({ index, wins, ties, points }) => {
          const item = items[index],
            row = document.createElement("li"),
            image = new Image();
          image.referrerPolicy = "no-referrer";
          image.src = item.image;
          image.alt = item.alt;
          const title = document.createElement("a");
          title.href = "/share/artwork/" + item.id;
          title.textContent = item.title;
          const rankText = document.createElement("strong");
          rankText.textContent =
            "#" + (scores.findIndex((r) => r.points === points) + 1);
          const label = document.createElement("div");
          label.append(
            title,
            document.createElement("br"),
            item.credit,
            document.createElement("br"),
            points + " pts · " + wins + " won · " + ties + " tied",
          );
          row.append(rankText, image, label);
          return row;
        }),
      );
      return;
    }
    const [x, y] = pairs[votes.length];
    const order = flip[votes.length] % 2 ? [x, y] : [y, x];
    a.disabled = b.disabled = zoom.disabled = tie.disabled = true;
    retry.hidden = true;
    const shown = [a, b].map((button, i) => {
      const item = items[order[i]],
        image = new Image();
      image.referrerPolicy = "no-referrer";
      image.alt = item.alt;
      image.src = item.image;
      button.querySelector("span")!.replaceChildren(image);
      button.onclick = () => pick(order[i]);
      return image.decode();
    });
    Promise.all(shown).then(
      () => {
        if (current !== epoch) return;
        a.disabled = b.disabled = zoom.disabled = tie.disabled = false;
      },
      () => {
        if (current !== epoch) return;
        notice.textContent = "Both pictures need to load before you choose.";
        retry.hidden = false;
      },
    );
  }
  function pick(value: Vote) {
    votes.push(value);
    draw();
    save();
  }
  tie.onclick = () => pick(null);
  retry.onclick = () => draw();
  undo.onclick = () => {
    votes.pop();
    draw();
    save();
  };
  get("#again").onclick = () => {
    votes = [];
    draw();
    save();
  };
  const dialog = get<HTMLDialogElement>("#inspect");
  const swap = get("#swap");
  const select = get("#select");
  let side = 0;
  function inspect(index: number) {
    side = index;
    get("#expanded").replaceChildren(
      [a, b][side].querySelector("img")!.cloneNode(),
    );
    get("#inspect-title").textContent = "Artwork " + (side ? "B" : "A");
    swap.textContent = side ? "Show A" : "Show B";
    select.textContent = side ? "Pick B" : "Pick A";
  }
  zoom.onclick = () => {
    inspect(0);
    zoom.focus();
    dialog.showModal();
  };
  swap.onclick = () => inspect(1 - side);
  select.onclick = () => {
    dialog.close();
    [a, b][side].click();
  };
  contest.classList.toggle("compact", criterion === "small");
  get("#copy").onclick = async () => {
    const query = new URLSearchParams({
      board: items.map((i) => i.id).join(","),
      look: criterion,
      v: items.map((i) => i.revision).join("."),
    });
    const url = location.origin + location.pathname + "?" + query;
    const field = get<HTMLInputElement>("input[readonly]");
    const status = get("#copied");
    try {
      await navigator.clipboard.writeText(url);
      field.hidden = true;
      status.textContent = "Fresh round copied without votes.";
    } catch {
      field.hidden = false;
      field.value = url;
      field.focus();
      field.select();
      status.textContent = "Copy the selected link.";
    }
  };
  get("#export").onclick = () => {
    const link = document.createElement("a");
    link.download = "artwork-picks.json";
    link.href = URL.createObjectURL(
      new Blob([ballot()], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  let attempt = 0;
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    const at = epoch,
      token = ++attempt;
    compare.replaceChildren();
    try {
      if (file.size > 8192) throw Error();
      const other = parseBallot(await file.text(), key, items.length);
      if (at !== epoch || token !== attempt) return;
      const same = other.filter((v, i) => v === votes[i]).length;
      const heading = document.createElement("h3");
      heading.textContent =
        "Same pick in " + same + " of " + pairs.length + " pairs";
      compare.append(heading);
      const display = (n: Vote) => (n === null ? "Tie" : items[n].title);
      pairs.forEach(([x, y], i) => {
        const row = document.createElement("p"),
          label = document.createElement("strong");
        label.textContent = items[x].title + " / " + items[y].title;
        row.append(
          label,
          document.createElement("br"),
          "You · " + display(votes[i]),
          document.createElement("br"),
          "Friend · " + display(other[i]),
        );
        compare.append(row);
      });
    } catch {
      if (at === epoch && token === attempt)
        compare.textContent =
          "Choose a completed file for this exact round and question. Your ranking hasn’t changed.";
    }
  };
  draw(false);
}
