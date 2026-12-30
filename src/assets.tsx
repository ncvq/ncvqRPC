import { useState } from "react";
import { Art, Face, I, Icon, Modal } from "./ui";
import { local, source, https } from "./presets";
import type { Asset, Slot, EditorProps } from "./editor";
export const accept = "image/png,image/jpeg,image/webp,image/gif";
export async function loadImage(file: File) {
  if (!accept.split(",").includes(file.type) || file.size > 12 * 1024 * 1024)
    throw Error("Choose a PNG, JPEG, WebP or GIF up to 12 MiB.");
  const url = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  const img = new Image();
  img.src = url;
  await img.decode();
  if (img.width * img.height > 40000000)
    throw Error("Choose an image below 40 megapixels.");
  if (file.size < 200000 || file.type === "image/gif") return url;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, img.width * scale);
  canvas.height = Math.max(1, img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.9);
}
type Props = EditorProps & {
  assets: Asset[];
  update: (a: Asset[]) => void;
  attach: (src: string, k: Slot) => void;
  dragAsset: (src: string) => void;
  close: () => void;
  copy: (s: string) => void;
};
export function Library(p: Props) {
  const [query, search] = useState(""),
    [filter, show] = useState("All"),
    [url, set] = useState("");
  const update = (a: Asset, fields: Partial<Asset>) =>
    p.update(p.assets.map((x) => (x === a ? { ...a, ...fields } : x)));
  const list = p.assets.filter(
    (a) =>
      (a.folder + " " + a.title).toLowerCase().includes(query.toLowerCase()) &&
      (filter === "All" || (filter === "Recent" ? a.used : a.favorite)),
  );
  if (filter === "Recent") list.sort((a, b) => b.used! - a.used!);
  return (
    <>
      <div className="row">
        <h2>Asset library</h2>
        <span />
        <Icon n="close" label="Return to editor" click={p.close} />
      </div>
      <label
        className="dropfile"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          p.files([...e.dataTransfer.files], "large");
        }}
      >
        <I n="import" />
        Drop images here or browse files
        <input
          type="file"
          multiple
          accept={accept}
          onChange={(e) => p.files([...(e.target.files || [])], "large")}
        />
      </label>
      <div className="row">
        <input
          placeholder="HTTPS URL or asset key"
          aria-label="New asset source"
          value={url}
          onChange={(e) => set(e.target.value.trim())}
        />
        <button
          disabled={
            !source(url) || local(url) || p.assets.some((a) => a.src === url)
          }
          onClick={() => {
            p.update([{ src: url, title: url }, ...p.assets]);
            set("");
          }}
        >
          Add asset
        </button>
      </div>
      <input
        type="search"
        aria-label="Search assets"
        placeholder="Search assets or folders"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="row">
        {["All", "Favorites", "Recent"].map((t) => (
          <button key={t} aria-pressed={filter === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {!list.length && (
        <div className="empty">
          <Face />
          No images here yet.
        </div>
      )}
      <div className="folders">
        {[...new Set(p.assets.map((a) => a.folder).filter(Boolean))].map(
          (folder) => (
            <button
              key={folder}
              aria-pressed={query === folder}
              onClick={() => search(query === folder ? "" : folder!)}
            >
              <I n="folder" size={15} />
              {folder}
            </button>
          ),
        )}
      </div>
      <div className="assetGrid">
        {list.map((a) => (
          <div className="stack config" key={a.src}>
            <button
              className="assetImg"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", "asset");
                p.dragAsset(a.src);
                p.setDrag("asset");
              }}
              onDragEnd={() => p.setDrag("")}
              onClick={() => p.attach(a.src, "large")}
              aria-label={"Use " + a.title + " as logo"}
              title="Use as logo or drag onto the preview"
            >
              <Art src={a.src} title={a.title} />
            </button>
            <input
              aria-label="Asset name"
              value={a.title}
              onChange={(e) => update(a, { title: e.target.value })}
            />
            <input
              aria-label="Asset folder"
              placeholder="Folder"
              value={a.folder || ""}
              onChange={(e) => update(a, { folder: e.target.value })}
            />
            <small className="availability">
              {local(a.src)
                ? "Local file · Preview only"
                : https(a.src)
                  ? "External URL · Ready"
                  : "Discord key · Resolves in Discord"}
            </small>
            <div className="row">
              <button
                className="icon"
                title="Favorite asset"
                aria-pressed={!!a.favorite}
                onClick={() => update(a, { favorite: !a.favorite })}
              >
                <I n="star" />
              </button>
              <Icon
                n="image"
                label="Use as logo"
                click={() => p.attach(a.src, "large")}
              />
              <Icon
                n="badge"
                label="Use as badge"
                click={() => p.attach(a.src, "small")}
              />
              {!local(a.src) && (
                <Icon
                  n="copy"
                  label="Copy source"
                  click={() => p.copy(a.src)}
                />
              )}
              <Icon
                n="trash"
                label="Delete asset"
                click={() => {
                  if (
                    confirm(
                      "Remove from library? Saved presets keep their images.",
                    )
                  )
                    p.update(p.assets.filter((x) => x !== a));
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
const neutral = { zoom: 1, x: 50, y: 50 };
export function ImageEditor(p: Props & { slot: Slot }) {
  const k = p.slot,
    src = p.d[k],
    text = k === "large" ? "largeText" : "smallText";
  const [crop, change] = useState(neutral),
    [round, toggle] = useState(false);
  const [message, warn] = useState("");
  const add = () => {
    p.update([{ title: k === "large" ? "Logo" : "Badge", src }, ...p.assets]);
    warn("Added to the library.");
  };
  async function bake() {
    try {
      const img = new Image();
      if (!local(src)) img.crossOrigin = "anonymous";
      img.src = src;
      await img.decode();
      const side = Math.min(img.width, img.height) / crop.zoom;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      canvas
        .getContext("2d")!
        .drawImage(
          img,
          ((img.width - side) * crop.x) / 100,
          ((img.height - side) * crop.y) / 100,
          side,
          side,
          0,
          0,
          512,
          512,
        );
      p.patch({ [k]: canvas.toDataURL("image/webp", 0.92) });
      change(neutral);
      warn("Cropped locally. Undo to restore the original.");
    } catch {
      warn("The host blocks cropping. Import a local copy first.");
    }
  }
  return (
    <Modal
      title={k === "large" ? "Large image" : "Small badge"}
      close={p.close}
    >
      <div
        className="crop"
        style={{ borderRadius: k === "small" ? "50%" : round ? "20%" : "0" }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          p.files([...e.dataTransfer.files], k);
        }}
      >
        <div
          style={{
            width: crop.zoom * 100 + "%",
            height: crop.zoom * 100 + "%",
            left: (1 - crop.zoom) * crop.x + "%",
            top: (1 - crop.zoom) * crop.y + "%",
            objectPosition: crop.x + "% " + crop.y + "%",
          }}
        >
          <Art src={src} />
        </div>
      </div>
      <label className="dropfile">
        <I n="import" />
        Drop on the image, paste or browse files
        <input
          type="file"
          accept={accept}
          onChange={(e) => {
            p.files([...(e.target.files || [])], k);
            change(neutral);
          }}
        />
      </label>
      <label>
        HTTPS URL or Discord asset key
        <input
          placeholder="Replace image"
          value={local(src) ? "" : src}
          onChange={(e) => {
            p.patch({ [k]: e.target.value.trim() });
            change(neutral);
          }}
        />
      </label>
      {p.errors[k] && <small>{p.errors[k]} No files are uploaded.</small>}
      <label>
        Hover text
        <input
          value={p.d[text]}
          maxLength={128}
          onChange={(e) => p.patch({ [text]: e.target.value })}
        />
      </label>
      {(local(src) || https(src)) && (
        <details>
          <summary>Crop and reposition · local preview</summary>
          <div className="stack">
            {(["zoom", "x", "y"] as const).map((n) => (
              <label key={n}>
                {n === "zoom" ? "Zoom" : n === "x" ? "Horizontal" : "Vertical"}
                <input
                  type="range"
                  min={n === "zoom" ? 1 : 0}
                  max={n === "zoom" ? 5 : 100}
                  step=".01"
                  value={crop[n]}
                  onChange={(e) => change({ ...crop, [n]: +e.target.value })}
                />
              </label>
            ))}
            {k === "large" && (
              <label className="row">
                <input
                  type="checkbox"
                  checked={round}
                  onChange={() => toggle(!round)}
                />
                Rounded preview
              </label>
            )}
            <div className="row">
              <button onClick={() => change(neutral)}>Reset crop</button>
              <button onClick={bake}>Apply crop</button>
            </div>
          </div>
        </details>
      )}
      {p.assets.length > 0 && (
        <>
          <strong>Asset library</strong>
          <div className="thumbs">
            {p.assets.map((a) => (
              <button
                key={a.src}
                title={a.title}
                aria-label={a.title}
                onClick={() => {
                  p.attach(a.src, k);
                  change(neutral);
                }}
              >
                <Art src={a.src} title={a.title} />
              </button>
            ))}
          </div>
        </>
      )}
      <small role="status">{message}</small>
      <div className="row">
        <button
          disabled={!source(src) || p.assets.some((a) => a.src === src)}
          onClick={add}
        >
          Add to library
        </button>
        {src && !local(src) && (
          <Icon n="copy" label="Copy URL or key" click={() => p.copy(src)} />
        )}
        <Icon
          n="trash"
          label="Remove image"
          disabled={!src}
          click={() => {
            p.remove(k);
            p.close();
          }}
        />
        <span />
        <button className="primary" onClick={p.close}>
          Done
        </button>
      </div>
    </Modal>
  );
}
