import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
} from "react";
import {
  achievementUnsaved,
  type AchievementDraft,
} from "../achievements-admin";
import { tagUnsaved, type TagDraft } from "../tags-admin";
import {
  profileFileUnsaved,
  type ProfileFileDraft,
} from "../profile-settings-admin";
import { call } from "./api";
import { callCollection, type CollectionRequest } from "./collection-api";
import type {
  AppID,
  LinkDraft,
  SiteID,
  StyleDraft,
  Snapshot,
  NewLink,
} from "./types";
import type { ShareCardSnapshot } from "../../lib/miniapp-share-card.mjs";
export function useMiniapps() {
  const emptyLink: NewLink = { title: "", description: "", url: "" };
  const [site, setSite] = useState<SiteID>(() => {
    if (typeof window === "undefined") return "operator";
    return new URLSearchParams(window.location.search).get("site") ===
      "creator-hub"
      ? "creator-hub"
      : "operator";
  });
  const [newLink, setNewLink] = useState<NewLink>(emptyLink);
  const linkGeneration = useRef(0);
  const changeNewLink = (value: NewLink) => {
    linkGeneration.current += 1;
    setNewLink(value);
  };
  const [achievementDraft, setAchievementDraft] = useState<AchievementDraft>();
  const [tagDraft, setTagDraft] = useState<TagDraft>();
  const [profileFileDraft, setProfileFileDraft] = useState<ProfileFileDraft>();
  const [linkDrafts, setLinkDrafts] = useState<Record<string, LinkDraft>>({});
  const [styleDrafts, setStyleDrafts] = useState<Record<string, StyleDraft>>(
    {},
  );
  const linkEdit = (id: string, value?: LinkDraft) =>
    setLinkDrafts((previous) => {
      const next = { ...previous };
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
  const styleEdit = (id: string, value?: StyleDraft) =>
    setStyleDrafts((previous) => {
      const next = { ...previous };
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
  const [selected, setSelected] = useState<AppID>(() => {
    if (typeof window === "undefined") return "guestbook";
    const values = new URLSearchParams(window.location.search).getAll("app");
    return values.length === 1 && values[0] === "showcase"
      ? "showcase"
      : "guestbook";
  });
  const [visible, setVisible] = useState(12);
  const [showHidden, setShowHidden] = useState(false);
  const [snapshots, setSnapshots] = useState<Partial<Record<AppID, Snapshot>>>(
    {},
  );
  const [errors, setErrors] = useState<Partial<Record<AppID, string>>>({});
  const [photoDirty, setPhotoDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [drafts, setDrafts] = useState<{
    guestbook?: Record<string, string>;
    showcase?: Snapshot["config"];
  }>({});
  const mutating = useRef(false);
  const generation = useRef(0);
  const unsaved =
    busy ||
    photoDirty ||
    Object.values(newLink).some(Boolean) ||
    profileFileUnsaved(profileFileDraft) ||
    achievementUnsaved(achievementDraft) ||
    tagUnsaved(tagDraft) ||
    Object.values(linkDrafts).some((draft) =>
      (["title", "description", "url", "status"] as const).some(
        (key) => draft.from[key] !== draft.value[key],
      ),
    ) ||
    Object.values(styleDrafts).some(
      (draft) =>
        draft.from.icon !== draft.value.icon ||
        draft.from.pinned !== draft.value.pinned ||
        draft.from.group !== draft.value.group,
    ) ||
    Object.entries(drafts).some(([app, values]) =>
      Object.entries(values ?? {}).some(
        ([key, value]) => value !== snapshots[app as AppID]?.config[key],
      ),
    );
  useEffect(() => {
    if (!unsaved) return;
    const leaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leaving);
    return () => window.removeEventListener("beforeunload", leaving);
  }, [unsaved]);
  const changeSite = (next: SiteID) => {
    if (next === site) return;
    if (unsaved) {
      setMessage(
        "Save or discard your current app changes before switching deployments.",
      );
      return;
    }
    setSite(next);
    setSnapshots({});
    setErrors({});
    setDrafts({});
    changeNewLink(emptyLink);
    setLinkDrafts({});
    setStyleDrafts({});
    setAchievementDraft(undefined);
    setTagDraft(undefined);
    setProfileFileDraft(undefined);
    setMessage("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "creator-hub") url.searchParams.set("site", "creator-hub");
      else url.searchParams.delete("site");
      window.history.replaceState({}, "", url);
    }
  };
  const reload = useCallback(async () => {
    const version = ++generation.current;
    const results = await Promise.allSettled(
      (["guestbook", "showcase"] as AppID[]).map((app) =>
        call(app, "snapshot", {}, site),
      ),
    );
    const next: Partial<Record<AppID, Snapshot>> = {},
      failures: Partial<Record<AppID, string>> = {};
    results.forEach((result, index) => {
      const app = (["guestbook", "showcase"] as AppID[])[index];
      if (result.status === "fulfilled") next[app] = result.value;
      else failures[app] = result.reason.message;
    });
    if (version === generation.current) {
      setSnapshots(next);
      setErrors(failures);
    }
  }, [site]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const act = async (
    app: AppID,
    action: string,
    fields: Record<string, unknown>,
    success: string,
    failed?: (message: string, code?: string) => void,
  ) => {
    if (mutating.current) return false;
    mutating.current = true;
    setBusy(true);
    setMessage("Saving…");
    try {
      await call(app, action, fields, site);
      setMessage(success);
      await reload();
      return true;
    } catch (error) {
      const failure =
        error instanceof Error
          ? error.message
          : "The action failed. Refresh before retrying.";
      setMessage(failure);
      const code =
        error instanceof Error && "code" in error
          ? String(error.code)
          : undefined;
      failed?.(failure, code);
      if (
        code === "CONFLICT" ||
        ((action === "achievement" || action === "tag") && code !== "INVALID")
      )
        await reload();
      return false;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };
  const restoreCollection = async (restore: Record<string, unknown>) => {
    if (mutating.current || site !== "operator" || selected !== "showcase")
      throw Error("Open the operator profile and wait for other changes.");
    mutating.current = true;
    setBusy(true);
    try {
      const result = await call(
        "showcase",
        "restore-collection",
        { restore },
        site,
      );
      if (restore.action === "apply") {
        setDrafts((previous) => {
          const next = { ...previous };
          delete next.showcase;
          return next;
        });
        await reload();
        return result;
      }
      return result.review;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };
  const profileRequest = async (
    operation: "export" | "review" | "apply",
    fields: Record<string, unknown> = {},
  ) => {
    if (mutating.current)
      throw Error("Wait for the current app action to finish.");
    mutating.current = true;
    setBusy(true);
    try {
      const result = await call(
        "showcase",
        "profile-settings",
        {
          operation,
          ...fields,
        },
        site,
      );
      if (operation === "apply") {
        setDrafts((previous) => {
          const next = { ...previous };
          delete next.showcase;
          return next;
        });
        await reload();
        setMessage("Profile settings applied.");
      }
      return result;
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The settings request could not be confirmed.",
      );
      if (
        operation === "apply" &&
        (!(error instanceof Error) ||
          !("code" in error) ||
          error.code !== "INVALID")
      )
        await reload();
      throw error;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };
  const collectionRequest: CollectionRequest = async (action, fields) => {
    if (site !== "operator")
      throw Error(
        "Saved visitor-book collection controls remain on the operator pair.",
      );
    if (mutating.current)
      throw Error("Wait for the current app action to finish.");
    mutating.current = true;
    setBusy(true);
    try {
      const result = await callCollection(action, fields);
      if (action === "feature-resource" || action === "collection-check")
        await reload();
      return result;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };
  const shareCardRequest = async (
    operation: "snapshot" | "adopt" | "rollback",
    fields: Record<string, unknown> = {},
  ): Promise<ShareCardSnapshot> => {
    if (mutating.current)
      throw Error("Wait for the current app action to finish.");
    mutating.current = true;
    setBusy(true);
    try {
      const result = await call(
        "showcase",
        "share-card",
        {
          operation,
          ...fields,
        },
        site,
      );
      if (operation !== "snapshot") {
        // A retained draft may equal the saved settings after an edit is undone.
        // Retire only that clean draft so its old shareImage cannot undo adoption.
        setDrafts((previous) => {
          const draft = previous.showcase;
          if (
            !draft ||
            JSON.stringify(draft) !== JSON.stringify(snapshots.showcase?.config)
          )
            return previous;
          const next = { ...previous };
          delete next.showcase;
          return next;
        });
        await reload();
      }
      return result;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };
  const upload = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutating.current || !snapshots.guestbook || selected !== "guestbook")
      return;
    const form = event.currentTarget,
      values = new FormData(form),
      file = values.get("image") as File;
    if (file.size > 10000000) {
      setMessage("Choose an image under 10 MB.");
      return;
    }
    mutating.current = true;
    setBusy(true);
    setMessage("Preparing your photo…");
    let changed = false;
    const retain = () => {
      changed = true;
    };
    form.addEventListener("input", retain);
    form.addEventListener("change", retain);
    let sent = false;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      try {
        const scale = Math.min(1, 1200 / bitmap.width, 1200 / bitmap.height);
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas
          .getContext("2d")!
          .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      } finally {
        bitmap.close();
      }
      const png = canvas.toDataURL("image/png").split(",")[1];
      if (png.length > 1400000) {
        setMessage("This image remains too large. Choose a smaller image.");
        return;
      }
      if (!form.isConnected) return;
      if (changed || !new FormData(form).has("consent")) {
        setMessage(
          "Nothing sent. Check your changes and submit again when ready.",
        );
        return;
      }
      setMessage("Uploading your photo for review…");
      sent = true;
      await call(
        "guestbook",
        "upload",
        {
          png,
          caption: values.get("caption"),
          author: values.get("author"),
          consent: values.has("consent"),
        },
        site,
      );
      if (!changed) form.reset();
      setMessage(
        changed
          ? "Photo submitted for review. Your newer edits are still here."
          : "Photo submitted for review. Approve it when it is ready to publish.",
      );
      await reload();
    } catch (error) {
      setMessage(
        !sent
          ? "This image could not be prepared. Choose a supported image file."
          : error instanceof Error &&
              "code" in error &&
              error.code === "INVALID"
            ? error.message
            : "Upload unconfirmed. Refresh apps and check the review list before sending again.",
      );
    } finally {
      form.removeEventListener("input", retain);
      form.removeEventListener("change", retain);
      mutating.current = false;
      setBusy(false);
    }
  };
  const addLink = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const version = linkGeneration.current;
    const submitted = { ...newLink };
    if (
      await act(
        "showcase",
        "link",
        submitted,
        "Link saved as a draft. Publish it when it is ready.",
      )
    ) {
      // A delayed acknowledgement must not clear newer input, even if someone
      // edited and then restored the same text while the save was running.
      if (version === linkGeneration.current) changeNewLink(emptyLink);
    }
  };
  const snapshot = snapshots[selected];
  const contributions = (snapshot?.items ?? []).filter(
    (item) => showHidden || ["approved", "pending"].includes(item.status),
  );
  const approved =
    snapshots.guestbook?.items.filter((item) => item.status === "approved") ??
    [];

  return {
    newLink,
    changeNewLink,
    site,
    changeSite,
    achievementDraft,
    setAchievementDraft,
    tagDraft,
    setTagDraft,
    profileFileDraft,
    setProfileFileDraft,
    linkDrafts,
    linkEdit,
    styleDrafts,
    styleEdit,
    selected,
    setSelected,
    visible,
    setVisible,
    showHidden,
    setShowHidden,
    snapshots,
    errors,
    busy,
    message,
    setMessage,
    drafts,
    setDrafts,
    generation,
    reload,
    act,
    profileRequest,
    restoreCollection,
    unsaved,
    collectionRequest,
    shareCardRequest,
    upload,
    photoDirty,
    setPhotoDirty,
    addLink,
    snapshot,
    contributions,
    approved,
  };
}
