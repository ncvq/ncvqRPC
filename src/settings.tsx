import { useState, useEffect, type ReactNode } from "react";
import { version } from "../package.json";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { Face, Modal, link } from "./ui";
import { validId, validate, initial, clock } from "./presets";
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
  checkUpdates: true,
  downloadUpdates: true,
  installOnExit: true,
  auto: false,
  detect: false,
  extraApps: "",
  globalButtons: initial.buttons,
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
  if (
    !Array.isArray(out.globalButtons) ||
    out.globalButtons.length !== 2 ||
    !out.globalButtons.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every((value) => typeof value === "string"),
    )
  )
    out.globalButtons = initial.buttons;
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
  updates: ReactNode;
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
  const [buttons, editButtons] = useState(s.globalButtons);
  const [extra, editExtra] = useState(s.extraApps);
  const error = Object.values(
    validate({ ...initial, appId: s.appId, buttons }, clock()),
  )[0];
  const changed = buttons !== s.globalButtons || extra !== s.extraApps;
  useEffect(() => {
    editButtons(s.globalButtons);
    editExtra(s.extraApps);
  }, [s.globalButtons, s.extraApps]);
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
      {isTauri() &&
        "automatic presence global buttons games apps".includes(
          query.trim().toLowerCase(),
        ) && (
          <>
            <h3>Automatic presence</h3>
            <label className="row setting">
              Share detected activity on Discord
              <span />
              <input
                type="checkbox"
                checked={s.detect}
                disabled={!s.detect && !!error}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? {
                          detect: true,
                          extraApps: extra,
                          globalButtons: buttons,
                        }
                      : { detect: false },
                  )
                }
              />
            </label>
            <small>
              Shares Spotify playback when supported, otherwise the newest
              recognized game or app and its running time. Manual presences take
              priority. Stop an automatic presence to turn detection off.
            </small>
            <label>
              Extra executable names, separated by commas
              <input
                aria-label="Extra executable names"
                placeholder="Krita, MyGame.exe"
                maxLength={512}
                value={extra}
                onChange={(e) => editExtra(e.target.value)}
              />
            </label>
            <strong>Global buttons</strong>
            {buttons.map((pair, i) => (
              <div className="row" key={i}>
                {pair.map((value, j) => (
                  <input
                    key={j}
                    aria-label={`Global button ${i + 1} ${j ? "URL" : "label"}`}
                    placeholder={j ? "https://…" : "Button label"}
                    maxLength={j ? 512 : 32}
                    value={value}
                    onChange={(e) => {
                      const next = buttons.map((row) => [...row]);
                      next[i][j] = e.target.value;
                      editButtons(next);
                    }}
                  />
                ))}
              </div>
            ))}
            {error && <small role="alert">{error}</small>}
            <button
              disabled={!changed || !!error}
              onClick={() => set({ globalButtons: buttons, extraApps: extra })}
            >
              Save apps and buttons
            </button>
          </>
        )}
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
      {isTauri() && (
        <>
          <h3>Updates · v{version}</h3>
          {check("checkUpdates", "Automatically check for updates")}
          {s.checkUpdates &&
            check("downloadUpdates", "Download updates automatically")}
          {s.checkUpdates &&
            s.downloadUpdates &&
            check("installOnExit", "Install updates on exit")}
          <small>
            Checks GitHub at startup and every six hours. Closing to the tray
            keeps ncvqRPC running. Updating now restarts the app. Debian
            packages may require administrator approval.
          </small>
          {p.updates}
        </>
      )}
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
        ncvqRPC · v{version}
      </div>
      <small>Built with Tauri and React.</small>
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
