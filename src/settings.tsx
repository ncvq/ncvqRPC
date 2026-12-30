import { useState, useEffect, type ReactNode } from "react";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { Face, Modal, link } from "./ui";
import { validId } from "./presets";
export const appearance = {
  theme: "Light",
  accent: "",
  scale: 100,
  compact: false,
  left: 242,
  right: 390,
  radius: 10,
  motion: true,
  expressions: true,
};
export const defaults = {
  ...appearance,
  rail: false,
  hidden: false,
  preview: "dark",
  auto: false,
  restore: true,
  autosave: true,
  reconnect: true,
  confirm: false,
  applyOnLoad: false,
  notifications: true,
  minimize: false,
  closeToTray: true,
  startHidden: false,
  appId:
    localStorage.appId ||
    import.meta.env.VITE_DISCORD_APPLICATION_ID ||
    "1587754902665297922",
};
export type Prefs = typeof defaults;
export function settings(input: unknown) {
  const out = { ...defaults };
  if (input && typeof input === "object")
    for (const [k, v] of Object.entries(input)) {
      if (
        Object.hasOwn(defaults, k) &&
        typeof v === typeof defaults[k as keyof Prefs]
      )
        Object.assign(out, { [k]: v });
    }
  const bounds = {
    scale: [80, 125],
    radius: [0, 18],
    left: [220, 260],
    right: [340, 480],
  };
  for (const k of Object.keys(bounds) as (keyof typeof bounds)[]) {
    const [min, max] = bounds[k];
    if (!Number.isInteger(out[k]) || out[k] < min || out[k] > max)
      out[k] = defaults[k];
  }
  if (!["Light", "Dark", "System"].includes(out.theme))
    out.theme = defaults.theme;
  if (!["light", "dark", "system"].includes(out.preview))
    out.preview = defaults.preview;
  if (!/^#[\da-f]{6}$/i.test(out.accent)) out.accent = "";
  if (!validId(out.appId)) out.appId = defaults.appId;
  return out;
}
type Props = {
  prefs: Prefs;
  set: (v: Partial<Prefs>) => void;
  close: () => void;
  connected: boolean;
  connect: (test: boolean) => void;
  importFile: () => void;
  exportFile: (backup: boolean) => void;
  clear: () => void;
  guide: () => void;
};
export function Settings(p: Props) {
  const [query, search] = useState(""),
    [start, toggle] = useState(false),
    [msg, report] = useState("");
  const { prefs: s, set } = p;
  useEffect(() => {
    if (isTauri())
      invoke<boolean>("startup")
        .then(toggle)
        .catch((e) => report(String(e)));
  }, []);
  function row(label: string, node: ReactNode) {
    return label.toLowerCase().includes(query.trim().toLowerCase()) ? (
      <div className="row setting" key={label}>
        {label}
        <span />
        {node}
      </div>
    ) : null;
  }
  function check(k: keyof Prefs, label: string) {
    return row(
      label,
      <input
        aria-label={label}
        type="checkbox"
        checked={!!s[k]}
        onChange={(e) => set({ [k]: e.target.checked })}
      />,
    );
  }
  function range(
    k: "scale" | "left" | "right" | "radius",
    label: string,
    min: number,
    max: number,
  ) {
    return row(
      label,
      <>
        {s[k]}
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={s[k]}
          onChange={(e) => set({ [k]: +e.target.value })}
        />
      </>,
    );
  }
  return (
    <Modal title="Settings" close={p.close}>
      <input
        type="search"
        placeholder="Search settings"
        aria-label="Search settings"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <h3>Appearance</h3>
      {row(
        "Theme",
        <>
          {["Light", "Dark", "System"].map((theme) => (
            <button
              key={theme}
              aria-pressed={s.theme === theme}
              onClick={() => set({ theme })}
            >
              {theme}
            </button>
          ))}
        </>,
      )}
      {row(
        "Accent color",
        <>
          <input
            type="color"
            aria-label="Accent color"
            value={s.accent || "#202020"}
            onChange={(e) => set({ accent: e.target.value })}
          />
          <button onClick={() => set({ accent: "" })}>Default</button>
        </>,
      )}
      {range("scale", "Interface scale (%)", 80, 125)}
      {range("left", "Sidebar width", 220, 260)}
      {range("right", "Preview width", 340, 480)}
      {range("radius", "Border roundness", 0, 18)}
      {check("compact", "Compact spacing")}
      {check("motion", "Animations")}
      {check("expressions", "Mascot expressions")}
      <button onClick={() => set(appearance)}>Reset appearance</button>
      <h3>General</h3>
      {isTauri() && (
        <>
          {row(
            "Launch on startup",
            <input
              aria-label="Launch on startup"
              type="checkbox"
              checked={start}
              onChange={(e) =>
                invoke<boolean>("startup", { enabled: e.target.checked })
                  .then(toggle)
                  .catch((e) => report(String(e)))
              }
            />,
          )}
          {check("minimize", "Minimize to tray")}
          {check("closeToTray", "Keep running in the tray when closed")}
          {check("startHidden", "Start in tray")}
        </>
      )}
      {check("reconnect", "Automatically reconnect to Discord")}
      {check("restore", "Restore previous session")}
      {check("auto", "Apply last published presence on startup")}
      {check("applyOnLoad", "Apply when selecting a preset")}
      {check("confirm", "Confirm before stopping")}
      {check("autosave", "Autosave drafts")}
      {check("notifications", "Success notifications")}
      <h3>Discord · {p.connected ? "Connected" : "Disconnected"}</h3>
      {row(
        "Default application ID",
        <input
          aria-label="Default application ID"
          value={s.appId}
          maxLength={20}
          onChange={(e) => {
            if (/^\d*$/.test(e.target.value)) set({ appId: e.target.value });
          }}
        />,
      )}
      {!validId(s.appId) && <small>Enter a public ID of 17–20 digits.</small>}
      {isTauri() && (
        <div className="row">
          <button onClick={() => p.connect(false)}>Reconnect</button>
          <button onClick={() => p.connect(true)}>Test connection</button>
        </div>
      )}
      <small>
        Open Discord desktop and enable activity sharing. Playing, Listening,
        Watching and Competing use local RPC. Use public HTTPS images or keys
        registered to this application.
      </small>
      <h3>Data</h3>
      {row(
        "Presets",
        <>
          <button onClick={p.importFile}>Import JSON</button>
          <button onClick={() => p.exportFile(false)}>Export all</button>
        </>,
      )}
      {row(
        "Backup",
        <>
          <button onClick={() => p.exportFile(true)}>Create backup</button>
          <button onClick={p.importFile}>Restore backup</button>
        </>,
      )}
      {isTauri() && (
        <button
          onClick={() =>
            invoke("open_external").catch((e) => report(String(e)))
          }
        >
          Open application data folder
        </button>
      )}
      {isTauri() && !navigator.userAgent.includes("Windows") && (
        <button onClick={p.clear}>Clear preview image cache</button>
      )}
      <button
        onClick={() => {
          if (confirm("Reset settings? Presets and assets will stay."))
            set(defaults);
        }}
      >
        Reset settings
      </button>
      {msg && <small>{msg}</small>}
      <h3>About</h3>
      <div className="row">
        <Face />
        ncvqRPC · v0.2.0
      </div>
      <small>
        Built with Tauri and React. Updates are installed manually from a new
        build.
      </small>
      <button onClick={p.guide}>Getting started</button>
      <button onClick={() => link("https://github.com/ncvq/ncvqRPC")}>
        GitHub repository
      </button>
      <button
        onClick={() =>
          link(
            "https://docs.discord.com/developers/discord-social-sdk/development-guides/setting-rich-presence",
          )
        }
      >
        Discord Rich Presence guide
      </button>
    </Modal>
  );
}
