import { useMemo, useState, type Ref } from "react";
import { melbourneLocalInput, scheduleLabels, wallClockInstants } from "../lib/share-calendar";

export function useMelbourneSchedule() {
  const [local, setLocal] = useState("");
  const [exact, setExact] = useState<string | null>(null);
  const choices = useMemo(() => wallClockInstants(local, "Australia/Melbourne"), [local]);
  const instant = exact && melbourneLocalInput(exact) === local && choices.length
    ? exact : choices.at(-1) ?? null;
  function change(value: string, saved: string | null = null) {
    setLocal(value);
    setExact(saved);
  }
  return { local, choices, instant, change };
}

export function MelbourneSchedule({ field, disabled, inputRef }: {
  field: ReturnType<typeof useMelbourneSchedule>;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const { local, choices, instant, change } = field;
  const preview = scheduleLabels(instant);
  return <>
    <label className="sc-field">
      Intended date and time (Australia/Melbourne, optional)
      <input ref={inputRef} type="datetime-local" value={local}
        onChange={event => change(event.target.value)} disabled={disabled}
        aria-invalid={!!local && !instant} aria-describedby="sc-time-preview" />
    </label>
    {choices.length === 2 && (
      <label className="sc-field">
        The clock goes back. Which {local.slice(11)} do you mean?
        <select disabled={disabled}
          value={choices.find(time => instant && Math.abs(Date.parse(time)-Date.parse(instant)) < 60000)}
          onChange={event => change(local,event.target.value)}>
          {choices.map((time,index) => <option key={time} value={time}>
            {index ? "Second" : "First"} · {time.slice(11,16)} UTC
          </option>)}
        </select>
      </label>
    )}
    <div id="sc-time-preview" role="status">
      {preview ? <p className="sc-preview-time">Melbourne {preview.melbourne} · UTC {preview.utc}</p> :
        local && <p className="sc-hint">The clocks skip this time in Melbourne. Choose another time.</p>}
    </div>
  </>;
}
