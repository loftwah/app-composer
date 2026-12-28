import { useEffect, useRef, useState } from "react";
import { zip } from "../../lib/launch-kit/archive.mjs";
export function localDownload(
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
  type: string,
) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
const digest = async (data: ArrayBuffer) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
type Crop = { x: number; y: number; zoom: number };
const centered: Crop = { x: 50, y: 50, zoom: 100 };
function draw(
  bitmap: ImageBitmap,
  canvas: HTMLCanvasElement,
  crop: Crop,
  width: number,
  height: number,
) {
  canvas.width = width;
  canvas.height = height;
  const scale =
    (Math.max(width / bitmap.width, height / bitmap.height) * crop.zoom) / 100;
  const sw = width / scale,
    sh = height / scale;
  const g = canvas.getContext("2d");
  if (!g) throw Error("Canvas unavailable.");
  g.imageSmoothingQuality = "high";
  g.drawImage(
    bitmap,
    ((bitmap.width - sw) * crop.x) / 100,
    ((bitmap.height - sh) * crop.y) / 100,
    sw,
    sh,
    0,
    0,
    width,
    height,
  );
}
type Picture = { bitmap: ImageBitmap; original: string };
type Output = {
  archive: Uint8Array<ArrayBuffer>;
  path: string;
  previous: string;
  priorAlt: string;
  alt: string;
};
export function ProfilePicture({
  busy,
  config,
  change,
  approve,
}: {
  approve?: () => Promise<void>;
  busy: boolean;
  config: Record<string, string>;
  change: (v: Record<string, string>) => void;
}) {
  const [kind, setKind] = useState<"avatar" | "banner">("avatar");
  const [photo, setPhoto] = useState<Picture>();
  const [crop, setCrop] = useState(centered);
  const [alt, setAlt] = useState("");
  const [rights, setRights] = useState("");
  const [status, setStatus] = useState("");
  const [working, setWorking] = useState(false);
  const [pack, setPack] = useState<Output>();
  const [hosted, setHosted] = useState("");
  const [applied, setApplied] = useState("");
  const large = useRef<HTMLCanvasElement>(null),
    small = useRef<HTMLCanvasElement>(null);
  const altKey = kind + "Alt";
  const portrait = kind === "avatar";
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current++;
    },
    [],
  );
  useEffect(() => () => photo?.bitmap.close(), [photo]);
  useEffect(() => {
    if (!photo || !large.current || !small.current) return;
    draw(
      photo.bitmap,
      large.current,
      crop,
      portrait ? 800 : 1500,
      portrait ? 800 : 500,
    );
    draw(
      photo.bitmap,
      small.current,
      crop,
      portrait ? 160 : 600,
      portrait ? 160 : 200,
    );
  }, [photo, crop, portrait]);
  function clear() {
    setPack(undefined);
    setStatus("");
    setHosted("");
    setApplied("");
  }
  async function load(file: File) {
    const token = ++latest.current;
    setWorking(true);
    try {
      if (
        file.size > 8 * 1024 * 1024 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw Error();
      const bytes = await file.arrayBuffer(),
        header = new Uint8Array(bytes, 0, 12);
      if (!(
        (header[0] === 255 && header[1] === 216 && header[2] === 255) ||
        (header[0] === 137 &&
          header[1] === 80 &&
          header[2] === 78 &&
          header[3] === 71) ||
        /^RIFF....WEBP/s.test(String.fromCharCode(...header))
      ))
        throw Error();
      const original = await digest(bytes);
      const bitmap = await createImageBitmap(file);
      if (token !== latest.current) {
        bitmap.close();
        return;
      }
      if (bitmap.width * bitmap.height > 25000000) {
        bitmap.close();
        throw Error();
      }
      setPhoto({ bitmap, original });
      setCrop(centered);
      setAlt("");
      setRights("");
      clear();
    } catch {
      setStatus(
        "Choose a PNG, JPEG or WebP up to 8 MB and 25 megapixels. The previous crop is unchanged.",
      );
    } finally {
      setWorking(false);
    }
  }
  async function prepare() {
    const token = ++latest.current;
    setWorking(true);
    try {
      const files = new Map<string, Uint8Array>(),
        variants = [];
      for (const c of [large.current!, small.current!]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          c.toBlob(resolve, "image/png"),
        );
        if (!blob) throw Error();
        const bytes = await blob.arrayBuffer();
        const sha256 = await digest(bytes);
        const name = kind + "-" + sha256 + ".png";
        files.set(name, new Uint8Array(bytes));
        variants.push({
          name,
          width: c.width,
          height: c.height,
          sha256,
          bytes: bytes.byteLength,
        });
      }
      if (token !== latest.current) return;
      const previous = config[kind] || "",
        priorAlt = config[altKey] || "";
      const receipt = {
        format: "linkarooie.picture",
        version: 1,
        kind,
        rights: rights.trim(),
        alt: alt.trim(),
        sourceSha256: photo!.original,
        crop,
        variants,
        previous: { url: previous, alt: priorAlt },
      };
      files.set(
        "picture.json",
        new TextEncoder().encode(JSON.stringify(receipt, null, 2)),
      );
      setPack({
        archive: zip(files),
        path: variants[0].name,
        previous,
        priorAlt,
        alt: alt.trim(),
      });
      setStatus(
        "Two PNGs are ready. Keep picture.json private. It includes your rights note and previous address.",
      );
    } catch {
      setStatus(
        "Could not prepare this picture. Try a smaller image. Your profile hasn’t changed.",
      );
    } finally {
      setWorking(false);
    }
  }
  const valid = (() => {
    try {
      const u = new URL(hosted);
      return (
        pack &&
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.search &&
        !u.hash &&
        u.href.length <= 2048 &&
        u.pathname.endsWith("/" + pack.path)
      );
    } catch {
      return false;
    }
  })();
  return (
    <details className="lr-tool">
      <summary>Crop a portrait or banner on this device</summary>
      <fieldset disabled={busy || working}>
        <legend>Prepare a local copy</legend>
        <p>
          The original stays on this device. These controls don’t upload or
          publish files. Download your work before leaving.
        </p>
        <label>
          Picture placement
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as typeof kind);
              setCrop(centered);
              clear();
            }}
          >
            <option value="avatar">Profile portrait</option>
            <option value="banner">Profile banner</option>
          </select>
        </label>
        <label>
          Original picture
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void load(f);
            }}
          />
        </label>
        {photo && (
          <>
            <div className="lr-pair">
              <figure>
                <canvas ref={large} aria-label="Large profile crop" />
                <figcaption>{portrait ? "800 × 800" : "1500 × 500"}</figcaption>
              </figure>
              <figure>
                <canvas ref={small} aria-label="Small profile crop" />
                <figcaption>{portrait ? "160 × 160" : "600 × 200"}</figcaption>
              </figure>
            </div>
            {(["x", "y", "zoom"] as const).map((k) => (
              <label key={k}>
                {
                  { x: "Horizontal focus", y: "Vertical focus", zoom: "Zoom" }[
                    k
                  ]
                }{" "}
                · {crop[k]}%
                <input
                  type="range"
                  min={k === "zoom" ? 100 : 0}
                  max={k === "zoom" ? 350 : 100}
                  value={crop[k]}
                  onChange={(e) => {
                    setCrop({ ...crop, [k]: Number(e.target.value) });
                    clear();
                  }}
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() => {
                setCrop(centered);
                clear();
              }}
            >
              Centre crop
            </button>
            <label>
              Describe this picture
              <input
                maxLength={240}
                value={alt}
                onChange={(e) => {
                  setAlt(e.target.value);
                  clear();
                }}
              />
            </label>
            <label>
              Creator and permission to publish
              <input
                maxLength={400}
                value={rights}
                onChange={(e) => {
                  setRights(e.target.value);
                  clear();
                }}
              />
            </label>
            <button
              type="button"
              disabled={!alt.trim() || !rights.trim()}
              onClick={() => void prepare()}
            >
              Prepare variants
            </button>
          </>
        )}
        {pack && (
          <>
            <button
              type="button"
              onClick={async () => {
                const token = latest.current;
                try {
                  if (approve) await approve();
                  if (token === latest.current)
                    localDownload(
                      pack.archive,
                      kind + "-variants.zip",
                      "application/zip",
                    );
                } catch {
                  setStatus(
                    "Check your current export access before downloading this receipt.",
                  );
                }
              }}
            >
              Download both sizes and receipt
            </button>
            <p>
              After publishing the large PNG on a host you control, check its
              checksum against the receipt. The editor checks the filename only.
              Keep both versions available.
            </p>
            <code>{pack.path}</code>
            <label>
              Published PNG address
              <input
                value={hosted}
                onChange={(e) => setHosted(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={
                !valid ||
                !!applied ||
                (config[kind] || "") !== pack.previous ||
                (config[altKey] || "") !== pack.priorAlt
              }
              onClick={() => {
                change({ ...config, [kind]: hosted, [altKey]: pack.alt });
                setApplied(hosted);
                setStatus("Updated the editor. Review before saving.");
              }}
            >
              Use address and description
            </button>
            {applied && (
              <button
                type="button"
                disabled={
                  config[kind] !== applied || config[altKey] !== pack.alt
                }
                onClick={() => {
                  change({
                    ...config,
                    [kind]: pack.previous,
                    [altKey]: pack.priorAlt,
                  });
                  setApplied("");
                  setStatus("Previous address restored in the editor.");
                }}
              >
                Restore previous picture
              </button>
            )}
          </>
        )}
      </fieldset>
      <p role="status">{working ? "Preparing picture…" : status}</p>
    </details>
  );
}
