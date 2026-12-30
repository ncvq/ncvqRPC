import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Prefs } from "./settings";
import { link } from "./ui";

const releases = "https://github.com/ncvq/ncvqRPC/releases";
type Release = {
  version: string;
  notes: string | null;
  manual: boolean;
  ready: boolean;
};

export function useUpdates(s: Prefs, protectDraft: () => boolean) {
  const [release, setRelease] = useState<Release | null>(null);
  const [busy, setBusy] = useState("");
  const [message, report] = useState("Not checked yet");
  const [dismissed, dismiss] = useState("");
  const running = useRef(false);
  // The draft can change while a package is downloading.
  const protect = useRef(protectDraft);
  protect.current = protectDraft;
  const automatic = useRef(false);
  automatic.current = s.checkUpdates && s.downloadUpdates;
  const onExit = automatic.current && s.installOnExit;

  useEffect(() => {
    if (isTauri())
      invoke("update_on_exit", { enabled: onExit }).catch(() =>
        report("Could not configure installation on exit."),
      );
  }, [onExit]);

  async function run(install = false) {
    if (running.current) return;
    if (install && release?.manual) {
      link(releases + "/tag/v" + release.version);
      return;
    }
    running.current = true;
    let stage = "Checking for updates";
    setBusy(stage);
    report("");
    try {
      let next = release;
      if (!install) {
        next = await invoke<Release | null>("check_update");
        setRelease(next);
        if (!next) {
          report("Up to date");
          return;
        }
      }
      if (!next || next.manual || (!install && !automatic.current)) return;
      const { version } = next;
      if (!next.ready) {
        stage = "Downloading and verifying";
        setBusy(stage);
        await invoke("download_update", { version });
        setRelease({ ...next, ready: true });
      }
      if (install && protect.current()) {
        stage = "Installing update";
        setBusy(stage);
        await invoke("install_update", { version });
      }
    } catch {
      report(stage + " failed. Try again or open Changelog.");
    } finally {
      running.current = false;
      setBusy("");
    }
  }

  useEffect(() => {
    if (!isTauri() || !s.checkUpdates) return;
    run();
    const id = setInterval(() => run(), 6 * 60 * 60 * 1000);
    return () => clearInterval(id);
  }, [s.checkUpdates, s.downloadUpdates]);

  const status = busy
    ? busy + "…"
    : message ||
      (release?.ready
        ? onExit
          ? "Verified · Installs when you quit"
          : "Verified · Ready to install"
        : release?.manual
          ? "Download from GitHub"
          : "Update available");
  const action = release && (
    <button className="primary" disabled={!!busy} onClick={() => run(true)}>
      {release.manual ? "Downloads" : "Update now"}
    </button>
  );
  return {
    settings: (
      <>
        <small role="status">
          {release && "v" + release.version + " · "}
          {status}
        </small>
        {release?.notes && (
          <details>
            <summary>What's new</summary>
            <p className="updateNotes">{release.notes}</p>
          </details>
        )}
        <div className="row setting">
          <button disabled={!!busy} onClick={() => run()}>
            Check for updates
          </button>
          <button onClick={() => link(releases)}>Changelog</button>
          {action}
        </div>
      </>
    ),
    notice: release && dismissed !== release.version && !busy && (
      <div className="toast" role="status">
        <div>
          <strong>ncvqRPC {release.version}</strong>
          <br />
          {status}
        </div>
        {action}
        <button onClick={() => dismiss(release.version)}>Later</button>
      </div>
    ),
  };
}
