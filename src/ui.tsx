import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { clock, timing, https, local, type Draft } from "./presets";

const paths: Record<string, string> = {
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M6 18L18 6",
  check: "m4 12 5 5L20 6",
  down: "m6 9 6 6 6-6",
  up: "m6 15 6-6 6 6",
  edit: "M4 20l4-1L21 6l-4-4L4 15zM14 5l4 4",
  panel: "M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1M9 4v16",
  settings:
    "M10 2h4l.7 2.6 2 .9 2.5-1 2 3.5-1.9 2v4l1.9 2-2 3.5-2.5-1-2 .9L14 22h-4l-.7-2.6-2-.9-2.5 1-2-3.5 1.9-2v-4L2.8 8l2-3.5 2.5 1 2-.9zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  moon: "M21 14A9 9 0 0 1 10 3a8 8 0 0 0 11 11Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  star: "m12 2 3 6 7 1-5 5 1.2 7-6.2-3.3L5.8 21 7 14 2 9l7-1Z",
  recent: "M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2",
  image:
    "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 4 4 4-5 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
  badge:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  more: "M5 12h.2m6.8 0h.2m6.8 0h.2",
  grip: "M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1",
  import: "M3 15v5h18v-5M12 3v12l-5-5m5 5 5-5",
  export: "M3 15v5h18v-5M12 15V3L7 8m5-5 5 5",
  swap: "M3 7h17l-4-4M21 17H4l4 4",
  undo: "M4 10h11a6 6 0 0 1 0 12M4 10l6-6m-6 6 6 6",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  save: "M4 3h12l5 5v13H3V3zM8 3v6h7V3M8 21v-7h8v7",
  stop: "M5 5h14v14H5z",
  send: "M3 10 21 3l-7 18-3-8zM11 13 21 3",
  expand: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
  eye: "M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  game: "M8 6h8q4 0 5 7l1 5q-1 4-6-2H8q-5 6-6 2l1-5q1-7 5-7ZM6 11h4m-2-2v4m7-1h.2M18 10h.2",
  music: "M5 15v-4a7 7 0 0 1 14 0v4M5 13h3v7H5zM16 13h3v7h-3z",
  cup: "M3 8h14v7q0 6-7 6t-7-6zM17 9h2a3 3 0 0 1 0 6h-2M7 2v2m5-2v2",
  trophy: "M6 3h12v6q0 6-6 6T6 9ZM6 5H2q0 6 4 6M18 5h4q0 6-4 6M12 15v5m-5 1h10",
  time: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  type: "M4 7V4h16v3M12 4v16m-4 0h8",
  details: "M3 6h18M3 12h18M3 18h12",
  state: "M3 6h18M3 12h13M3 18h8",
  button: "M3 6h18v12h-4M8 18H3zM11 12l3 9 2-4 4-2z",
  party:
    "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20q0-6 7-6t7 6M17 5q5 3 0 6M19 15q3 1 3 5",
  sliders:
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  trash: "M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.3",
  copy: "M8 8h13v13H8zM16 5V3H3v13h2",
  folder: "M2 5h8l2 3h10v12H2z",
  layers: "m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
};
export function I({ n, size = 18 }: { n: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={["grip", "more"].includes(n) ? 3 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: n === "redo" ? "scaleX(-1)" : undefined }}
    >
      <path d={paths[n === "redo" ? "undo" : n]} />
    </svg>
  );
}
export function Icon({
  n,
  label,
  click,
  disabled,
}: {
  n: string;
  label: string;
  click: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={click}
    >
      <I n={n} />
    </button>
  );
}
export function Face({ mood = "" }: { mood?: string }) {
  return (
    <svg
      className={"face " + mood}
      aria-hidden="true"
      viewBox="0 0 120 54"
      stroke="currentColor"
      fill="none"
      strokeLinecap="round"
    >
      <path className="eyes" strokeWidth="10" d="M12 32h.2M108 15h.2" />
      <path strokeWidth="7" d="M54 39q9 5 15-3" />
    </svg>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>("input:not([type=file])")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal stack">
        <div className="row">
          <h2>{title}</h2>
          <span />
          <Icon n="close" label="Close" click={close} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Art({
  src,
  title = "",
  fallback = "face",
}: {
  src: string;
  title?: string;
  fallback?: string;
}) {
  const [failed, fail] = useState("");
  return (local(src) || https(src)) && src !== failed ? (
    <img
      src={src}
      draggable={false}
      alt={title}
      title={title}
      onError={() => fail(src)}
    />
  ) : (
    <span
      className={"artFallback" + (failed && failed === src ? " missing" : "")}
      title={failed && failed === src ? "Image unavailable" : title || src}
    >
      {!src && fallback !== "face" ? <I n={fallback} /> : <Face />}
    </span>
  );
}
export function Timer({ d, since }: { d: Draft; since: number }) {
  const [now, tick] = useState(clock);
  useEffect(() => {
    const id = setInterval(() => tick(clock()), 1000);
    return () => clearInterval(id);
  }, []);
  const { start, end } = timing(d, since);
  const t = Math.max(0, (end ? end - now : now - start) || 0);
  return (
    <span className="timer">
      <I n="time" size={14} />
      {[Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
        .map((n) => String(n).padStart(2, "0"))
        .join(":")}{" "}
      {end ? "left" : "elapsed"}
    </span>
  );
}
export function link(url: string) {
  if (https(url)) {
    if (isTauri()) invoke("open_external", { url }).catch(alert);
    else window.open(url, "_blank", "noopener,noreferrer");
  }
}
export function Section({
  title,
  id,
  icon,
  open = false,
  children,
  extra,
}: {
  title: string;
  id: string;
  icon: string;
  open?: boolean;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <details className="section" id={id} open={open}>
      <summary>
        <I n={icon} size={20} />
        {title}
        <span />
        {extra}
        <I n="down" />
      </summary>
      <div className="stack">{children}</div>
    </details>
  );
}
