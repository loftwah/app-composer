import { PreviewReview } from "./brand-preview-review";
import "../styles/loading.css";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import build from "../lib/build.json" with { type: "json" };
import {
  adminBrandConfig,
  adminBrandSkins,
  brandSkinName,
  brandSnapshot,
  brandPreviewPath,
  brandPreviewScreen,
  brandPreviewScreens,
  brandPreviewSizes,
  brandReturnVersion,
  approvedMark,
  compareAdminBrand,
  adminReadingPresets,
  skinPressureNames,
  stageBrandAppearanceReturn,
  type AdminBrandConfig,
  type BrandPreviewScreen,
  type BrandSnapshot,
  type StagedBrandAppearanceReturn,
} from "../lib/admin-brand-contract";
import {
  hapticsAvailable,
  playSkinCue,
  readSensoryPreference,
  sensoryOff,
  skinCuePlan,
  soundAvailable,
  writeSensoryPreference,
  type SkinSensoryPreference,
} from "../lib/brand-skin-feedback";
import { useNavigationGuard } from "./stacks/use-navigation-guard";
import { SkinSpecimen } from "../components/SkinSpecimen";
import { SplitCompare } from "../components/SplitCompare";
import {
  BrandPreviewAgentHandoff,
  readExactBrandPreview,
  rememberedBrandPreviewRequest,
} from "./brand-preview-agent-handoff";
import "../styles/appearance-skins.generated.css";
import "./brand-studio-page.css";

const BASE = "/_emdash/api/plugins/composer-stacks/";
function openPreview(
  event: MouseEvent<HTMLAnchorElement>,
  viewport: keyof typeof brandPreviewSizes,
) {
  const { width, height } = brandPreviewSizes[viewport];
  const opened = window.open(
    event.currentTarget.href,
    "_blank",
    `popup=yes,width=${width},height=${height}`,
  );
  if (opened) {
    opened.opener = null;
    event.preventDefault();
  }
}
function deviceStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
async function call(
  action: string,
  fields: Record<string, unknown> = {},
): Promise<BrandSnapshot> {
  const response = await apiFetch(
    BASE + (action === "read" ? "brandRead?action=read" : "brandWrite"),
    action === "read"
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...fields }),
        },
  );
  const raw = await parseApiResponse<unknown>(
    response,
    "Appearance could not be confirmed. Keep your form and reload the saved version.",
  );
  const parsed = brandSnapshot.safeParse(raw);
  if (!parsed.success)
    throw new Error(
      raw &&
        typeof raw === "object" &&
        "message" in raw &&
        typeof raw.message === "string"
        ? raw.message
        : "Appearance response could not be validated. Your form is retained.",
    );
  return parsed.data;
}
function AppearanceSample({ config }: { config: AdminBrandConfig }) {
  return (
    <div
      className="skin-specimen bs-proof"
      data-composer-skin={config.skin}
      data-composer-pressure={config.skinPressure}
      data-density={config.density}
      data-scale={config.typeScale}
    >
      <div className="skin-specimen-panel">
        <div className="bs-proof-name">
          <img src={approvedMark} alt="" width="36" height="36" />
          <strong>{config.siteName || "Admin name"}</strong>
        </div>
        <div className="bs-proof-foot">
          {config.footerLabel || "Footer label"}
        </div>
      </div>
    </div>
  );
}

function visit(target: HTMLElement | null) {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}

