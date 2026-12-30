export const types: Record<number, string> = {
  0: "Playing",
  2: "Listening to",
  3: "Watching",
  5: "Competing in",
};
export const initial = {
  appId: "",
  end: "",
  partyId: "",
  name: "Midnight",
  kind: 0,
  details: "Building something cool",
  state: "In the zone",
  large: "",
  small: "",
  largeText: "",
  smallText: "",
  timer: "elapsed",
  minutes: 30,
  start: "",
  size: 0,
  capacity: 0,
  buttons: [
    ["", ""],
    ["", ""],
  ],
};
export type Draft = typeof initial;
export type Preset = {
  title: string;
  draft: Draft;
  favorite?: boolean;
  folder?: string;
  used?: number;
  saved?: number;
};

export function uniqueTitle(base: string, presets: Preset[]) {
  let title = base;
  for (let i = 2; presets.some((p) => p.title === title); i++)
    title = base + " (" + i + ")";
  return title;
}

export function readPreset(text: string): Preset {
  const value = JSON.parse(text);
  const d = { appId: "", partyId: "", end: "", ...value?.draft };
  if (
    typeof value?.title !== "string" ||
    !value.title.trim() ||
    !d ||
    Object.keys(d).length !== Object.keys(initial).length ||
    Object.entries(initial).some(([key, v]) => typeof d[key] !== typeof v) ||
    !Object.hasOwn(types, d.kind) ||
    (d.appId && !validId(d.appId)) ||
    !["continue", "range", "elapsed", "off", "custom", "countdown"].includes(
      d.timer,
    ) ||
    ![d.size, d.capacity].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 2147483647,
    ) ||
    !Number.isFinite(d.minutes) ||
    !Array.isArray(d.buttons) ||
    d.buttons.length !== 2 ||
    !d.buttons.every(
      (pair: unknown) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every((v) => typeof v === "string"),
    )
  )
    throw Error("Invalid ncvqRPC preset.");
  for (const src of [d.large, d.small])
    if (src && !source(src)) throw Error("Invalid image source.");
  for (const [, url] of d.buttons)
    if (url && !https(url)) throw Error("Invalid button URL.");
  const p: Preset = { title: value.title.trim(), draft: d };
  if (typeof value.folder === "string") p.folder = value.folder;
  if (typeof value.favorite === "boolean") p.favorite = value.favorite;
  if (Number.isFinite(value.saved)) p.saved = value.saved;
  if (Number.isFinite(value.used)) p.used = value.used;
  return p;
}

export function validId(s: string) {
  return /^\d{17,20}$/.test(s) && BigInt(s) <= 18446744073709551615n;
}
export function https(s: string) {
  try {
    const u = new URL(s);
    return (
      /^https:\/\//i.test(s) &&
      !u.username &&
      !u.password &&
      new TextEncoder().encode(s).length <= 512
    );
  } catch {
    return false;
  }
}
export const local = (s: string) => s.startsWith("data:");
export const source = (s: unknown): s is string =>
  typeof s === "string" &&
  (https(s) ||
    /^[\w.-]{1,512}$/.test(s) ||
    /^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/]+=*$/.test(s));
export const clock = () => Math.floor(Date.now() / 1000);
export const epoch = (s: string) => Math.floor(Date.parse(s) / 1000);
export const timerKey = (d: Draft) =>
  [d.timer, d.start, d.end, d.minutes].join("/");
export function timing(d: Draft, since: number) {
  const start = ["range", "custom"].includes(d.timer) ? epoch(d.start) : since;
  const end =
    d.timer === "range"
      ? epoch(d.end)
      : d.timer === "countdown"
        ? since + Math.round(d.minutes * 60)
        : 0;
  return { start, end };
}
export function payload(d: Draft, since: number) {
  const { start, end } = timing(d, since);
  return {
    ...d,
    timer:
      d.timer === "countdown"
        ? "until"
        : ["elapsed", "continue"].includes(d.timer)
          ? "custom"
          : d.timer,
    seconds: start || 0,
    endSeconds: end || 0,
  };
}
export function validate(d: Draft, since: number) {
  const errors: Record<string, string> = {};
  if (!validId(d.appId))
    errors.appId = "Enter a public Discord application ID (17–20 digits).";
  for (const k of [
    "name",
    "details",
    "state",
    "largeText",
    "smallText",
  ] as const) {
    const len = [...d[k].trim()].length;
    if ((k === "name" || len) && (len < 2 || len > 128))
      errors[k] = "Use 2–128 characters.";
  }
  for (const k of ["large", "small"] as const) {
    if (local(d[k]))
      errors[k] =
        "Preview only. Replace with an HTTPS URL or Discord asset key.";
    else if (d[k] && !source(d[k]))
      errors[k] = "Use an HTTPS URL or Discord asset key.";
    else if (!d[k] && d[(k + "Text") as "largeText" | "smallText"].trim())
      errors[k] = "Add an image for this tooltip.";
  }
  d.buttons.forEach(([label, url], i) => {
    if (label || url) {
      if (!label.trim() || [...label.trim()].length > 32)
        errors["button" + i] = "Enter a label of 1–32 characters.";
      if (!https(url)) errors["url" + i] = "Use an HTTPS link up to 512 bytes.";
    }
  });
  if (
    (d.size || d.capacity) &&
    (!Number.isInteger(d.size) ||
      !Number.isInteger(d.capacity) ||
      d.size < 1 ||
      d.size > d.capacity ||
      d.capacity > 2147483647)
  )
    errors.size = "Members must be between 1 and the capacity.";
  if (new TextEncoder().encode(d.partyId).length > 128)
    errors.partyId = "Use at most 128 bytes.";
  const { start, end } = timing(d, since);
  if (d.timer !== "off" && !(start > 0 && start <= clock()))
    errors.timer = "Choose a start in the past.";
  if (["range", "countdown"].includes(d.timer) && !(end > clock()))
    errors.timer = "Set a future end or reset the timer.";
  if (d.timer === "countdown" && !(d.minutes > 0 && d.minutes <= 525600))
    errors.timer = "Choose a duration up to one year.";
  return errors;
}

export type Detection = Pick<
  Draft,
  "name" | "kind" | "details" | "state" | "large"
> & {
  since: number;
};
export function detectedDraft(
  hit: Detection,
  appId: string,
  buttons: string[][],
) {
  const { since, ...fields } = hit;
  return {
    ...initial,
    ...fields,
    appId,
    buttons,
    timer: since ? "continue" : "off",
  };
}
