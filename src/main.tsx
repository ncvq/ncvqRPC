import { useState, useEffect, useRef, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  initial,
  readPreset,
  detectedDraft,
  type Detection,
  types,
  uniqueTitle,
  clock,
  local,
  validate,
  payload,
  validId,
  timerKey,
  source,
  type Preset,
  type Draft,
} from "./presets";
import { Face, Art, Modal, I, Icon } from "./ui";
import {
  Editor,
  Preview,
  focusField,
  type EditorProps,
  type Asset,
  type Slot,
} from "./editor";
import { ImageEditor, Library, loadImage } from "./assets";
import { Settings, settings, type Prefs } from "./settings";
import { useUpdates } from "./updates";
import { starters } from "./starter";
import "./style.css";

const storage = localStorage;
const native = isTauri();
const parse = (k: string, fallback: any) => {
  try {
    return JSON.parse(storage.getItem(k) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
};
const json = JSON.stringify;
const prefs0 = settings(parse("prefs", {}));
const presets0: Preset[] = parse("presets", null) ?? starters();
const recovery = prefs0.restore && parse("draft", null);
const last = prefs0.restore
  ? (presets0.find(
      (p) => p.title === (recovery ? recovery.selected : storage.lastActive),
    ) ??
    presets0.find((p) => p.title === storage.last) ??
    presets0[0])
  : undefined;
function normalize(d: Draft, appId: string) {
  return { ...initial, ...d, appId: d.appId || appId };
}
const blank = { ...initial, name: "", details: "", state: "" };
const base = normalize(recovery?.data || last?.draft || blank, prefs0.appId);
const system = matchMedia("(prefers-color-scheme: dark)");

const setData = (key: string, value: unknown) => {
  try {
    storage.setItem(key, json(value));
    return true;
  } catch {
    return false;
  }
};
const nav = [
  ["plus", "New presence"],
  ["grid", "My presets"],
  ["star", "Favorites"],
  ["recent", "Recent presets"],
  ["image", "Asset library"],
  ["swap", "Import / Export"],
  ["settings", "Settings"],
];
function App() {
  const [s, setPrefs] = useState(prefs0),
    [darkSystem, theme] = useState(system.matches);
  const [presets, setPresets] = useState(presets0),
    [assets, setAssets] = useState<Asset[]>(() => parse("assets", []));
  const [selected, select] = useState<string>(
    recovery ? recovery.selected : last?.title || "",
  );
  const [d, set] = useState(base),
    [past, back] = useState<Draft[]>([]),
    [future, forward] = useState<Draft[]>([]);
  const [automatic, setAutomatic] = useState<{ data: Draft; since: number }>();
  const [detectionError, setDetectionError] = useState("");
  const [published, publish] = useState<Draft | null>(null),
    [liveTitle, live] = useState("");
  const [since, start] = useState(() =>
      base.timer === "continue" ? Number(storage.since) || clock() : clock(),
    ),
    [previous, remember] = useState(Number(storage.since) || clock());
  const [dialog, modal] = useState(""),
    [target, choose] = useState<Preset>(),
    [name, rename] = useState("");
  const [page, view] = useState("My presets"),
    [query, search] = useState(""),
    [cmd, command] = useState("");
  const [field, focus] = useState(""),
    [drag, setDrag] = useState(""),
    asset = useRef("");
  const [expanded, expand] = useState(false),
    [drawer, show] = useState(false),
    [clean, hide] = useState(false);
  const [guide, help] = useState(!storage.guide),
    [toast, note] = useState<{
      msg: string;
      error: boolean;
      undo?: () => void;
    }>();
  const [[connected, active], status] = useState([false, false]),
    [busy, work] = useState("");
  const file = useRef<HTMLInputElement>(null),
    pending = useRef(false),
    started = useRef(false);
  const current = presets.find((x) => x.title === selected);
  const saved = normalize(current?.draft ?? blank, s.appId);
  const dirty = json(saved) !== json(d);
  const updates = useUpdates(
    s,
    () =>
      !dirty ||
      (s.restore && s.autosave && saveData("draft", { selected, data: d })) ||
      confirm(
        "Restart and discard unsaved changes? Cancel to save a preset first.",
      ),
  );
  const previewDirty = !active || json(published) !== json(d);
  const dark = s.theme === "Dark" || (s.theme === "System" && darkSystem);
  const library = page === "Asset library";
  const errors = validate(d, since);
  const [resetPending, resetFlag] = useState(false);
  const [removing, removal] = useState("");
  const [pendingLocal, resolveLocal] = useState<{
    data: Draft;
    title: string;
    anchor: number;
  }>();
  const [rpcError, technical] = useState("");
  const [liveAnchor, setLiveAnchor] = useState(0);
  const close = () => modal("");
  function notify(msg: string, error = false, undo?: () => void) {
    if (!msg.startsWith("Discord could")) technical("");
    if (error || s.notifications || undo) note({ msg, error, undo });
  }
  const fail = (e: unknown) => notify(String(e), true);
  function saveData(k: string, v: unknown) {
    if (setData(k, v)) return true;
    fail("Storage is full. Export a backup before closing.");
    return false;
  }
  function prefs(p: Partial<Prefs>) {
    const next = { ...s, ...p };
    if (saveData("prefs", next)) {
      if (p.appId !== undefined && d.appId === s.appId && !current?.draft.appId)
        set({ ...d, appId: p.appId });
      setPrefs(next);
    }
  }
  function commit(list: Preset[]) {
    if (!saveData("presets", list)) return false;
    setPresets(list);
    return true;
  }
  function update(list: Asset[]) {
    if (saveData("assets", list)) setAssets(list);
    else close();
  }
  function patch(data: Partial<Draft>) {
    if (toast?.undo) note(undefined);
    const next = { ...d, ...data };
    if (timerKey(d) !== timerKey(next)) {
      start(next.timer === "continue" ? previous : clock());
      resetFlag(false);
    }
    back([...past.slice(-49), d]);
    forward([]);
    set(next);
  }
  function undo() {
    if (past.length) {
      forward([d, ...future]);
      set(past[past.length - 1]);
      back(past.slice(0, -1));
      note(undefined);
    }
  }
  function redo() {
    if (future.length) {
      back([...past, d]);
      set(future[0]);
      forward(future.slice(1));
    }
  }
  function reset() {
    resetFlag(true);
    start(clock());
    if (["range", "custom"].includes(d.timer)) {
      const now = new Date();
      patch({
        start: new Date(+now - now.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16),
      });
    }
    notify("Timer reset in this draft.");
  }
  function remove(k: string) {
    if (k === "large" || k === "small") patch({ [k]: "", [k + "Text"]: "" });
    else if (k.startsWith("button"))
      patch({
        buttons: d.buttons.map((row, i) =>
          k === "button" + i ? ["", ""] : row,
        ),
      });
    else if (k === "size") patch({ size: 0, capacity: 0 });
    else if (k === "timer") patch({ timer: "off" });
    else if (["name", "details", "state"].includes(k)) patch({ [k]: "" });
    else return;
    focus("");
    setDrag("");
    notify("Attachment removed", false, () => {
      set(d);
      back(past);
      forward([]);
    });
  }
  async function refresh() {
    if (native) status(await invoke<[boolean, boolean]>("status"));
  }
  async function rpc(
    action: string,
    data = d,
    title = selected,
    anchor = since,
    quiet = false,
    detected = false,
  ) {
    if (pending.current) return;
    if (action === "apply") {
      if (!quiet && data.timer !== "continue") {
        anchor =
          active &&
          published &&
          title === liveTitle &&
          timerKey(data) === timerKey(published) &&
          !resetPending
            ? liveAnchor
            : clock();
      }
      if (!quiet && (local(data.large) || local(data.small))) {
        resolveLocal({ data, title, anchor });
        modal("Local artwork");
        return;
      }
      const invalid = Object.keys(validate(data, anchor))[0];
      if (invalid) {
        if (!quiet) {
          view("My presets");
          show(false);
          expand(false);
          fail(validate(data, anchor)[invalid]);
          focusField(invalid);
        }
        return;
      }
    }
    if (!native) {
      fail("Open the desktop app to connect to Discord.");
      return;
    }
    if (
      action === "stop" &&
      !quiet &&
      s.confirm &&
      !confirm("Stop the current presence?")
    )
      return;
    pending.current = true;
    work(action);
    try {
      if (action === "apply") {
        await invoke("apply", { id: data.appId, draft: payload(data, anchor) });
        if (detected) {
          setAutomatic({ data, since: anchor });
          setDetectionError("");
          return;
        }
        setAutomatic(undefined);
        publish(data);
        live(title);
        setLiveAnchor(anchor);
        if (!quiet && data.timer === d.timer) {
          start(anchor);
          resetFlag(false);
        }
        if (data.timer !== "off") {
          const origin = payload(data, anchor).seconds;
          remember(origin);
          storage.since = origin;
        }
        saveData("published", { data, title });
        storage.lastActive = title;
        storage.appId = data.appId;
        if (!quiet) notify("Your presence is ready.");
      } else if (action === "stop") {
        await invoke("stop");
        if (automatic) {
          setAutomatic(undefined);
          if (!quiet) prefs({ detect: false });
          return;
        }
        publish(null);
        live("");
        storage.removeItem("published");
        notify("Presence stopped.");
      } else {
        await invoke("connect", {
          id: action === "retry" ? data.appId : s.appId,
          test: action === "test",
        });
        if (!quiet)
          notify(
            action === "test"
              ? "Connection test passed."
              : "Connected to Discord.",
          );
      }
    } catch (e) {
      if (detected) setDetectionError(String(e));
      if (!quiet) {
        technical(String(e));
        notify(
          "Discord could not complete the update. Check the desktop client and application ID.",
          true,
        );
      }
    } finally {
      try {
        await refresh();
      } finally {
        pending.current = false;
        work("");
      }
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const prev = parse("published", null);
    if (native && s.auto && prev) rpc("apply", prev.data, prev.title, clock());
    else if (native && validId(d.appId)) rpc("retry", d, selected, since, true);
  }, []);
  useEffect(() => {
    if (!native) return;
    let cancelled = false;
    const interval = setInterval(async () => {
      if (pending.current) return;
      const result = await invoke<[boolean, boolean]>("status");
      if (cancelled || pending.current) return;
      status(result);
      if (!result[0] && s.reconnect) {
        if (published && !validate(published, liveAnchor).timer)
          rpc("apply", published, liveTitle, liveAnchor, true);
        else if (validId(s.appId))
          rpc("retry", { ...d, appId: s.appId }, "", since, true);
      }
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [published, s.reconnect, s.appId, liveTitle, liveAnchor]);
  useEffect(() => {
    if (!native || published || (!s.detect && !automatic)) return;
    let cancelled = false;
    let scanning = false;
    async function checkApps() {
      if (scanning || pending.current) return;
      scanning = true;
      try {
        const hit = s.detect
          ? await invoke<Detection | null>("detect", { extra: s.extraApps })
          : null;
        if (cancelled || pending.current) return;
        if (!hit) {
          if (automatic) await rpc("stop", undefined, "", 0, true, true);
          else setDetectionError("");
          return;
        }
        if (!connected && !s.reconnect) return;
        const data = detectedDraft(hit, s.appId, s.globalButtons);
        const error = Object.values(validate(data, hit.since))[0];
        if (error) {
          setDetectionError(error);
          return;
        }
        if (
          active &&
          automatic?.since === hit.since &&
          json(automatic.data) === json(data)
        ) {
          setDetectionError("");
          return;
        }
        await rpc("apply", data, "", hit.since, true, true);
      } catch (e) {
        if (!cancelled) setDetectionError(String(e));
      } finally {
        scanning = false;
      }
    }
    checkApps();
    const interval = setInterval(checkApps, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    s.detect,
    s.extraApps,
    s.globalButtons,
    s.appId,
    s.reconnect,
    published,
    automatic,
    active,
    connected,
  ]);
  const firstTray = useRef(true);
  useEffect(() => {
    if (native)
      invoke("tray", {
        close: s.closeToTray,
        minimize: s.minimize,
        hide: firstTray.current && s.startHidden,
      }).catch(fail);
    firstTray.current = false;
  }, [s.closeToTray, s.minimize]);
  useEffect(() => {
    if (s.autosave) saveData("draft", { selected, data: d });
    else storage.removeItem("draft");
  }, [d, selected, s.autosave]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(
      () => note(undefined),
      toast.undo || toast.error ? 8500 : 3200,
    );
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    system.onchange = () => theme(system.matches);
    return () => {
      system.onchange = null;
    };
  }, []);
  useEffect(() => {
    if (!dirty || s.autosave) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty, s.autosave]);
  function protect() {
    return !dirty || confirm("Discard unsaved changes to this draft?");
  }
  function load(p?: Preset, auto = false) {
    if (!protect()) return;
    note(undefined);
    const data = normalize(p?.draft || blank, s.appId);
    const when =
      data.timer === "continue"
        ? previous
        : active &&
            published &&
            p?.title === liveTitle &&
            timerKey(data) === timerKey(published)
          ? liveAnchor
          : clock();
    set(data);
    start(when);
    resetFlag(false);
    back([]);
    forward([]);
    select(p?.title || "");
    storage.last = p?.title || "";
    if (library) view("My presets");
    close();
    if (p) {
      commit(presets.map((x) => (x === p ? { ...p, used: Date.now() } : x)));
      if (auto && s.applyOnLoad) rpc("apply", data, p.title, when);
    }
    focus("");
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function named(action: string, p?: Preset) {
    choose(p);
    rename(
      action === "Folder"
        ? p?.folder || ""
        : action === "Rename"
          ? p!.title
          : uniqueTitle(
              (p?.title || selected || d.name || "Untitled") +
                (action === "Duplicate" ? " copy" : ""),
              presets,
            ),
    );
    modal(action);
  }
  function save(title = selected) {
    if (!title) {
      named("Save as");
      return;
    }
    try {
      readPreset(json({ title, draft: d }));
    } catch (e) {
      close();
      fail(e);
      return;
    }
    const p = { ...current, title, draft: d, saved: Date.now() };
    if (
      commit(
        current && selected === title
          ? presets.map((x) => (x === current ? p : x))
          : [...presets, p],
      )
    ) {
      select(title);
      storage.last = title;
      close();
      notify("Your changes have been saved.");
    }
  }
  function submit() {
    const title = name.trim();
    if (dialog === "Folder") {
      commit(presets.map((x) => (x === target ? { ...x, folder: title } : x)));
      close();
      return;
    }
    if (
      !title ||
      presets.some(
        (x) => x.title === title && !(dialog === "Rename" && x === target),
      )
    )
      return;
    if (dialog === "Rename") {
      if (commit(presets.map((x) => (x === target ? { ...x, title } : x)))) {
        if (current === target) select(title);
        if (storage.lastActive === target!.title) storage.lastActive = title;
        if (liveTitle === target!.title) live(title);
        close();
      }
    } else if (dialog === "Duplicate" && target && target !== current) {
      if (commit([...presets, { ...target, title }])) close();
    } else save(title);
  }
  function del(p: Preset) {
    if (!commit(presets.filter((x) => x !== p))) return;
    if (storage.lastActive === p.title) storage.removeItem("lastActive");
    if (current === p) select("");
    close();
    notify("Preset deleted", false, () => {
      setPresets((list) => {
        const next = [...list, { ...p, title: uniqueTitle(p.title, list) }];
        return saveData("presets", next) ? next : list;
      });
    });
  }
  function move(p: Preset, index: number) {
    const folders = [...new Set(presets.map((p) => p.folder).filter(Boolean))];
    const list = presets.filter((x) => x !== p);
    list.splice(index, 0, p);
    commit(list);
  }
  async function importFiles(files: File[]) {
    try {
      const next = [...presets];
      for (const f of files) {
        if (!/\.json$/i.test(f.name) || f.size > 32 * 1024 * 1024)
          throw Error("Choose a JSON file up to 32 MiB.");
        const value = JSON.parse(await f.text());
        const backup = value?.ncvqRPC === 1;
        const items = backup
          ? value.presets
          : Array.isArray(value)
            ? value
            : [value];
        const list: Preset[] = items.map((x: unknown) => readPreset(json(x)));
        if (backup) {
          if (
            files.length !== 1 ||
            !Array.isArray(value.assets) ||
            !value.assets.every(
              (a: Asset) =>
                typeof a?.title === "string" &&
                source(a.src) &&
                (!a.folder || typeof a.folder === "string"),
            )
          )
            throw Error("Invalid backup.");
          const draft = readPreset(
            json({ title: "Recovered", draft: value.draft }),
          ).draft;
          if (new Set(list.map((p: Preset) => p.title)).size !== list.length)
            throw Error("Duplicate titles in backup.");
          if (
            !confirm(
              "Replace presets, assets, settings and the current draft with this backup?",
            )
          )
            return;
          const restored = settings(value.settings);
          restored.auto = false;
          restored.detect = false;
          restored.applyOnLoad = false;
          restored.startHidden = false;
          const batch: Record<string, unknown> = {
            presets: list,
            assets: value.assets,
            prefs: restored,
            draft: { selected: "", data: draft },
          };
          const originals = Object.keys(batch).map(
            (k) => [k, storage.getItem(k)] as const,
          );
          if (!Object.entries(batch).every(([k, v]) => saveData(k, v))) {
            for (const [k] of originals) storage.removeItem(k);
            for (const [k, v] of originals)
              if (v !== null) storage.setItem(k, v);
            return;
          }
          setPresets(list);
          setAssets(value.assets);
          setPrefs(restored);
          set(draft);
          start(clock());
          select("");
          back([]);
          forward([]);
          close();
          notify("Backup restored.");
          return;
        }
        for (const p of list)
          next.push({ ...p, title: uniqueTitle(p.title, next) });
      }
      if (next.length === presets.length) throw Error("No presets found.");
      if (commit(next)) {
        view("My presets");
        search("");
        close();
        notify("Imported " + (next.length - presets.length) + " presets.");
      }
    } catch (e) {
      fail(e);
    }
  }
  async function output(value: unknown) {
    close();
    try {
      if (native)
        notify(
          "Saved to " + (await invoke("export_preset", { preset: value })),
        );
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([json(value)], { type: "application/json" }),
        );
        a.download = "ncvqRPC.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    } catch (e) {
      fail(e);
    }
  }
  function backup(all: boolean) {
    try {
      if (all) readPreset(json({ title: "Draft", draft: d }));
      for (const p of presets) readPreset(json(p));
      output(
        all ? { ncvqRPC: 1, presets, assets, settings: s, draft: d } : presets,
      );
    } catch (e) {
      close();
      fail("Fix invalid URLs or IDs before exporting. " + String(e));
    }
  }
  function image(slot: Slot) {
    focus(slot);
    modal(slot);
  }
  async function images(files: File[], slot: Slot) {
    if (!files.length) return;
    try {
      const batch = await Promise.all(
        files.map(async (f) => ({ title: f.name, src: await loadImage(f) })),
      );
      if (library && !dialog)
        update([
          ...new Map([...assets, ...batch].map((a) => [a.src, a])).values(),
        ]);
      else {
        patch({ [slot]: batch[0].src });
        if (clean) hide(false);
      }
    } catch {
      if (dialog) close();
      fail("Choose a valid PNG, JPEG, WebP or GIF up to 12 MiB.");
    }
  }
  function attach(src: string, k: Slot) {
    patch({ [k]: src });
    update(assets.map((a) => (a.src === src ? { ...a, used: Date.now() } : a)));
    setDrag("");
  }
  function navigation(t: string) {
    if (t === "New presence") load();
    else if (t === "Settings" || t === "Import / Export") modal(t);
    else {
      view(t);
      search("");
      close();
      if (t === "Asset library") prefs({ rail: false });
    }
  }
  const actions: Record<string, () => void> = {
    "New presence": () => load(),
    "Save preset": () => save(),
    "Save as": () => named("Save as"),
    "Apply presence": () => rpc("apply"),
    "Stop presence": () => rpc("stop"),
    Duplicate: () => named("Duplicate", current),
    "Import JSON": () => file.current?.click(),
    "Export JSON": () =>
      output(current || { title: d.name || "Untitled", draft: d }),
    Settings: () => modal("Settings"),
    "Toggle sidebar": () => prefs({ rail: !s.rail }),
    "Command palette": () => {
      command("");
      modal("Commands");
    },
    "Asset library": () => navigation("Asset library"),
    "Getting started": () => modal("Welcome"),
  };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const input = (e.target as HTMLElement).matches(
        "input,textarea,[contenteditable]",
      );
      if (e.key === "Escape") {
        setDrag("");
        removal("");
        if (!dialog) {
          expand(false);
          show(false);
          focus("");
        }
        return;
      }
      if (dialog) return;
      if (e.key === "Delete" && !input && field && !clean) {
        remove(field);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (input && ["z", "b"].includes(k)) return;
      const map: Record<string, string> = {
        n: "New presence",
        s: e.shiftKey ? "Save as" : "Save preset",
        enter: "Apply presence",
        d: "Duplicate",
        o: "Import JSON",
        e: "Export JSON",
        k: "Command palette",
        ",": "Settings",
        b: "Toggle sidebar",
      };
      if (e.shiftKey && k !== "z" && k !== "s") return;
      if (k === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
      if (map[k]) {
        e.preventDefault();
        actions[map[k]]();
      }
    }
    function paste(e: ClipboardEvent) {
      const f = e.clipboardData?.files[0];
      if (f && (!dialog || ["small", "large"].includes(dialog))) {
        e.preventDefault();
        images(
          [f],
          dialog === "small" || field === "small" ? "small" : "large",
        );
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
    };
  });
  const editor: EditorProps = {
    openEditor: () => {
      if (library) view("My presets");
      if (innerWidth < 1050) show(false);
      expand(false);
    },
    d,
    patch,
    errors,
    since,
    reset,
    selected: field,
    select: focus,
    removal,
    image,
    files: images,
    drag,
    setDrag,
    useAsset: (k) => attach(asset.current, k),
    remove,
    notify,
  };
  const ap = {
    ...editor,
    assets,
    update,
    attach,
    dragAsset: (src: string) => (asset.current = src),
    close: () => (library && !dialog ? view("My presets") : close()),
    copy: (src: string) =>
      navigator.clipboard
        .writeText(src)
        .then(() => notify("Copied"))
        .catch(fail),
  };
  const folders = [...new Set(presets.map((p) => p.folder).filter(Boolean))];
  const list = presets.filter(
    (p) =>
      (page !== "Favorites" || p.favorite) &&
      (page !== "Recent presets" || p.used) &&
      [p.title, p.folder].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  if (page === "Recent presets") list.sort((a, b) => b.used! - a.used!);
  const connection =
    busy === "retry" || busy === "connect"
      ? "Connecting…"
      : connected
        ? "Connected"
        : "Disconnected";
  const accent = s.accent
    .slice(1)
    .match(/../g)
    ?.map((n) => parseInt(n, 16) / 255)
    .map((c) => (c < 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lightInk =
    accent &&
    accent[0] * 0.2126 + accent[1] * 0.7152 + accent[2] * 0.0722 < 0.179;
  const style = {
    "--left": s.left + "px",
    "--right": s.right + "px",
    "--sideWidth": s.left === 242 ? undefined : s.left + "px",
    "--panelWidth": s.right === 390 ? undefined : s.right + "px",
    "--r": s.radius + "px",
    "--zoom": s.scale / 100,
    ...(s.accent
      ? { "--primary": s.accent, "--ink": lightInk ? "#fff" : "#000" }
      : {}),
  } as CSSProperties;
  function guideClose() {
    storage.guide = "1";
    help(false);
  }
  const rail = s.rail;
  return (
    <div
      style={style}
      className={[
        "app",
        dark ? "dark" : "",
        rail ? "rail" : "",
        s.hidden ? "hiddenPanel" : "",
        s.compact ? "compact" : "",
        !s.motion ? "still" : "",
        s.expressions ? "expressions" : "",
        drawer ? "drawer" : "",
        expanded ? "expanded" : "",
      ].join(" ")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        setDrag("");
      }}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest(".discord,input,.tools"))
          focus("");
      }}
    >
      <input
        hidden
        type="file"
        multiple
        ref={file}
        accept=".json"
        onChange={(e) => {
          importFiles([...(e.target.files || [])]);
          e.target.value = "";
        }}
      />
      <header>
        <Face
          mood={drag ? "curious" : connected ? "happy" : busy ? "blink" : ""}
        />
        <h1>ncvqRPC</h1>
        <span />
        <button
          className="status"
          title="Discord settings"
          onClick={actions.Settings}
        >
          <i className={connected ? "green" : busy ? "" : "red"} />
          {connection}
        </button>
        <div className="status">
          <i className={active ? "green" : ""} />
          <span className="activityName" title={automatic?.data.name}>
            {active
              ? automatic
                ? "Auto · " + automatic.data.name
                : "Presence active"
              : s.detect && !published
                ? "Auto · Waiting"
                : "Presence inactive"}
          </span>
        </div>
        <div className="divider" />
        <Icon
          n={dark ? "sun" : "moon"}
          label="Switch theme"
          click={() => prefs({ theme: dark ? "Light" : "Dark" })}
        />
        <Icon n="settings" label="Settings" click={actions.Settings} />
        <button
          className="showPreview"
          onClick={() => {
            prefs({ hidden: false });
            show(innerWidth < 1050 && !drawer);
            expand(false);
          }}
          title="Toggle preview"
        >
          <I n="eye" />
        </button>
      </header>
      <div className="workspace">
        <nav
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files.length)
              importFiles([...e.dataTransfer.files]);
            setDrag("");
          }}
        >
          <div className="row navtop">
            <button className="new" title="New presence" onClick={() => load()}>
              <I n="plus" />
              <b>New presence</b>
            </button>
            <Icon
              n="panel"
              label="Toggle sidebar"
              click={actions["Toggle sidebar"]}
            />
          </div>
          {nav.slice(1, 5).map(([n, t]) => (
            <button
              key={t}
              aria-pressed={page === t}
              title={t}
              onClick={() => navigation(t)}
            >
              <I n={n} />
              <b>{t}</b>
            </button>
          ))}
          <div className="rule" />
          <div className="search">
            <I n="search" size={16} />
            <input
              type="search"
              placeholder="Search presets"
              aria-label="Search presets"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="presets">
            {!rail && folders.length > 0 && (
              <div className="folders">
                {folders.map((folder) => (
                  <button
                    key={folder}
                    aria-pressed={query === folder}
                    onClick={() => search(query === folder ? "" : folder!)}
                  >
                    <I n="folder" size={15} />
                    {folder}
                  </button>
                ))}
              </div>
            )}
            {list.map((p) => (
              <div
                key={p.title}
                className={"preset " + (current === p ? "chosen" : "")}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", p.title);
                  setDrag("preset");
                  choose(p);
                }}
                onDragEnd={() => setDrag("")}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  if (drag === "preset" && target) {
                    e.stopPropagation();
                    move(target, presets.indexOf(p));
                    setDrag("");
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  choose(p);
                  modal("Manage preset");
                }}
              >
                <button title={p.title} onClick={() => load(p, true)}>
                  <div className="thumb">
                    <Art
                      src={p.draft.large}
                      fallback={
                        p.title === "Deep focus"
                          ? "cup"
                          : (
                              {
                                0: "game",
                                2: "music",
                                3: "eye",
                                5: "trophy",
                              } as Record<number, string>
                            )[p.draft.kind]
                      }
                    />
                    {active && p.title === liveTitle && (
                      <i title="Active" className="green" />
                    )}
                  </div>
                  <b>
                    {p.title}
                    <small>
                      {p.folder ? p.folder + " / " : ""}
                      {types[p.draft.kind]}
                    </small>
                  </b>
                </button>
                <button
                  className="icon fav"
                  title="Favorite preset"
                  aria-pressed={!!p.favorite}
                  onClick={() =>
                    commit(
                      presets.map((x) =>
                        x === p ? { ...p, favorite: !p.favorite } : x,
                      ),
                    )
                  }
                >
                  <I n="star" size={15} />
                </button>
                <Icon
                  n="more"
                  label={"Manage " + p.title}
                  click={() => {
                    choose(p);
                    modal("Manage preset");
                  }}
                />
              </div>
            ))}
            {!list.length && (
              <div className="empty">
                <Face />
                {presets.length ? "No matching presets" : "Nothing here yet."}
                <button onClick={() => load()}>Create preset</button>
              </div>
            )}
          </div>
          {guide && (
            <div className="guide">
              <button onClick={() => modal("Welcome")}>
                <Face />
                Getting started
              </button>
              <Icon n="close" label="Dismiss guide" click={guideClose} />
            </div>
          )}
          {nav.slice(5).map(([n, t]) => (
            <button title={t} key={t} onClick={() => navigation(t)}>
              <I n={n} />
              <b>{t}</b>
            </button>
          ))}
        </nav>
        <main>
          <div className="editor stack">
            {library ? (
              <Library {...ap} />
            ) : (
              <>
                <div className="row title">
                  <h2>{selected || "New presence"}</h2>
                  <Icon
                    n="edit"
                    label="Rename preset"
                    click={() =>
                      current ? named("Rename", current) : named("Save as")
                    }
                  />
                  <span />
                  <button
                    className="commands"
                    onClick={actions["Command palette"]}
                    title="Command palette"
                  >
                    <I n="search" size={15} />
                    Commands <kbd>Ctrl K</kbd>
                  </button>
                </div>
                <Editor {...editor} />
              </>
            )}
          </div>
        </main>
        <aside>
          <div
            className="resize"
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                prefs({
                  right: Math.min(
                    480,
                    Math.max(
                      340,
                      Math.round(((innerWidth - e.clientX) * 100) / s.scale),
                    ),
                  ),
                });
            }}
          />
          <Preview
            {...editor}
            dirty={previewDirty || resetPending}
            mode={s.preview}
            cycle={() =>
              prefs({
                preview:
                  s.preview === "dark"
                    ? "light"
                    : s.preview === "light"
                      ? "system"
                      : "dark",
              })
            }
            expanded={expanded}
            expand={() => {
              expand(!expanded);
              show(innerWidth < 1050);
            }}
            collapse={() => {
              prefs({ hidden: true });
              expand(false);
              show(false);
            }}
            clean={clean}
            toggle={() => hide(!clean)}
          />
          {detectionError && !published && (s.detect || automatic) && (
            <small role="alert">Automatic presence · {detectionError}</small>
          )}
          {active && automatic && (
            <button
              onClick={() => {
                if (!protect()) return;
                select("");
                set(automatic.data);
                start(automatic.since);
                back([]);
                forward([]);
                resetFlag(false);
                if (library) view("My presets");
              }}
            >
              <span className="activityName">
                Edit copy · {automatic.data.details || automatic.data.name}
              </span>
            </button>
          )}
          {active && published && (
            <small>
              On Discord · {types[published.kind]} {published.name}
            </small>
          )}
        </aside>
      </div>
      <footer>
        <Icon n="undo" label="Undo" click={undo} disabled={!past.length} />
        <Icon n="redo" label="Redo" click={redo} disabled={!future.length} />
        <div className="divider" />
        <div className="draftStatus">
          <I n={dirty ? "edit" : "check"} size={16} />
          {dirty ? "Unsaved changes" : current ? "Saved" : "New draft"}
          {current?.saved && (
            <small>
              {" "}
              ·{" "}
              {new Date(current.saved).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
          )}
        </div>
        <span />
        <button
          className="ghost"
          onClick={() => {
            patch(saved);
            if (active && published && timerKey(saved) === timerKey(published))
              start(liveAnchor);
          }}
        >
          <I n="reset" />
          Reset
        </button>
        <button onClick={() => save()}>
          <I n="save" />
          Save preset
        </button>
        <button
          disabled={(!active && !published && !automatic) || !!busy}
          onClick={actions["Stop presence"]}
        >
          <I n="stop" />
          Stop
        </button>
        <button
          className="primary"
          disabled={!!busy}
          onClick={actions["Apply presence"]}
        >
          <I n="send" />
          {busy === "apply" ? "Applying…" : "Apply presence"}
        </button>
      </footer>
      {drag && removing && (
        <div
          className="trash"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            remove(removing);
            removal("");
          }}
        >
          <I n="trash" />
          Drop to remove
        </div>
      )}
      {dialog === "Local artwork" && pendingLocal && (
        <Modal title="Local artwork" close={close}>
          <p>
            Local images stay on this device. Replace them with HTTPS URLs or
            Discord asset keys, or apply without them. Your draft will keep the
            images.
          </p>
          <button
            onClick={() =>
              image(local(pendingLocal.data.large) ? "large" : "small")
            }
          >
            Replace image
          </button>
          <button
            className="primary"
            onClick={() => {
              const { data, title, anchor } = pendingLocal;
              const ready = { ...data };
              if (local(data.large)) {
                ready.large = "";
                ready.largeText = "";
              }
              if (local(data.small)) {
                ready.small = "";
                ready.smallText = "";
              }
              close();
              rpc("apply", ready, title, anchor);
            }}
          >
            Apply without local images
          </button>
        </Modal>
      )}
      {dialog === "Error details" && (
        <Modal title={dialog} close={close}>
          <p>{rpcError}</p>
        </Modal>
      )}
      {dialog === "Settings" && (
        <Settings
          updates={updates.settings}
          prefs={s}
          set={prefs}
          close={close}
          connected={connected}
          connect={(test) => {
            close();
            rpc(test ? "test" : "connect");
          }}
          importFile={() => {
            close();
            file.current?.click();
          }}
          exportFile={backup}
          clear={() => {
            close();
            invoke("clear_cache")
              .then(() => notify("Image cache cleared."))
              .catch(fail);
          }}
          guide={() => modal("Welcome")}
        />
      )}
      {(dialog === "large" || dialog === "small") && (
        <ImageEditor {...ap} slot={dialog} />
      )}
      {dialog === "Manage preset" && target && (
        <Modal title={target.title} close={close}>
          {["Rename", "Duplicate", "Folder"].map((t) => (
            <button key={t} onClick={() => named(t, target)}>
              {t}
            </button>
          ))}
          <div className="pair">
            {[-1, 1].map((n) => (
              <button
                key={n}
                disabled={!presets[presets.indexOf(target) + n]}
                onClick={() => move(target, presets.indexOf(target) + n)}
              >
                Move {n === 1 ? "down" : "up"}
              </button>
            ))}
          </div>
          <button onClick={() => output(target)}>Export JSON</button>
          <button className="error" onClick={() => del(target)}>
            Delete preset
          </button>
        </Modal>
      )}
      {["Save as", "Duplicate", "Rename", "Folder"].includes(dialog) && (
        <Modal title={dialog} close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label>
              {dialog === "Folder"
                ? "Folder name (clear to ungroup)"
                : "Preset name"}
              <input
                autoFocus
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            {dialog !== "Folder" &&
            (!name.trim() ||
              presets.some(
                (p) =>
                  p.title === name.trim() &&
                  !(dialog === "Rename" && target === p),
              )) ? (
              <small>Choose a unique name.</small>
            ) : (
              <button className="primary">Save</button>
            )}
          </form>
        </Modal>
      )}
      {dialog === "Welcome" && (
        <Modal
          title="Welcome to ncvqRPC"
          close={() => {
            close();
            guideClose();
          }}
        >
          <Face />
          <p>
            1. Open Discord desktop and enable activity sharing. Check your
            public application ID under Advanced settings.
          </p>
          <p>
            2. Edit a preset or start a new presence. Drop images on the preview
            to try them locally. Replace sample artwork with a public HTTPS URL
            or registered key, or remove it.
          </p>
          <p>
            3. Save locally or choose Apply presence to go live. Stop clears
            Discord. Press Ctrl K for commands.
          </p>
          <button
            className="primary"
            onClick={() => {
              close();
              guideClose();
            }}
          >
            Got it
          </button>
        </Modal>
      )}
      {dialog === "Import / Export" && (
        <Modal title={dialog} close={close}>
          <small>
            Import trusted JSON only. External images load from their hosts.
            Exports include public IDs and embedded local artwork.
          </small>
          <button
            onClick={() => {
              close();
              actions["Import JSON"]();
            }}
          >
            Import JSON
          </button>
          <button onClick={actions["Export JSON"]}>Export preset</button>
          <button onClick={() => backup(false)}>Export all presets</button>
        </Modal>
      )}
      {dialog === "Commands" && (
        <Modal title="Commands" close={close}>
          <input
            autoFocus
            placeholder="Find a command or preset"
            value={cmd}
            onChange={(e) => command(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (
                  e.currentTarget.nextElementSibling as HTMLButtonElement | null
                )?.click();
              }
            }}
          />
          {Object.entries({
            ...actions,
            ...Object.fromEntries(
              presets.map((p) => ["Open " + p.title, () => load(p, true)]),
            ),
          })
            .filter(
              ([k]) =>
                k.toLowerCase().includes(cmd.toLowerCase()) &&
                k !== "Command palette",
            )
            .map(([k, v]) => (
              <button
                key={k}
                onClick={() => {
                  close();
                  v();
                }}
              >
                {k}
              </button>
            ))}
        </Modal>
      )}
      {!toast && !dialog && s.notifications && updates.notice}
      {toast && (
        <div role="status" className="toast">
          <Face mood={toast.error ? "error" : "happy"} />
          {toast.msg}
          {toast.error && rpcError && (
            <button onClick={() => modal("Error details")}>Details</button>
          )}
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo?.();
                note(undefined);
              }}
            >
              Undo
            </button>
          )}
          <Icon label="Dismiss" n="close" click={() => note(undefined)} />
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