export function BrandStudioPage() {
  const [saved, setSaved] = useState<BrandSnapshot>();
  const [form, setForm] = useState<AdminBrandConfig>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [copying, setCopying] = useState(false);
  const [writingNotes, setWritingNotes] = useState(false);
  const [notesDirty, setNotesDirty] = useState(false);
  const controlsBusy = busy || copying || writingNotes || notesDirty;
  const [screen, setScreen] = useState<BrandPreviewScreen>("overview");
  const [reviewed, setReviewed] = useState(false);
  const [restoreVersion, setRestoreVersion] = useState<number>();
  const appearanceHeading = useRef<HTMLHeadingElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const restoreTrigger = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const failure = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (restoreVersion) visit(reviewHeading.current);
  }, [restoreVersion]);
  useEffect(() => {
    if (error) visit(failure.current);
  }, [error]);
  const savedAction = useRef<"save" | "publish" | "rollback" | null>(null);
  const proofHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!savedAction.current || !saved) return;
    visit(
      savedAction.current === "save" ? previewHeading.current : result.current,
    );
    savedAction.current = null;
  }, [saved]);
  const [returned, setReturned] = useState<
    StagedBrandAppearanceReturn & { version?: number }
  >();
  const [sensory, setSensory] = useState<SkinSensoryPreference>(sensoryOff);
  const [support, setSupport] = useState({ sound: false, haptics: false });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [cueNote, setCueNote] = useState("");
  const alive = useRef(true),
    pending = useRef(false);
  const importControl = useRef<HTMLInputElement>(null);
  const returnPaste = useRef<HTMLTextAreaElement>(null);
  const returnHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (returned) returnHeading.current?.focus();
  }, [returned]);
  const dirty = !!(
    form &&
    saved &&
    JSON.stringify(form) !== JSON.stringify(saved.draft)
  );
  const pendingReturn = Boolean(returned && !returned.version);
  useNavigationGuard({
    changed: dirty || pendingReturn || notesDirty,
    pending: busy || copying || writingNotes,
    onPending: () =>
      setError(
        copying
          ? "Wait for the preview request to finish copying before leaving."
          : "Wait for the saved appearance result before leaving.",
      ),
  });
  async function load() {
    if (pending.current || copying) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await call("read");
      if (alive.current) {
        setSaved(next);
        setForm(next.draft);
        setReviewed(false);
        setRestoreVersion(undefined);
        setReturned(undefined);
      }
    } catch (error) {
      if (alive.current)
        setError(
          error instanceof Error ? error.message : "Appearance unavailable.",
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    const sound = soundAvailable(window),
      haptics = hapticsAvailable(navigator);
    const stored = readSensoryPreference(deviceStorage());
    setSupport({ sound, haptics });
    setSensory({
      sound: stored.sound && sound,
      haptics: stored.haptics && haptics,
    });
    const query = window.matchMedia("(prefers-reduced-motion: reduce)"),
      follow = () => setReducedMotion(query.matches);
    follow();
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  function chooseSensory(patch: Partial<SkinSensoryPreference>) {
    const next = { ...sensory, ...patch };
    setSensory(next);
    writeSensoryPreference(deviceStorage(), next);
  }
  function pressPlate() {
    if (!sensory.sound && !sensory.haptics) {
      setCueNote(
        "Press feedback is off. The plate still shows its pressed edge.",
      );
      return;
    }
    const result = playSkinCue(window, skinCuePlan(reducedMotion), sensory),
      played = [
        result.sound ? "a short tick" : "",
        result.haptics ? "a haptic tap" : "",
      ].filter(Boolean);
    setCueNote(
      played.length
        ? `Press feedback played ${played.join(" and ")}. Nothing else changed.`
        : "This browser did not play or vibrate the press cue. The pressed edge still shows the state.",
    );
  }
  const change = (patch: Partial<AdminBrandConfig>) => {
    if (!controlsBusy && form) {
      setForm({ ...form, ...patch });
      setRestoreVersion(undefined);
      setReviewed(false);
      setNotice("");
    }
  };
  async function mutate(
    action: "save" | "publish" | "rollback",
    targetVersion?: number,
    returnedChange?: StagedBrandAppearanceReturn,
  ) {
    if (!saved || !form || pending.current || copying) return;
    if (
      returnedChange &&
      (dirty || saved.revision !== returnedChange.base.revision)
    ) {
      setError(
        "Review the original saved preview with no unsaved edits before saving this return.",
      );
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const fields =
        action === "save"
          ? {
              expectedRevision: saved.revision,
              config: returnedChange?.candidate ?? adminBrandConfig.parse(form),
              ...(returnedChange
                ? {
                    expectedBuild: returnedChange.base.build,
                    reviewId: returnedChange.base.reviewId,
                  }
                : {}),
            }
          : {
              expectedRevision: saved.revision,
              targetVersion,
              target: saved.target,
            };
      const next = await call(action, fields);
      if (
        returnedChange &&
        (next.revision !== returnedChange.base.revision + 1 ||
          JSON.stringify(next.draft) !==
            JSON.stringify(returnedChange.candidate))
      )
        throw new Error(
          "The returned draft could not be confirmed. Reload the saved appearance before retrying.",
        );
      if (alive.current) {
        setSaved(next);
        setForm(next.draft);
        setReviewed(false);
        setRestoreVersion(undefined);
        setReturned(
          returnedChange
            ? { ...returnedChange, version: next.revision }
            : undefined,
        );
        if (!returnedChange) savedAction.current = action;
        setNotice(
          returnedChange
            ? "Returned change saved as a private draft."
            : action === "save"
              ? "Draft saved. Open an actual admin preview before publishing."
              : action === "publish"
                ? "Appearance published. Reload an admin tab to see the saved result."
                : "Previous published appearance restored as a new version. Earlier versions are retained.",
        );
      }
    } catch (error) {
      if (alive.current)
        setError(
          error instanceof Error
            ? error.message
            : "Appearance could not be confirmed. Reload before retrying.",
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void mutate("save");
  }
  function download() {
    if (!form) return;
    const parsed = adminBrandConfig.safeParse(form);
    if (!parsed.success) {
      setError(
        "Complete the supported appearance fields before exporting. Your entries remain here.",
      );
      return;
    }
    const blob = new Blob([JSON.stringify(parsed.data, null, 2) + "\n"], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "composer-admin-brand.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  async function reviewImport(
    readText: () => string | Promise<string>,
    returnOnly = false,
  ) {
    if (pending.current || copying || !saved) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const text = await readText();
      if (new TextEncoder().encode(text).length > 8000)
        throw Error("Use appearance or agent return JSON of 8 KB or less.");
      const data: unknown = JSON.parse(text);
      if (
        returnOnly ||
        (data &&
          typeof data === "object" &&
          "schema" in data &&
          data.schema === brandReturnVersion)
      ) {
        if (dirty)
          throw new Error(
            "Save or reload your unsaved edits before importing an agent return.",
          );
        const stage = stageBrandAppearanceReturn(
          data,
          saved,
          build.commit,
          window.location.origin,
          rememberedBrandPreviewRequest(),
        );
        await readExactBrandPreview(saved, stage.base.screen, stage.base.build);
        if (alive.current) {
          setReturned(stage);
          setError("");
          setNotice("Agent return ready for review.");
          if (returnOnly && returnPaste.current) returnPaste.current.value = "";
        }
        return;
      }
      const next = adminBrandConfig.parse(data);
      if (JSON.stringify(next.target) !== JSON.stringify(saved.target))
        throw Error(
          "That file belongs to another account, app or environment. Its configuration was not applied.",
        );
      if (!alive.current) return;
      setForm(next);
      setReturned(undefined);
      setReviewed(false);
      setNotice(
        "Imported into this form. Review and save a draft before publishing.",
      );
      setError("");
    } catch (error) {
      if (!alive.current) return;
      setError(
        error instanceof Error &&
          !["ZodError", "SyntaxError"].includes(error.name)
          ? error.message
          : returnOnly
            ? "Paste the full agent return JSON. Current entries were retained."
            : "Use a Composer appearance or agent return JSON file with supported fields. Current entries were retained.",
      );
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const preview = saved?.revision
    ? brandPreviewPath(screen, saved.revision)
    : null;
  const differences =
    saved && form && saved.published
      ? compareAdminBrand(saved.published, form)
      : [];
  const savedDifferences =
    saved && saved.published
      ? compareAdminBrand(saved.published, saved.draft)
      : [];
  const restore = saved?.history.find(
    (entry) => entry.version === restoreVersion,
  );
  return (
    <section
      className="composer-brand-studio"
      aria-busy={busy || copying || writingNotes}
    >
      <header className="bs-header">
        <img src={approvedMark} alt="" width="48" height="48" />
        <div>
          <h1>Brand Studio</h1>
          <p>Try a private draft on your admin screens before publishing.</p>
        </div>
      </header>
      {error && (
        <p ref={failure} tabIndex={-1} role="alert" className="bs-error">
          {error}
        </p>
      )}
      <p
        ref={result}
        tabIndex={-1}
        role="status"
        className="bs-notice"
        data-skeleton={busy && !saved ? "detail" : undefined}
      >
        {busy ? "Confirming saved appearance…" : notice}
      </p>
      {!saved || !form ? (
        <button disabled={controlsBusy} onClick={() => void load()}>
          Reload appearance
        </button>
      ) : (
        <>
          <dl className="bs-scope">
            <div>
              <dt>Application</dt>
              <dd>Composer administration</dd>
            </div>
            <div>
              <dt>Environment</dt>
              <dd>{saved.target.environment}</dd>
            </div>
            <div>
              <dt>Account</dt>
              <dd>{saved.target.account}</dd>
            </div>
            <div>
              <dt>Access</dt>
              <dd>EmDash administrator</dd>
            </div>
          </dl>
          <p className="bs-boundary">
            Publishing changes this admin for everyone on this account and
            environment. Public pages and independent apps keep their own
            settings.
          </p>
          <nav className="bs-route" aria-label="Brand Studio sections">
            <button onClick={() => visit(appearanceHeading.current)}>
              <strong>Edit appearance</strong>
              {dirty
                ? "Unsaved changes"
                : saved.revision
                  ? `Saved version ${saved.revision}`
                  : "Native defaults"}
            </button>
            <button onClick={() => visit(previewHeading.current)}>
              <strong>Preview &amp; publish</strong>
              {saved.publishedVersion
                ? `Published version ${saved.publishedVersion}`
                : "Unpublished"}
            </button>
            <button onClick={() => visit(historyHeading.current)}>
              <strong>Version history</strong>
              Review and restore
            </button>
          </nav>
          <div className="bs-workspace">
            <form onSubmit={submit} className="bs-form">
              <h2 ref={appearanceHeading} tabIndex={-1}>
                Appearance
              </h2>
              <fieldset disabled={controlsBusy}>
                <legend className="bs-visually-hidden">
                  Supported appearance choices
                </legend>
                <label>
                  Admin name
                  <input
                    aria-label="Admin name"
                    aria-describedby="bs-admin-name-help"
                    value={form.siteName}
                    required
                    minLength={2}
                    maxLength={60}
                    onChange={(e) => change({ siteName: e.target.value })}
                  />
                  <small id="bs-admin-name-help">
                    Shown in the header and loading screen. Once the page loads,
                    the tab shows the workspace name.
                  </small>
                </label>
                <label>
                  Footer label
                  <input
                    value={form.footerLabel}
                    required
                    minLength={2}
                    maxLength={60}
                    onChange={(e) => change({ footerLabel: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="bs-quick"
                  onClick={() => visit(proofHeading.current)}
                >
                  Check appearance
                </button>
                <div
                  className="bs-presets"
                  role="group"
                  aria-label="Reading presets"
                >
                  {adminReadingPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={
                        form.density === preset.density &&
                        form.typeScale === preset.typeScale
                      }
                      onClick={() =>
                        change({
                          density: preset.density,
                          typeScale: preset.typeScale,
                        })
                      }
                    >
                      <strong>{preset.name}</strong>
                      <span>{preset.description}</span>
                    </button>
                  ))}
                </div>
                <label>
                  Spacing
                  <select
                    aria-label="Spacing"
                    value={form.density}
                    onChange={(e) =>
                      change({
                        density: e.target.value as AdminBrandConfig["density"],
                      })
                    }
                  >
                    <option value="comfortable">
                      Comfortable — room to read and review
                    </option>
                    <option value="compact">
                      Compact — shorter Composer panels
                    </option>
                  </select>
                </label>
                <label>
                  Text size
                  <select
                    aria-label="Text size"
                    value={form.typeScale}
                    onChange={(e) =>
                      change({
                        typeScale: e.target
                          .value as AdminBrandConfig["typeScale"],
                      })
                    }
                  >
                    <option value="standard">Standard — 16px base</option>
                    <option value="large">Large — 18px base</option>
                  </select>
                </label>
                <fieldset className="bs-skin">
                  <legend>Skin</legend>
                  <p className="bs-hint">
                    An optional tactile treatment for this admin. The Composer
                    default keeps the approved identity and spacing you chose
                    above. Every skin keeps the native controls and labels.{" "}
                    <a href="/appearance" target="_blank" rel="noopener">
                      Open the public skin reference
                    </a>
                    .
                  </p>
                  <div
                    className="bs-skin-choices"
                    role="group"
                    aria-label="Admin skin"
                  >
                    {adminBrandSkins.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={form.skin === option.id}
                        onClick={() => change({ skin: option.id })}
                      >
                        <strong>{option.name}</strong>
                        <span>{option.description}</span>
                      </button>
                    ))}
                  </div>
                  <label>
                    Edge pressure
                    <input
                      type="range"
                      aria-label="Edge pressure"
                      aria-describedby="bs-pressure-help"
                      aria-valuetext={`${skinPressureNames[form.skinPressure - 1]} — ${form.skinPressure} of 4`}
                      min={1}
                      max={4}
                      step={1}
                      value={form.skinPressure}
                      onChange={(e) =>
                        change({ skinPressure: Number(e.target.value) })
                      }
                    />
                    <span className="bs-readout" aria-hidden="true">
                      {skinPressureNames[form.skinPressure - 1]} ·{" "}
                      {form.skinPressure} of 4
                    </span>
                    <small id="bs-pressure-help">
                      Sets how heavy the panel edge, field border and focus ring
                      are. Saved with this appearance.{" "}
                      {form.skin === "composer"
                        ? "Not applied while Composer default is selected."
                        : `Applied to the ${brandSkinName(form.skin)} skin.`}
                    </small>
                  </label>
                  <SkinSpecimen
                    skin={form.skin}
                    pressure={form.skinPressure}
                    label="Local specimen"
                    note="A sample of the chosen skin in this form. It is not a saved preview; open the admin previews for that."
                    status={cueNote}
                    onPress={pressPlate}
                  />
                  <div className="bs-sensory">
                    <h3>Press feedback</h3>
                    <p className="bs-hint" id="bs-sensory-help">
                      Both are off until you turn them on, are stored on this
                      device only, and never reach anyone else using this admin.
                      The sample action is the only control that plays them.
                    </p>
                    <label className="bs-check">
                      <input
                        type="checkbox"
                        checked={sensory.sound}
                        disabled={!support.sound}
                        aria-describedby="bs-sensory-help"
                        onChange={(e) =>
                          chooseSensory({ sound: e.target.checked })
                        }
                      />
                      <span>
                        Sound cue on this device
                        <small>
                          {support.sound
                            ? "One short tick after you press the sample. No typing sounds, no autoplay."
                            : "This browser does not expose Web Audio, so sound stays off."}
                        </small>
                      </span>
                    </label>
                    <label className="bs-check">
                      <input
                        type="checkbox"
                        checked={sensory.haptics}
                        disabled={!support.haptics}
                        aria-describedby="bs-sensory-help"
                        onChange={(e) =>
                          chooseSensory({ haptics: e.target.checked })
                        }
                      />
                      <span>
                        Haptic tap on supported devices
                        <small>
                          {support.haptics
                            ? "One brief vibration after you press the sample. The device may ignore it."
                            : "This browser does not report vibration support, which is usual on iPhones and desktops, so haptics stay off."}
                        </small>
                      </span>
                    </label>
                    <p className="bs-hint">
                      Reduced motion is {reducedMotion ? "on" : "off"} in this
                      browser.{" "}
                      {reducedMotion
                        ? "The sample keeps its direct visual press and skips the settle tick and the haptic tap."
                        : "No part of this skin animates; feedback only confirms a press you made."}
                    </p>
                  </div>
                </fieldset>
                <div className="bs-identity">
                  <img
                    src={approvedMark}
                    alt="Approved orange and white merging-block mark"
                    width="64"
                    height="64"
                  />
                  <p>
                    <strong>Composer orange</strong>
                    <br />
                    The approved mark and accessible light/dark variants. Native
                    action and status icons keep EmDash’s Phosphor system.
                  </p>
                </div>
                <div className="bs-actions">
                  <button
                    className="bs-primary"
                    type="submit"
                    disabled={!dirty && saved.revision > 0}
                  >
                    Save draft
                  </button>
                  <button type="button" onClick={download}>
                    Export configuration
                  </button>
                </div>
                <label className="bs-import">
                  Import configuration
                  <input
                    ref={importControl}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file)
                        void reviewImport(() => {
                          if (file.size > 8000)
                            throw Error(
                              "Choose an appearance JSON file of 8 KB or less.",
                            );
                          return file.text();
                        });
                    }}
                  />
                </label>
                <p className="bs-hint">
                  Accepts appearance JSON or a return from your latest request
                  in this browser.
                </p>
                <details className="bs-return-paste">
                  <summary>Paste an agent return</summary>
                  <label>
                    Agent return JSON
                    <textarea ref={returnPaste} rows={5} spellCheck={false} />
                  </label>
                  <p className="bs-hint">
                    Use the return from your latest preview request in this
                    browser.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void reviewImport(
                        () => returnPaste.current?.value ?? "",
                        true,
                      )
                    }
                  >
                    Review pasted return
                  </button>
                </details>
              </fieldset>
              <p className="bs-state">
                {dirty
                  ? "Unsaved changes — previews still show the saved draft."
                  : saved.revision
                    ? `Saved version ${saved.revision}.`
                    : "Defaults have not been saved."}
              </p>
              <p className="bs-boundary">
                Use{" "}
                <a href="/launch-kit" target="_blank" rel="noopener">
                  Launch Kit
                </a>{" "}
                for app icons and sharing images, and browse{" "}
                <a href="/share" target="_blank" rel="noopener">
                  Composer Share
                </a>{" "}
                for artwork. Both links open in a new tab.
              </p>
            </form>
            <aside className="bs-preview">
              <h2 ref={proofHeading} tabIndex={-1}>
                {dirty
                  ? "Unsaved appearance"
                  : saved.revision
                    ? `Saved version ${saved.revision}`
                    : "Starting appearance"}
              </h2>
              <AppearanceSample config={form} />
              <p className="bs-proof-note">
                {brandSkinName(form.skin)} ·{" "}
                {form.typeScale === "large" ? "18px" : "16px"} text ·{" "}
                {form.density === "compact" ? "16px" : "24px"} panel spacing
              </p>
              <button
                type="button"
                className="bs-quick"
                onClick={() => visit(appearanceHeading.current)}
              >
                Back to appearance
              </button>
              <h3>Changes to the published admin</h3>
              <p>
                {saved.publishedVersion
                  ? `Published version ${saved.publishedVersion} remains active until you publish or restore.`
                  : "The native default remains active until your first publication."}
              </p>
              {differences.length ? (
                <dl className="bs-differences">
                  {differences.map((item) => (
                    <div key={item.key}>
                      <dt>{item.label}</dt>
                      <dd>
                        <span>{item.before}</span>
                        <span aria-hidden="true"> → </span>
                        <strong>{item.after}</strong>
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="bs-hint">
                  {saved.published
                    ? "Your form matches the published appearance."
                    : "Save a draft to begin."}
                </p>
              )}
              {saved.published && (
                <section
                  className="bs-compare"
                  aria-labelledby="bs-compare-title"
                >
                  <h3 id="bs-compare-title">Published and saved draft</h3>
                  <p className="bs-hint">
                    Slide to compare saved names, footers, spacing and skins.
                    Unsaved edits stay out of this view.
                  </p>
                  <SplitCompare
                    label="Compare the published appearance with the saved draft"
                    beforeLabel={`Published version ${saved.publishedVersion}`}
                    afterLabel={`Saved draft version ${saved.revision}`}
                    before={<AppearanceSample config={saved.published} />}
                    after={<AppearanceSample config={saved.draft} />}
                  />
                  <p className="bs-hint">
                    {savedDifferences.length
                      ? `${savedDifferences.length} saved ${
                          savedDifferences.length === 1
                            ? "field differs"
                            : "fields differ"
                        } from the published appearance.`
                      : "The saved draft matches the published appearance."}
                  </p>
                </section>
              )}
              <details className="bs-palette">
                <summary>Semantic colours and identity</summary>
                <p>
                  The approved palette keeps action, focus and status meanings
                  consistent in both native themes.
                </p>
                <dl>
                  <div>
                    <dt>Composer signal</dt>
                    <dd>
                      <span className="bs-swatch bs-signal" />
                      #FC5B05 · charcoal text
                    </dd>
                  </div>
                  <div>
                    <dt>Native action / light focus</dt>
                    <dd>
                      <span className="bs-swatch bs-action" />
                      #C74400 · white text
                    </dd>
                  </div>
                  <div>
                    <dt>Dark links / focus</dt>
                    <dd>
                      <span className="bs-swatch bs-signal" />
                      #FC5B05 · native dark surface
                    </dd>
                  </div>
                </dl>
                <p>
                  Status colours remain owned by EmDash. Reading presets
                  preserve your name, footer and approved mark.
                </p>
              </details>
              <h2 ref={previewHeading} tabIndex={-1}>
                Try the saved draft
              </h2>
              {dirty && (
                <p className="bs-unsaved">
                  Save your changes to include them in a preview. Publishing is
                  paused while you edit.
                </p>
              )}
              {saved.publishedVersion && (
                <a
                  className="bs-verify"
                  href={`/_emdash/admin/plugins/composer-stacks/${screen}`}
                  target="_blank"
                  rel="noopener"
                >
                  Check published {brandPreviewScreens[screen]} in a new tab
                </a>
              )}
              <p>
                {saved.revision
                  ? `Preview version ${saved.revision} in the native admin. Only administrators can see this preview.`
                  : "Save a draft to try it in the native admin."}
              </p>
              <label>
                Screen
                <select
                  aria-label="Screen"
                  value={screen}
                  disabled={controlsBusy}
                  onChange={(e) => {
                    setScreen(brandPreviewScreen.parse(e.target.value));
                    setReviewed(false);
                  }}
                >
                  {Object.entries(brandPreviewScreens).map(([path, label]) => (
                    <option key={path} value={path}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {preview && (
                <div className="bs-preview-links">
                  {(
                    Object.keys(
                      brandPreviewSizes,
                    ) as (keyof typeof brandPreviewSizes)[]
                  ).map((label) => (
                    <a
                      key={label}
                      href={preview}
                      target="_blank"
                      rel="noopener"
                      onClick={(event) => openPreview(event, label)}
                    >
                      Open {label} preview
                    </a>
                  ))}
                </div>
              )}
              <p className="bs-hint">
                Your browser may open a tab instead of a sized window. Phone
                previews can be checked at 390px; use the native theme menu to
                inspect light and dark.
              </p>
              {preview && (
                <PreviewReview
                  snapshot={saved}
                  build={build.commit}
                  screen={screen}
                  disabled={dirty || busy || copying || pendingReturn}
                  lock={setWritingNotes}
                  markDirty={setNotesDirty}
                />
              )}
              {notesDirty && (
                <p>Save or discard your notes to resume appearance editing.</p>
              )}
              {preview && (
                <BrandPreviewAgentHandoff
                  snapshot={saved}
                  screen={screen}
                  build={build.commit}
                  disabled={busy || dirty || writingNotes || notesDirty}
                  onCopyingChange={setCopying}
                />
              )}
              {returned && (
                <section
                  className="bs-return"
                  aria-labelledby="bs-return-title"
                >
                  <h3 id="bs-return-title" tabIndex={-1} ref={returnHeading}>
                    Agent return
                  </h3>
                  <p className="bs-hint">
                    {brandPreviewScreens[returned.base.screen]} ·{" "}
                    {returned.base.viewport} · original version{" "}
                    {returned.base.revision}
                    {returned.version
                      ? ` · returned version ${returned.version}`
                      : ""}
                  </p>
                  <dl className="bs-differences">
                    {returned.differences.map(
                      ({ key, label, before, after }) => (
                        <div key={key}>
                          <dt>{label}</dt>
                          <dd>
                            {before} → <strong>{after}</strong>
                          </dd>
                        </div>
                      ),
                    )}
                  </dl>
                  <div className="bs-preview-links">
                    <a
                      href={brandPreviewPath(
                        returned.base.screen,
                        returned.base.revision,
                      )}
                      target="_blank"
                      rel="noopener"
                      onClick={(event) =>
                        openPreview(event, returned.base.viewport)
                      }
                    >
                      Open original preview
                    </a>
                    {returned.version ? (
                      <a
                        href={brandPreviewPath(
                          returned.base.screen,
                          returned.version,
                        )}
                        target="_blank"
                        rel="noopener"
                        onClick={(event) =>
                          openPreview(event, returned.base.viewport)
                        }
                      >
                        Open returned preview
                      </a>
                    ) : (
                      <button
                        className="bs-primary"
                        type="button"
                        disabled={controlsBusy || dirty}
                        onClick={() => void mutate("save", undefined, returned)}
                      >
                        Save returned change as draft
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={controlsBusy}
                      onClick={() => {
                        setReturned(undefined);
                        importControl.current?.focus();
                      }}
                    >
                      {returned.version ? "Close comparison" : "Discard return"}
                    </button>
                  </div>
                </section>
              )}
              <div className="bs-publish">
                <h3>Publish deliberately</h3>
                <p>
                  Current appearance:{" "}
                  {saved.publishedVersion
                    ? `published version ${saved.publishedVersion}`
                    : "native defaults"}
                  . Publishing applies the saved version to everyone using this
                  Composer admin.
                </p>
                <label className="bs-check">
                  <input
                    type="checkbox"
                    disabled={controlsBusy || dirty || !saved.revision}
                    checked={reviewed}
                    onChange={(e) => setReviewed(e.target.checked)}
                  />
                  I reviewed the saved draft on the screens I need.
                </label>
                <button
                  disabled={
                    controlsBusy || dirty || !reviewed || !saved.revision
                  }
                  onClick={() => void mutate("publish", saved.revision)}
                >
                  Publish saved appearance
                </button>
              </div>
            </aside>
          </div>
          <section className="bs-history">
            <h2 ref={historyHeading} tabIndex={-1}>
              Saved versions
            </h2>
            <p>
              Publishing and restoring create a new version. Earlier
              configurations stay available.
            </p>
            {!saved.history.length ? (
              <p>No versions saved yet.</p>
            ) : (
              <ol>
                {saved.history.map((entry) => (
                  <li key={entry.version}>
                    <div>
                      <strong>
                        Version {entry.version} ·{" "}
                        {entry.event === "draft"
                          ? "saved draft"
                          : entry.event === "publish"
                            ? "published"
                            : "restored"}
                      </strong>
                      <p>
                        {entry.config.siteName} · {entry.config.density} spacing
                        · {entry.config.typeScale} text
                        {entry.config.skin !== "composer"
                          ? ` · ${brandSkinName(entry.config.skin)}, ${skinPressureNames[entry.config.skinPressure - 1].toLowerCase()} edge`
                          : ""}
                        {entry.version === saved.publishedVersion
                          ? " · current appearance"
                          : ""}
                      </p>
                      <small>{entry.createdAt} UTC</small>
                    </div>
                    <div className="bs-actions">
                      <a
                        href={`/_emdash/admin/plugins/composer-stacks/overview?brandPreview=${entry.version}`}
                        target="_blank"
                        rel="noopener"
                      >
                        Preview version {entry.version}
                      </a>
                      {entry.event !== "draft" &&
                        entry.version !== saved.publishedVersion && (
                          <button
                            disabled={controlsBusy || dirty}
                            onClick={(e) => {
                              restoreTrigger.current = e.currentTarget;
                              setRestoreVersion(entry.version);
                              setReviewed(false);
                            }}
                          >
                            Review restore of version {entry.version}
                          </button>
                        )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {restore && saved.published && (
              <section
                className="bs-restore"
                aria-label="Review appearance restore"
              >
                <h3 ref={reviewHeading} tabIndex={-1}>
                  Restore version {restore.version}
                </h3>
                <AppearanceSample config={restore.config} />
                <p>
                  This replaces published version {saved.publishedVersion} and
                  the saved draft for {saved.target.account} in{" "}
                  {saved.target.environment}. All earlier versions remain
                  available.
                </p>
                <dl className="bs-differences">
                  {compareAdminBrand(saved.published, restore.config).map(
                    (item) => (
                      <div key={item.key}>
                        <dt>{item.label}</dt>
                        <dd>
                          {item.before} → <strong>{item.after}</strong>
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
                {compareAdminBrand(saved.published, restore.config).length ===
                  0 && (
                  <p>
                    The selected version has the same appearance as the current
                    publication.
                  </p>
                )}
                <div className="bs-actions">
                  <button
                    disabled={controlsBusy || dirty}
                    onClick={() => void mutate("rollback", restore.version)}
                  >
                    Confirm restore of version {restore.version}
                  </button>
                  <button
                    disabled={controlsBusy}
                    onClick={() => {
                      setRestoreVersion(undefined);
                      visit(restoreTrigger.current);
                    }}
                  >
                    Cancel restore
                  </button>
                </div>
              </section>
            )}
            <button
              disabled={controlsBusy}
              onClick={() => {
                if (
                  (!dirty && !pendingReturn) ||
                  window.confirm(
                    "Reload the saved appearance and discard these unsaved changes?",
                  )
                )
                  void load();
              }}
            >
              Reload saved appearance
            </button>
          </section>
        </>
      )}
    </section>
  );
}
