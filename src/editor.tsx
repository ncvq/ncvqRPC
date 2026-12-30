import { useState, useEffect, type DragEvent, type ReactNode } from "react";
import { I, Icon, Section, Timer, Art, link } from "./ui";
import { types, local, https, type Draft } from "./presets";

export type Slot = "large" | "small";
export type Asset = {
  src: string;
  title: string;
  folder?: string;
  favorite?: boolean;
  used?: number;
};
export type EditorProps = {
  openEditor: () => void;
  d: Draft;
  patch: (data: Partial<Draft>) => void;
  since: number;
  reset: () => void;
  errors: Record<string, string>;
  selected: string;
  removal: (key: string) => void;
  select: (key: string) => void;
  image: (slot: Slot) => void;
  files: (files: File[], slot: Slot) => void;
  drag: string;
  setDrag: (key: string) => void;
  useAsset: (slot: Slot) => void;
  remove: (key: string) => void;
  notify: (msg: string, error?: boolean) => void;
};
export const slots: Slot[] = ["large", "small"];
const kinds: Record<number, string> = {
  0: "game",
  2: "music",
  3: "eye",
  5: "trophy",
};
const descriptions: Record<number, string> = {
  0: "Games and apps",
  2: "Music or podcasts",
  3: "Videos or streams",
  5: "Matches and events",
};
const modes: Record<string, string> = {
  off: "Disabled",
  elapsed: "Elapsed since Apply",
  continue: "Continue previous timer",
  custom: "Custom start",
  countdown: "Countdown",
  range: "Custom start and end",
};
function Dropdown({
  value,
  options,
  change,
  label,
}: {
  value: string;
  options: Record<string, string>;
  change: (v: string) => void;
  label: string;
}) {
  const [open, show] = useState(false);
  const keys = Object.keys(options);
  const item = (k: string) => (
    <>
      <I n={kinds[+k] || "time"} />
      {options[k]}
    </>
  );
  return (
    <div
      className="drop"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onKeyDown={(e) => {
        const root = e.currentTarget;
        if (e.key === "Escape") {
          show(false);
          root.querySelector("button")?.focus();
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          show(true);
          const idx = keys.indexOf(
            (e.target as HTMLElement).dataset.key || value,
          );
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? keys.length - 1
                : (idx + (e.key === "ArrowDown" ? 1 : -1) + keys.length) %
                  keys.length;
          requestAnimationFrame(() =>
            root
              .querySelectorAll<HTMLButtonElement>("[role=option]")
              [next]?.focus(),
          );
        }
      }}
    >
      <button
        className="input"
        aria-label={label + " · " + options[value]}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        {item(value)}
        <span />
        <I n="down" />
      </button>
      {open && (
        <div className="options" role="listbox" aria-label={label}>
          {keys.map((k) => (
            <button
              role="option"
              aria-selected={value === k}
              data-key={k}
              key={k}
              onClick={(e) => {
                e.currentTarget
                  .closest(".drop")
                  ?.querySelector("button")
                  ?.focus();
                change(k);
                show(false);
              }}
            >
              {item(k)}
              <span />
              <small>{descriptions[+k]}</small>
              {value === k && <I n="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function focusField(key: string) {
  requestAnimationFrame(() => {
    const el = document.getElementById("field-" + key);
    const section = el?.closest("details");
    if (section) section.open = true;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center" });
  });
}
export function count(d: Draft) {
  return d.buttons.filter((pair) => pair.some(Boolean)).length;
}
function changeLink(p: EditorProps, i: number, j: number, value: string) {
  const buttons = p.d.buttons.map((v) => [...v]);
  buttons[i][j] = value;
  p.patch({ buttons });
}
function reorder(p: EditorProps) {
  p.patch({ buttons: [...p.d.buttons].reverse() });
}
function addButton(p: EditorProps, duplicate?: string[]) {
  const i = p.d.buttons.findIndex((row) => !row.some(Boolean));
  if (i < 0) return;
  const buttons = [...p.d.buttons];
  buttons[i] = duplicate || ["New button", ""];
  p.patch({ buttons });
  focusField("url" + i);
}
export function Editor(p: EditorProps) {
  const { d, patch, errors, select, selected } = p;
  const error = (k: string) =>
    errors[k] && (
      <small role="alert" className="error">
        {errors[k]}
      </small>
    );
  function field(
    k:
      | "name"
      | "details"
      | "state"
      | "appId"
      | "partyId"
      | "largeText"
      | "smallText",
    title: string,
    hint = "Optional",
  ) {
    const counter = ["details", "state", "name"].includes(k);
    return (
      <label className={selected === k ? "marked" : ""}>
        {title}
        <div className="control">
          <input
            id={"field-" + k}
            value={d[k]}
            placeholder={hint}
            maxLength={k === "appId" ? 20 : 128}
            aria-invalid={!!errors[k]}
            onFocus={() => select(k)}
            onChange={(e) => {
              if (k !== "appId" || /^\d*$/.test(e.target.value))
                patch({ [k]: e.target.value });
            }}
          />
          {counter && <small>{d[k].length}/128</small>}
        </div>
        {error(k)}
      </label>
    );
  }
  return (
    <>
      <Section id="general" title="Activity information" icon="game" open>
        <div className="pair">
          <div className="label">
            Activity type
            <Dropdown
              label="Activity type"
              value={String(d.kind)}
              options={types}
              change={(k) => patch({ kind: +k })}
            />
          </div>
          {field("name", "Activity name", "Midnight")}
        </div>
        {field("details", "Details", "What are you doing?")}
        {field("state", "State", "Add a second line")}
      </Section>
      <Section
        id="timestamps"
        title="Timestamps"
        icon="time"
        open
        extra={d.timer !== "off" && <Timer d={d} since={p.since} />}
      >
        <div className="label" tabIndex={-1} id="field-timer">
          Timer mode
          <div className="row">
            <Dropdown
              label="Timer mode"
              value={d.timer}
              options={modes}
              change={(timer) => patch({ timer })}
            />
            {d.timer !== "off" && (
              <button onClick={p.reset}>
                <I n="reset" />
                Reset timer
              </button>
            )}
          </div>
        </div>
        {d.timer === "countdown" && (
          <label>
            Duration in minutes
            <input
              type="number"
              min="1"
              max="525600"
              value={d.minutes || ""}
              onChange={(e) => patch({ minutes: +e.target.value })}
            />
          </label>
        )}
        {["custom", "range"].includes(d.timer) && (
          <div className="pair">
            {(["start", "end"] as const).map(
              (k) =>
                (k === "start" || d.timer === "range") && (
                  <label key={k}>
                    {k === "start" ? "Start" : "End"} time
                    <input
                      type="datetime-local"
                      value={d[k]}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    />
                  </label>
                ),
            )}
          </div>
        )}
        {error("timer")}
      </Section>
      <Section
        id="images"
        title="Images and attachments"
        icon="image"
        extra={
          <div className="mini">
            {slots.map((k) => d[k] && <Art key={k} src={d[k]} />)}
          </div>
        }
      >
        <div className="pair">
          {slots.map((k) => (
            <div key={k} className="stack">
              <button
                className="dropfile"
                onClick={() => p.image(k)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (p.drag === "asset") p.useAsset(k);
                  else p.files([...e.dataTransfer.files], k);
                }}
              >
                <Art src={d[k]} fallback={k === "large" ? "image" : "badge"} />
                {k === "large" ? "Large image" : "Small badge"}
                <I n="edit" />
              </button>
              <label>
                HTTPS URL or asset key
                <input
                  value={local(d[k]) ? "" : d[k]}
                  placeholder={
                    local(d[k]) ? "Local preview only" : "URL or key"
                  }
                  onChange={(e) => patch({ [k]: e.target.value.trim() })}
                />
                {error(k)}
              </label>
              {field(k === "large" ? "largeText" : "smallText", "Hover text")}
              {d[k] && <button onClick={() => p.remove(k)}>Remove</button>}
            </div>
          ))}
        </div>
        <button
          disabled={!d.large && !d.small}
          onClick={() =>
            patch({
              large: d.small,
              small: d.large,
              smallText: d.largeText,
              largeText: d.smallText,
            })
          }
        >
          <I n="swap" />
          Swap logo and badge
        </button>
      </Section>
      <Section
        id="links"
        title="Buttons"
        icon="button"
        extra={<small>{count(d)} / 2</small>}
      >
        {d.buttons.map(
          (pair, i) =>
            pair.some(Boolean) && (
              <div
                key={i}
                className="stack config"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", "button" + i);
                  p.setDrag("button" + i);
                }}
                onDragEnd={() => p.setDrag("")}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (p.drag === "button" + (1 - i)) reorder(p);
                  p.setDrag("");
                }}
              >
                <div className="row">
                  <I n="grip" />
                  Button {i + 1}
                  <span />
                  <Icon
                    n="edit"
                    label="Edit label"
                    click={() => focusField("button" + i)}
                  />
                  {count(d) === 2 ? (
                    <Icon
                      n="swap"
                      label="Swap order"
                      click={() => reorder(p)}
                    />
                  ) : (
                    <Icon
                      n="copy"
                      label="Duplicate button"
                      click={() => addButton(p, [...pair])}
                    />
                  )}
                  <Icon
                    n="export"
                    label="Test link"
                    disabled={!https(pair[1])}
                    click={() => link(pair[1])}
                  />
                  <Icon
                    n="trash"
                    label="Remove button"
                    click={() => p.remove("button" + i)}
                  />
                </div>
                <div className="pair">
                  {pair.map((value, j) => {
                    const k = (j ? "url" : "button") + i;
                    return (
                      <label key={k} className={selected === k ? "marked" : ""}>
                        {j ? "Destination URL" : "Button label"}
                        <input
                          id={"field-" + k}
                          value={value}
                          maxLength={j ? 512 : 32}
                          placeholder={j ? "https://" : "Label"}
                          onFocus={() => select(k)}
                          onChange={(e) => changeLink(p, i, j, e.target.value)}
                        />
                        {error(k)}
                      </label>
                    );
                  })}
                </div>
              </div>
            ),
        )}
        <button disabled={count(d) >= 2} onClick={() => addButton(p)}>
          <I n="plus" />
          Add button
        </button>
        <small>Only other people can see your buttons on Discord.</small>
      </Section>
      <Section id="party" title="Party information" icon="party">
        <label className="row">
          <input
            type="checkbox"
            checked={!!(d.size || d.capacity)}
            onChange={(e) =>
              patch(
                e.target.checked
                  ? { size: 1, capacity: 4 }
                  : { size: 0, capacity: 0 },
              )
            }
          />
          Show party size
        </label>
        {!!(d.size || d.capacity) && (
          <>
            <div className="pair">
              {(["size", "capacity"] as const).map((k) => (
                <label key={k}>
                  {k === "size" ? "Current members" : "Maximum capacity"}
                  <input
                    type="number"
                    id={"field-" + k}
                    min="1"
                    value={d[k] || ""}
                    onChange={(e) => patch({ [k]: +e.target.value })}
                  />
                </label>
              ))}
            </div>
            {error("size")}
            {field("partyId", "Party ID")}
            <button onClick={() => patch({ partyId: crypto.randomUUID() })}>
              Generate party ID
            </button>
          </>
        )}
      </Section>
      <Section id="advanced" title="Advanced settings" icon="sliders">
        {field("appId", "Discord application ID", "Public numeric ID")}
        <small>
          Identifies the Discord application and its registered artwork. Never
          enter a secret or token.
        </small>
      </Section>
    </>
  );
}
const tools = [
  ["large", "image", "Large image"],
  ["small", "badge", "Badge"],
  ["button", "button", "Button"],
  ["name", "type", "Activity name"],
  ["details", "details", "Details"],
  ["state", "state", "State"],
  ["timer", "time", "Timestamp"],
  ["size", "party", "Party info"],
];
export function Preview(
  p: EditorProps & {
    dirty: boolean;
    mode: string;
    cycle: () => void;
    expand: () => void;
    expanded: boolean;
    collapse: () => void;
    clean: boolean;
    toggle: () => void;
  },
) {
  const { d, patch, drag, setDrag, clean } = p;
  const [menu, context] = useState("");
  function add(k: string) {
    if (k === "large" || k === "small") {
      if (drag === "asset") p.useAsset(k);
      else p.image(k);
      return;
    }
    p.openEditor();
    if (k === "button") {
      addButton(p);
      return;
    }
    if (k === "size" && !d.capacity) patch({ size: 1, capacity: 4 });
    if (k === "timer" && d.timer === "off") patch({ timer: "elapsed" });
    p.select(k);
    focusField(k);
  }
  function drop(e: DragEvent, k: string) {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files.length) {
      if (k === "large" || k === "small" || !k)
        p.files([...e.dataTransfer.files], k === "small" ? "small" : "large");
      else p.notify("Drop images onto the logo or badge.", true);
    } else if (
      drag.startsWith("button") &&
      drag !== k &&
      k.startsWith("button") &&
      count(d) === 2
    )
      reorder(p);
    else if (
      (drag && drag === k) ||
      (drag === "asset" && slots.includes(k as Slot))
    )
      add(k);
    else if (drag) p.notify("Drop on the highlighted field.", true);
    setDrag("");
  }
  function zone(k: string, children: ReactNode, cls = "", exists = true) {
    const valid =
      drag === k ||
      (drag === "asset" && slots.includes(k as Slot)) ||
      (drag.startsWith("button") && k.startsWith("button") && count(d) === 2);
    const title = tools.find((t) => t[0] === k)?.[2] || "Button";
    if (clean)
      return exists ? (
        <div
          className={"zone " + cls}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => drop(e, k)}
        >
          {children}
        </div>
      ) : null;
    return (
      <div
        className={"zone " + cls + (drag ? (valid ? " valid" : " dim") : "")}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e, k)}
        onFocus={() => {
          p.select(k);
          if (k.startsWith("button")) {
            const links = document.querySelector<HTMLDetailsElement>("#links");
            if (links) links.open = true;
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          p.select(k);
          context(k);
        }}
      >
        {cls === "previewLink" && exists && (
          <span className="linkGrip" title="Drag to reorder">
            <I n="grip" size={14} />
          </span>
        )}
        {children}
        {menu === k && (
          <div
            className="context"
            onKeyDown={(e) => {
              if (e.key === "Escape") context("");
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) context("");
            }}
          >
            <button
              autoFocus
              onClick={() => {
                context("");
                add(k);
              }}
            >
              Edit
            </button>
            {exists && (
              <button
                onClick={() => {
                  context("");
                  p.remove(k);
                }}
              >
                Remove
              </button>
            )}
          </div>
        )}
        {exists && (
          <button
            className="remove"
            title={"Remove " + title}
            aria-label={"Remove " + title}
            onClick={() => p.remove(k)}
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              e.dataTransfer.setData("text/plain", k);
              p.removal(k);
              setDrag(k);
            }}
            onDragEnd={() => {
              setDrag("");
              p.removal("");
            }}
          >
            <I n="close" size={13} />
          </button>
        )}
      </div>
    );
  }
  function text(k: "name" | "details" | "state", placeholder: string) {
    return zone(
      k,
      clean ? (
        d[k]
      ) : (
        <input
          aria-label={"Preview " + placeholder}
          maxLength={128}
          placeholder={placeholder}
          value={d[k]}
          onFocus={() => {
            const section =
              document.querySelector<HTMLDetailsElement>("#general");
            if (section) section.open = true;
          }}
          onChange={(e) => patch({ [k]: e.target.value })}
        />
      ),
      k,
      !!d[k],
    );
  }
  const picture = (k: Slot) =>
    zone(
      k,
      <button
        tabIndex={clean ? -1 : 0}
        title={
          d[k === "large" ? "largeText" : "smallText"] ||
          (k === "large" ? "Choose logo" : "Add badge")
        }
        disabled={clean}
        onClick={() => p.image(k)}
        aria-label={k === "large" ? "Choose logo" : "Choose badge"}
      >
        {d[k] ? (
          <Art
            src={d[k]}
            title={d[k === "large" ? "largeText" : "smallText"]}
          />
        ) : (
          <I
            n={k === "large" ? "image" : "plus"}
            size={k === "large" ? 28 : 15}
          />
        )}
      </button>,
      k,
      !!d[k],
    );
  return (
    <>
      <div className="row heading">
        <h2>Live preview</h2>
        {p.dirty && <small className="pill">Draft</small>}
        <span />
        <Icon
          n={p.mode === "dark" ? "moon" : p.mode === "light" ? "sun" : "panel"}
          label={"Preview theme · " + p.mode + " (dark, light, follow app)"}
          click={p.cycle}
        />
        <Icon
          n="expand"
          label={p.expanded ? "Restore preview" : "Expand preview"}
          click={p.expand}
        />
        <Icon n="panel" label="Hide preview" click={p.collapse} />
      </div>
      <div
        className={"discord " + p.mode + (clean ? " clean" : "")}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e, drag === "asset" ? "large" : drag)}
      >
        <div className="row">
          <strong>{types[d.kind]}</strong>
          <span />
          <button
            className="editmode"
            onClick={p.toggle}
            title={clean ? "Edit preview" : "Clean preview"}
          >
            <I n={clean ? "edit" : "eye"} size={15} />
            {clean ? "Edit" : "Clean"}
          </button>
        </div>
        <div className="activity">
          {(!clean || d.large || d.small) && (
            <div className="logo">
              {picture("large")}
              {picture("small")}
            </div>
          )}
          <div className="lines">
            {text("name", "Activity name")}
            {text("details", "Details")}
            <div className="row">
              {text("state", "State")}
              {(d.capacity > 0 || drag === "size") &&
                zone(
                  "size",
                  <button disabled={clean} onClick={() => add("size")}>
                    ({d.size}/{d.capacity})
                  </button>,
                  "",
                  !!d.capacity,
                )}
            </div>
            {(d.timer !== "off" || drag === "timer") &&
              zone(
                "timer",
                <button disabled={clean} onClick={() => add("timer")}>
                  <Timer d={d} since={p.since} />
                </button>,
                "",
                d.timer !== "off",
              )}
          </div>
        </div>
        {d.buttons.map(
          ([label, url], i) =>
            (label || url) && (
              <div
                key={i}
                draggable={!clean}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", "button" + i);
                  setDrag("button" + i);
                }}
                onDragEnd={() => setDrag("")}
              >
                {zone(
                  "button" + i,
                  clean ? (
                    <button disabled={!https(url)} onClick={() => link(url)}>
                      {label}
                    </button>
                  ) : (
                    <input
                      draggable
                      maxLength={32}
                      aria-label={"Preview button " + (i + 1)}
                      value={label}
                      placeholder="Button label"
                      onChange={(e) => changeLink(p, i, 0, e.target.value)}
                    />
                  ),
                  "previewLink",
                )}
              </div>
            ),
        )}
        {drag === "button" &&
          zone("button", "Add button", "previewLink", false)}
      </div>
      {count(d) > 0 && (
        <small className="hint">
          <I n="info" size={15} />
          Buttons are only visible to others on Discord.
        </small>
      )}
      {Object.keys(p.errors).map((k) => (
        <button
          className="warning"
          key={k}
          onClick={() => {
            if (slots.includes(k as Slot)) p.image(k as Slot);
            else {
              p.openEditor();
              focusField(k);
            }
          }}
        >
          <I n="info" />
          {k === "large" ? "Logo · " : k === "small" ? "Badge · " : ""}
          {p.errors[k]}
        </button>
      ))}
      {!clean && (
        <div className="tools">
          <h3>Attachments</h3>
          <small>Drag to the preview or click to add.</small>
          <div className="tiles">
            {tools.map(([k, icon, title]) => {
              const disabled = k === "button" && count(d) >= 2;
              return (
                <button
                  key={k}
                  disabled={disabled}
                  draggable={!disabled}
                  title={
                    disabled
                      ? "Discord allows two buttons"
                      : "Add or edit " + title
                  }
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", k);
                    setDrag(k);
                  }}
                  onDragEnd={() => setDrag("")}
                  onClick={() => add(k)}
                >
                  <I n="grip" size={14} />
                  <I n={icon} size={17} />
                  {title}
                  <span />
                  <I n="plus" size={15} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
