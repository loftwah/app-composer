import { useState, useRef, useEffect } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { carryFile, transferLimit } from "../../lib/carry-file.ts";
type Snapshot = {
  scope: string;
  retired: string | null;
  version: string | null;
  info: ReturnType<typeof carryFile>;
};
type Reply =
  ({ ok: true; file?: string } & Snapshot) | { ok: false; code: string };
const invalid =
  "Choose an original Carry / forward transfer file. Keep older backups on your device.";
const conflict =
  "Another copy may be newer. Keep your local file, refresh and download the saved copy. Reopen it in Carry / forward before repeating your edits.";
export function CarryTransfer({
  workspace,
  access,
  onPending,
  blocked,
}: {
  workspace: string;
  access: number;
  onPending: (busy: boolean) => void;
  blocked: boolean;
}) {
  const [record, set] = useState<Snapshot>();
  const [local, choose] = useState<{
    raw: string;
    slot: string;
    revision: number;
  }>();
  const [message, say] = useState("");
  const [working, update] = useState(false);
  const busy = working || blocked;
  const wait = (value: boolean) => {
    update(value);
    onPending(value);
  };
  const [confirm, ask] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  const mounted = useRef(false);
  const pending = useRef(false);
  const target = location.hash === "#carry-transfer";
  useEffect(() => {
    mounted.current = true;
    if (target) panel.current?.scrollIntoView({ block: "center" });
    return () => {
      mounted.current = false;
    };
  }, [target]);
  const current = record?.info;
  const compatible =
    local &&
    record &&
    (current
      ? current.slot === local.slot && current.revision + 1 === local.revision
      : local.revision === 1 && local.slot !== record.retired);
  async function run(action: "inspect" | "save" | "download" | "reset") {
    if (pending.current || busy) return;
    pending.current = true;
    wait(true);
    say("");
    ask(false);
    try {
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/carryTransfer",
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspace,
            access,
            action,
            ...(action === "inspect"
              ? {}
              : { scope: record?.scope, expected: record?.version }),
            ...(action === "save" ? { file: local?.raw } : {}),
            ...(action === "reset" ? { confirm: true } : {}),
          }),
        },
      );
      const result = await parseApiResponse<Reply>(
        response,
        "Could not check the transfer.",
      );
      if (!mounted.current) return;
      if (!result.ok) {
        choose(undefined);
        set(undefined);
        say(
          result.code === "changed"
            ? conflict
            : result.code === "file"
              ? invalid
              : result.code === "access"
                ? "Only a signed-in site administrator who owns this workspace can transfer a file. Refresh workspace access."
                : "Keep the file and refresh to check what was saved.",
        );
        return;
      }
      if (record && record.scope !== result.scope) choose(undefined);
      set({
        scope: result.scope,
        retired: result.retired,
        version: result.version,
        info: result.info,
      });
      if (action === "download") {
        if (!result.file || !carryFile(result.file)) throw Error();
        const url = URL.createObjectURL(
          new Blob([result.file], { type: "application/json" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = "carry-transfer.state.enc.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        say(
          "Check your downloads. Reopen the file in Carry / forward with its original passphrase.",
        );
      } else if (action === "save" || action === "reset") {
        choose(undefined);
        say(
          action === "save"
            ? "Saved. On your other device, open this workspace and download the copy."
            : "Removed the workspace copy. Local files stay on your devices.",
        );
      }
    } catch {
      choose(undefined);
      set(undefined);
      say(
        "Could not confirm the result. Keep your file and refresh before trying again. Check that you’re signed in as a site administrator.",
      );
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  return (
    <details ref={panel} id="carry-transfer" open={target || undefined}>
      <summary>Move a fictional profile between devices</summary>
      <p>
        Download a transfer from{" "}
        <a
          href="https://ai.loftwah.com/#transfer-panel"
          target="_blank"
          rel="noreferrer"
        >
          Carry / forward
        </a>
        . This workspace keeps one encrypted copy for your administrator
        account. Use invented examples only. Keep your passphrase and a backup
        separately.
      </p>
      <button disabled={busy} type="button" onClick={() => run("inspect")}>
        {record ? "Refresh transfer" : "Check saved transfer"}
      </button>
      {record && (
        <>
          <p>
            {current
              ? "Saved revision " +
                current.revision +
                " · File starting " +
                current.slot.slice(0, 8)
              : "No copy saved here."}
          </p>
          {current && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run("download")}
            >
              Download saved copy
            </button>
          )}
          <label>
            Choose an encrypted transfer
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={async (e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                choose(undefined);
                say("");
                ask(false);
                if (!file) return;
                wait(true);
                try {
                  if (file.size > transferLimit) throw Error();
                  const raw = new TextDecoder("utf-8", {
                    fatal: true,
                    ignoreBOM: true,
                  }).decode(await file.arrayBuffer());
                  const info = carryFile(raw);
                  if (!info) throw Error();
                  choose({ ...info, raw });
                } catch {
                  say(invalid);
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          {local && (
            <>
              <p>
                Selected revision {local.revision} · File starting{" "}
                {local.slot.slice(0, 8)}.{" "}
                {compatible
                  ? "Only Carry / forward can verify the contents."
                  : current
                    ? conflict
                    : "Start a new transfer with a fresh file ID and revision 1."}
              </p>
              {compatible && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run("save")}
                >
                  {current
                    ? "Replace saved copy with revision " + local.revision
                    : "Save encrypted copy"}
                </button>
              )}
            </>
          )}
          {current && (
            <div>
              {confirm ? (
                <>
                  <p>
                    This removes the saved transfer for this account. Check your
                    local backup first.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run("reset")}
                  >
                    Confirm removal
                  </button>{" "}
                  <button type="button" onClick={() => ask(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" disabled={busy} onClick={() => ask(true)}>
                  Remove saved copy
                </button>
              )}
            </div>
          )}
        </>
      )}
      <p role="status">{busy ? "Checking…" : message}</p>
    </details>
  );
}
