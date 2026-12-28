import { useState, useEffect, useRef } from "react";
import {
  identityFields,
  identityFieldsFrom,
  socials,
  visibleSocials,
} from "../lib/miniapp-profile-identity.mjs";
import { ProfilePicture, localDownload } from "./profile-picture";
import "./profile-identity-tools.css";
type Values = Record<string, string>;
const keys = Object.keys(socials) as (keyof typeof socials)[];
const pack = (config: Values) => ({
  format: "linkarooie.identity",
  version: 1,
  fields: identityFieldsFrom(config),
});
export function IdentityTools<T extends Values>({
  config,
  change,
  busy,
  init = false,
  approve,
}: {
  config: T;
  change: (value: T) => void;
  busy: boolean;
  init?: boolean;
  approve?: false | (() => Promise<void>);
}) {
  const [message, setMessage] = useState("");
  const [review, setReview] = useState<Values>();
  const revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  const order = config.socialOrder
    ? config.socialOrder.split(",").filter((k) => Object.hasOwn(socials, k))
    : keys.filter((k) => k !== "bluesky");
  const edit = (key: string, value: string) =>
    change({ ...config, [key]: value });
  const setOrder = (items: string[]) =>
    edit("socialOrder", items.join(",") || "none");
  const move = (key: string, offset: number) => {
    const next = [...order],
      i = next.indexOf(key);
    next.splice(i, 1);
    next.splice(i + offset, 0, key);
    setOrder(next);
  };
  async function save() {
    try {
      const data = pack(config);
      if (!Object.keys(data.fields).length) {
        setMessage("Add identity details before downloading a file.");
        return;
      }
      if (approve === false) return;
      const id = revision.current;
      if (approve) await approve();
      if (id !== revision.current) return;
      localDownload(
        new TextEncoder().encode(JSON.stringify(data, null, 2)),
        "linkarooie-identity.json",
        "application/json",
      );
      setMessage(
        "Keep this file private. It includes unpublished profile details and any hidden addresses in these fields.",
      );
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function read(file: File) {
    const id = ++revision.current;
    setReview(undefined);
    try {
      if (file.size > 49152) throw Error();
      const data = JSON.parse(await file.text());
      if (id !== revision.current) return;
      if (
        data?.format !== "linkarooie.identity" ||
        data.version !== 1 ||
        Object.keys(data).length !== 3 ||
        !data.fields ||
        typeof data.fields !== "object" ||
        Array.isArray(data.fields)
      )
        throw Error();
      const next = identityFieldsFrom(data.fields);
      if (
        !Object.keys(next).length ||
        Object.keys(data.fields).length !== Object.keys(next).length
      )
        throw Error();
      setReview(next);
      setMessage("Review the fields below before changing this editor.");
    } catch {
      if (id === revision.current)
        setMessage(
          "Choose a Linkarooie identity file with supported text and public HTTPS addresses. Nothing changed.",
        );
    }
  }
  return (
    <div className="lr-identity">
      <details className="lr-tool">
        <summary>Bio, colours and sharing</summary>
        <fieldset disabled={busy}>
          <legend>What visitors see</legend>
          <label>
            Longer bio
            <textarea
              maxLength={1000}
              rows={4}
              value={config.bio || ""}
              onChange={(e) => edit("bio", e.target.value)}
            />
          </label>
          <label>
            Accent
            <select
              value={config.accent || ""}
              onChange={(e) => edit("accent", e.target.value)}
            >
              <option value="">Linkarooie</option>
              <option value="lagoon">Lagoon</option>
              <option value="orchid">Orchid</option>
              <option value="sunset">Sunset</option>
            </select>
          </label>
          <div className="lr-sample" data-colour={config.accent || ""}>
            <strong>
              {config.shareTitle || config.title || "Your profile name"}
            </strong>
            <p>
              {config.shareDescription ||
                config.intro ||
                "Your introduction appears here."}
            </p>
          </div>
          <p>
            Leave the sharing fields empty to use your name and introduction. An
            approved card keeps its own image description.
          </p>
          {(
            [
              "shareTitle",
              "shareDescription",
              "shareAlt",
              "avatarAlt",
              "bannerAlt",
            ] as const
          ).map((key) => (
            <label key={key}>
              {identityFields[key][0]}
              <input
                maxLength={identityFields[key][1]}
                value={config[key] || ""}
                onChange={(e) => edit(key, e.target.value)}
              />
            </label>
          ))}
        </fieldset>
      </details>
      <details className="lr-tool">
        <summary>Choose and order social links</summary>
        <fieldset disabled={busy}>
          <legend>Public link order</legend>
          <p>
            Tick the links to show. Only links with an address appear. Unticking
            keeps your saved address private.
          </p>
          {(
            [
              "mastodon",
              "instagram",
              "youtube",
              "customLabel",
              "customLink",
            ] as const
          ).map((key) => (
            <label key={key}>
              {identityFields[key][0]}
              <input
                type={key === "customLabel" ? "text" : "url"}
                maxLength={identityFields[key][1]}
                value={config[key] || ""}
                onChange={(e) => edit(key, e.target.value)}
              />
            </label>
          ))}
          {[...order, ...keys.filter((k) => !order.includes(k))].map((key) => {
            const i = order.indexOf(key),
              label = socials[key as keyof typeof socials];
            return (
              <div key={key} className="lr-line">
                <label>
                  <input
                    type="checkbox"
                    checked={i >= 0}
                    onChange={() =>
                      setOrder(
                        i < 0
                          ? [...order, key]
                          : order.filter((k) => k !== key),
                      )
                    }
                  />
                  {label}
                </label>
                {i >= 0 && (
                  <>
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={"Move " + label + " up"}
                      onClick={() => move(key, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === order.length - 1}
                      aria-label={"Move " + label + " down"}
                      onClick={() => move(key, 1)}
                    >
                      ↓
                    </button>
                  </>
                )}
              </div>
            );
          })}
          <p>Visible links with an address</p>
          <ol>
            {visibleSocials(config).map(({ key, label, href }) => (
              <li key={key}>
                {label} · {new URL(href).hostname}
              </li>
            ))}
          </ol>
        </fieldset>
      </details>
      {approve !== false && (
        <ProfilePicture
          approve={approve}
          config={config}
          change={(v) => change({ ...config, ...v })}
          busy={busy}
        />
      )}
      <details className="lr-tool" open={init || undefined}>
        <summary>Move identity details between editors</summary>
        <p>
          Keep a private file for the bio, accent, sharing text, image
          descriptions, link order and additional social fields above. The file
          leaves your account, existing app settings, photos and publication
          alone.
        </p>
        {approve !== false && (
          <button type="button" disabled={busy} onClick={save}>
            Download identity details
          </button>
        )}
        <label>
          Review identity file
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void read(f);
            }}
          />
        </label>
        <p role="status">{message}</p>
        {review && (
          <>
            <dl>
              {Object.entries(review).map(([key, value]) => (
                <div key={key}>
                  <dt>
                    {identityFields[key as keyof typeof identityFields][0]}
                  </dt>
                  <dd>Now · {config[key] || "Empty"}</dd>
                  <dd>File · {value || "Empty"}</dd>
                </div>
              ))}
            </dl>
            <p>Public links after this change</p>
            <ol>
              {visibleSocials({ ...config, ...review }).map((l) => (
                <li key={l.key}>
                  {l.label} · {l.href}
                </li>
              ))}
            </ol>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                change({ ...config, ...review });
                setReview(undefined);
                setMessage(
                  "Applied to the editor. Nothing saved or published.",
                );
              }}
            >
              Use these details in editor
            </button>
            <button
              type="button"
              onClick={() => {
                setReview(undefined);
                setMessage("Kept the current details.");
              }}
            >
              Keep current details
            </button>
          </>
        )}
      </details>
    </div>
  );
}
export default function InitIdentity() {
  const [config, setConfig] = useState<Values>({});
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <p role="status">Opening the local identity editor…</p>;
  return (
    <details className="lr-tool">
      <summary>Linkarooie identity and photos</summary>
      <p>
        These optional details stay in this tab. Download them separately before
        leaving. Once your app is ready, review the identity file in My apps or
        in the owner editor. The project draft and deployment use the original
        app settings.
      </p>
      <IdentityTools init config={config} change={setConfig} busy={false} />
    </details>
  );
}
