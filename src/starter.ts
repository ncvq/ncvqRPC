import { initial, type Preset } from "./presets";
// Draw the sample locally so opening the editor never contacts an image host.
function midnight() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#111");
  sky.addColorStop(0.65, "#858585");
  sky.addColorStop(1, "#eee");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 85; i++)
    ctx.fillRect((i * 83) % 253, (i * i * 41) % 132, i % 3, i % 3);
  ctx.beginPath();
  ctx.arc(155, 79, 40, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ["#888", "#565656", "#323232", "#111"][i];
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 256; x++) {
      const y =
        151 +
        i * 23 +
        Math.sin(x / 45 + i * 4) * 27 +
        Math.sin(x / 15 + i * 5) * 8 +
        Math.sin(x / 3) * 2;
      ctx.lineTo(x, y);
      if (i >= 2 && x % 5 === 0) {
        const h = (((x * 7) % 18) + 10) * (i - 1);
        for (let j = 0; j < 4; j++) {
          const w = (j + 1) * h * 0.035;
          ctx.moveTo(x - w, y - j * h * 0.17);
          ctx.lineTo(x, y - h + j * h * 0.17);
          ctx.lineTo(x + w, y - j * h * 0.17);
          ctx.lineTo(x, y);
        }
      }
    }
    ctx.lineTo(256, 256);
    ctx.fill();
  }
  return c.toDataURL();
}
export function starters(): Preset[] {
  return [
    {
      title: "Midnight",
      favorite: true,
      draft: {
        ...initial,
        large: midnight(),
        largeText: "Midnight",
        buttons: [
          ["My Website", "https://example.com"],
          ["GitHub", "https://github.com"],
        ],
      },
    },
    {
      title: "Deep focus",
      draft: {
        ...initial,
        name: "Deep focus",
        details: "Writing code",
        state: "Do not disturb",
      },
    },
    {
      title: "Lo-fi radio",
      draft: {
        ...initial,
        kind: 2,
        name: "Lo-fi radio",
        details: "Late night beats",
        state: "Headphones on",
      },
    },
    {
      title: "Movie night",
      draft: {
        ...initial,
        kind: 3,
        name: "Movie night",
        details: "Watching a movie",
        state: "",
      },
    },
  ];
}
