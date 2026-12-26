import { useEffect, useRef, useState } from "react";
import { analyticsPath } from "../lib/project-analytics-contract";
import {
  dockDrop,
  readEpisode,
  rehearsal,
  type Cut,
} from "../lib/arcade-episode";
import "./arcade-episode.css";

type Pilot = Awaited<ReturnType<typeof readEpisode>>;

function Player({ pilot, cut }: { pilot: Pilot; cut: Cut }) {
  const video = useRef<HTMLVideoElement>(null);
  const [caption, setCaption] = useState(
    pilot.info[cut].cues[0].start === 0 ? pilot.info[cut].cues[0].text : "",
  );
  const [error, setError] = useState("");
  useEffect(() => {
    const el = video.current!,
      url = URL.createObjectURL(pilot[cut]);
    el.src = url;
    const track = el.addTextTrack("captions", "English", "en");
    // Keep the game and its score unobstructed, especially on narrow screens.
    // Native captions stay available in the player's own menu for full screen.
    track.mode = "hidden";
    const sync = () => {
      const cue = track.activeCues?.[0];
      setCaption(
        track.mode === "hidden" && cue instanceof VTTCue ? cue.text : "",
      );
    };
    track.addEventListener("cuechange", sync);
    el.textTracks.addEventListener("change", sync);
    for (const cue of pilot.info[cut].cues)
      track.addCue(new VTTCue(cue.start, cue.end, cue.text));
    return () => {
      track.removeEventListener("cuechange", sync);
      el.textTracks.removeEventListener("change", sync);
      el.pause();
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
    };
  }, [pilot, cut]);
  return (
    <>
      <video
        ref={video}
        controls
        playsInline
        aria-label={cut === "episode" ? "Episode" : "Vertical short"}
        onLoadedMetadata={(e) => {
          if (
            pilot.info[cut].cues.at(-1)!.end >
            e.currentTarget.duration + 0.05
          )
            setError("Check the final caption. It runs past this cut.");
        }}
        onError={() =>
          setError("This browser could not play the cut. Try an H.264 MP4.")
        }
      />
      <p className="episode-caption">{caption}</p>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Transcript</summary>
        {pilot.info[cut].cues.map((row) => (
          <p key={row.start}>{row.text}</p>
        ))}
      </details>
    </>
  );
}

function Replay({ pilot }: { pilot: Pilot }) {
  const [cut, setCut] = useState<Cut>("episode");
  const [suggestion, setSuggestion] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());
  const item = pilot.info,
    brief = rehearsal(item, suggestion, requestId);
  function download() {
    const blob = new Blob([JSON.stringify(brief, null, 2)], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.download = "dock-drop-decision-draft.json";
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return (
    <>
      <h2>{item.title}</h2>
      <p>{item.brief}</p>
      <div className="episode-columns">
        <div>
          <label>
            Play a cut
            <select value={cut} onChange={(e) => setCut(e.target.value as Cut)}>
              <option value="episode">Episode</option>
              <option value="short">Vertical short</option>
            </select>
          </label>
          <Player key={cut} pilot={pilot} cut={cut} />
          <p>{item.credits}</p>
        </div>
        <div>
          <h3>Recorded playtest</h3>
          <a
            href={dockDrop.source + "/tree/" + item.revision}
            target="_blank"
            rel="noreferrer"
          >
            Source at {item.revision.slice(0, 8)}
          </a>
          {item.runs.map((run, i) => (
            <div key={i} className="episode-run">
              <strong>{run.rule}</strong>
              <span>
                {run.loads} loads · {run.perfect} perfect
              </span>
              <b>{run.points} points</b>
            </div>
          ))}
          <p>
            No audience data. These results come from the recording.{" "}
            <a href={analyticsPath} target="_blank" rel="noreferrer">
              Open project analytics
            </a>
          </p>
          <details>
            <summary>Article and post drafts</summary>
            <p className="episode-copy">{item.article}</p>
            <h3>Post</h3>
            <p>{item.post}</p>
          </details>
        </div>
      </div>
      <details>
        <summary>Rehearse the next decision</summary>
        <h3>{brief.question}</h3>
        {brief.options.map((o) => (
          <p key={o.id}>
            <strong>{o.title}.</strong> {o.pitch} {o.outcome}
          </p>
        ))}
        <label>
          Suggestion for review
          <textarea
            value={suggestion}
            maxLength={260}
            rows={2}
            onChange={(e) => setSuggestion(e.target.value)}
          />
        </label>
        <p>
          Test the handoff to{" "}
          <a
            href="/_emdash/admin/plugins/composer-decisions/review"
            target="_blank"
            rel="noreferrer"
          >
            Decisions
          </a>
          . The download includes the source, both options and your suggestion.
          It records no vote and sends nothing.
        </p>
        <button type="button" onClick={download}>
          Download decision draft
        </button>
      </details>
    </>
  );
}

export function ArcadeEpisode() {
  const [pilot, setPilot] = useState<Pilot & { serial: number }>();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const serial = useRef(0);
  function clear() {
    serial.current++;
    setReading(false);
    setPilot(undefined);
    setError("");
  }
  async function open(files: File[]) {
    const id = ++serial.current;
    setReading(true);
    setError("");
    try {
      const next = await readEpisode(files);
      if (id === serial.current) setPilot({ ...next, serial: id });
    } catch (e) {
      if (id === serial.current)
        setError(
          e instanceof SyntaxError
            ? "Check the JSON file."
            : e instanceof Error
              ? e.message
              : "Choose the episode files again.",
        );
    } finally {
      if (id === serial.current) setReading(false);
    }
  }
  return (
    <details
      className="arcade-episode"
      onToggle={(e) => {
        if (!e.currentTarget.open) clear();
      }}
    >
      <summary>Preview a Dock Drop episode</summary>
      <div className="episode-body">
        <div className="episode-banner">
          <img
            loading="lazy"
            src="/games/dock-drop.png"
            alt=""
            width={1200}
            height={630}
          />
          <div>
            <h2>Dock Drop</h2>
            <p>
              Can you stack six loads? Try Sunset port with repairs on, then
              turn them off.
            </p>
            <nav aria-label="Dock Drop">
              <a href={dockDrop.play} target="_blank" rel="noreferrer">
                Play now
              </a>
              <a href={dockDrop.remix} target="_blank" rel="noreferrer">
                Remix
              </a>
              <a href="/games" target="_blank" rel="noreferrer">
                More games
              </a>
            </nav>
          </div>
        </div>
        <p>
          Choose episode.json, episode.mp4 and short.mp4 together. The videos
          and drafts stay on this device. Closing the preview clears them.
        </p>
        <label>
          {pilot ? "Replace episode files" : "Episode files"}
          <input
            type="file"
            multiple
            accept=".json,.mp4"
            disabled={reading}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) void open(files);
            }}
          />
        </label>
        {reading && <p role="status">Checking both videos…</p>}
        {error && <p role="alert">{error}</p>}
        {pilot && <p role="status">Both videos match the local file list.</p>}
        {pilot && <Replay key={pilot.serial} pilot={pilot} />}
      </div>
    </details>
  );
}
