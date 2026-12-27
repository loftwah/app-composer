import { useRef, useState } from "react";
import {
  readRelease,
  sourceLink,
  albumCandidate,
  type Release,
} from "../lib/studio-release.ts";

export function StudioReleaseViewer() {
  const [r, setRecord] = useState<Release>(),
    [status, setStatus] = useState("");
  const [files, setFiles] = useState(new Map<string, string>());
  const [slug, setSlug] = useState(""),
    [date, setDate] = useState("");
  const [checking, setChecking] = useState(false);
  const sequence = useRef(0);
  function clear() {
    sequence.current++;
    setChecking(false);
    setRecord(undefined);
    setFiles(new Map());
    setStatus("");
    setSlug("");
    setDate("");
  }
  async function open(file: File) {
    const seq = ++sequence.current;
    setChecking(false);
    try {
      if (file.size > 32768) throw Error();
      const release = readRelease(await file.text());
      if (seq === sequence.current) {
        clear();
        setRecord(release);
      }
    } catch {
      if (seq === sequence.current)
        setStatus(
          "Choose a Studio music release record up to 32 KiB." +
            (r ? " The previous record is still open." : ""),
        );
    }
  }
  async function check(file: File, digest: string) {
    const seq = sequence.current;
    try {
      if (file.size > 128 * 1024 * 1024) throw Error();
      setChecking(true);
      setStatus("Checking the selected file…");
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        await file.arrayBuffer(),
      );
      const actual = Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (seq !== sequence.current) return;
      setFiles((previous) => {
        const next = new Map(previous);
        next.delete(digest);
        if (actual === digest) next.set(digest, file.name);
        return next;
      });
      setStatus(
        actual === digest
          ? "Exact match for the saved file."
          : "File differs from the saved version. Choose the original.",
      );
    } catch {
      if (seq === sequence.current) {
        setFiles((previous) => {
          const next = new Map(previous);
          next.delete(digest);
          return next;
        });
        setStatus("Choose a readable file up to 128 MiB.");
      }
    } finally {
      if (seq === sequence.current) setChecking(false);
    }
  }
  const picker = (name: string, digest: string) => (
    <label>
      Check {name}
      <input
        disabled={checking}
        type="file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void check(f, digest);
        }}
      />
      {files.has(digest) ? (
        <>Matched · {files.get(digest)}</>
      ) : (
        <>
          SHA-256 <code>{digest}</code>
        </>
      )}
    </label>
  );
  const album = !checking && r && albumCandidate(r, files, slug, date);
  return (
    <details
      className="cm-report"
      onToggle={(e) => {
        if (!e.currentTarget.open) clear();
      }}
    >
      <summary>Review a Studio music release</summary>
      <p>
        Open the private record from Music releases in Studio. Files stay in
        this tab. Close the panel to clear them.
      </p>
      <label>
        Open release record
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void open(f);
          }}
        />
      </label>
      <p role="status">{status}</p>
      {r && (
        <>
          <h3>
            {r.spec.title} · {r.spec.edition}
          </h3>
          <p>
            {r.spec.artist} · {r.spec.kind} · Revision {r.revision}
          </p>
          <p>
            Saved state · {r.state} · Sources {r.availability}
          </p>
          {r.reason && <p>{r.reason}</p>}
          <p>
            This snapshot can be out of date. Recheck the current revision and
            permissions in Studio before using it.
          </p>
          <a href={sourceLink(r)} rel="noreferrer" target="_blank">
            Open the release in Studio
          </a>
          <ol>
            {r.spec.tracks.map((t, i) => (
              <li key={t.planId}>
                <strong>{t.title}</strong>
                <p>
                  Song {t.workId} · r{t.workRevision}
                  <br />
                  Recording {t.assetId} · {t.source} · {t.mime}
                </p>
                {picker("track " + (i + 1), t.sha256)}
              </li>
            ))}
          </ol>
          {r.spec.cover && picker("cover", r.spec.cover.sha256)}
          {r.ready && r.spec.cover && (
            <>
              <h3>Prepare private LoftwahFM metadata</h3>
              <p>
                Match each MP3 and the cover to the saved hashes. Use distinct
                filenames beginning with a letter or number. Check the date and
                folder name against the catalogue before import.
              </p>
              <label>
                Album folder name
                <input
                  value={slug}
                  placeholder="crossing-the-bay"
                  maxLength={72}
                  onChange={(e) => setSlug(e.target.value)}
                />
              </label>
              <label>
                Release date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              {album ? (
                <a
                  download={slug + ".yaml"}
                  href={
                    "data:application/yaml;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(album, null, 2))
                  }
                >
                  Download private album YAML
                </a>
              ) : (
                <p>
                  Use lowercase letters, numbers and single hyphens for the
                  folder. Choose a date, matching MP3s and a JPEG, PNG or WebP
                  cover.
                </p>
              )}
            </>
          )}
          <p>
            For Share, check the saved cover against published artwork in{" "}
            <a
              href="https://maestro.loftwah.com/share/library#release-cover"
              target="_blank"
              rel="noreferrer"
            >
              the library
            </a>{" "}
            and check their reuse terms. No file has been uploaded or published.
          </p>
        </>
      )}
    </details>
  );
}
