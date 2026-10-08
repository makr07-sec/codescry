// Renders the Windows installer artwork — the WiX banner and dialog bitmaps for
// the .msi, the header and sidebar bitmaps for the NSIS setup.exe — from the app
// icon and the site's brand fonts. Without them both installers fall back to the
// stock toolkit art (WiX's red CD), which looks nothing like Codescry.
//
// Output is 24-bit BMP at the sizes the toolkits expect; BMP is the only format
// both take. Re-run after an icon or brand change and commit the result:
//
//   npm run installer-art            (from frontend/)

import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, "..");
const srcTauri = resolve(frontend, "../src-tauri");
const outDir = resolve(srcTauri, "installer");

const dataUrl = (path, mime) => `data:${mime};base64,${readFileSync(path).toString("base64")}`;
const assets = {
  icon: dataUrl(resolve(srcTauri, "icons/icon.png"), "image/png"),
  display: dataUrl(
    resolve(frontend, "node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2"),
    "font/woff2",
  ),
  mono: dataUrl(resolve(frontend, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2"), "font/woff2"),
};

/** Sizes are fixed by WiX (493×58, 493×312) and NSIS MUI2 (150×57, 164×314). */
const targets = [
  { file: "wix-banner.bmp", kind: "wixBanner", width: 493, height: 58 },
  { file: "wix-dialog.bmp", kind: "wixDialog", width: 493, height: 312 },
  { file: "nsis-header.bmp", kind: "nsisHeader", width: 150, height: 57 },
  { file: "nsis-sidebar.bmp", kind: "nsisSidebar", width: 164, height: 314 },
];

/* global document, FontFace, Image -- draw() runs in the page, not in Node */

/** Runs in the page: draws one target and returns its RGBA pixels as base64. */
async function draw({ assets, target }) {
  const INK_TOP = "#121820";
  const INK_BOTTOM = "#080a0d";
  const TEAL = "#2dd4bf";
  const TEXT = "#f2f5f7";
  const MUTED = "#7b8794";

  await Promise.all([
    new FontFace("Display", `url(${assets.display})`, { weight: "200 800" }).load(),
    new FontFace("Mono", `url(${assets.mono})`, { weight: "500" }).load(),
  ]).then((faces) => faces.forEach((f) => document.fonts.add(f)));
  const icon = new Image();
  icon.src = assets.icon;
  await icon.decode();

  const { width: w, height: h, kind } = target;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";

  const ink = (y0, y1) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, INK_TOP);
    g.addColorStop(1, INK_BOTTOM);
    return g;
  };

  // Faint teal dot grid, the texture of the site's dark sections.
  const dots = (x0, x1, y0, y1, alpha) => {
    for (let y = y0 + 6; y < y1; y += 12) {
      for (let x = x0 + 6; x < x1; x += 12) {
        ctx.fillStyle = `rgba(45, 212, 191, ${alpha * (1 - (0.7 * (y - y0)) / (y1 - y0))})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  };

  const glow = (cx, cy, r, alpha) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(45, 212, 191, ${alpha})`);
    g.addColorStop(1, "rgba(45, 212, 191, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  };

  // The gem from the app icon: a square crop around it, feathered at the edge and
  // blended with "lighten" so the icon's near-black tile melts into the panel.
  // The crop box is where the gem sits in the icon artwork (in 512 px units);
  // move it if a new icon places the gem differently.
  const gem = (cx, cy, size) => {
    const off = document.createElement("canvas");
    off.width = off.height = size;
    const o = off.getContext("2d");
    o.imageSmoothingQuality = "high";
    const k = icon.naturalWidth / 512;
    o.drawImage(icon, 76 * k, 104 * k, 360 * k, 360 * k, 0, 0, size, size);
    const mask = o.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    mask.addColorStop(0.82, "rgba(0, 0, 0, 1)");
    mask.addColorStop(1, "rgba(0, 0, 0, 0)");
    o.globalCompositeOperation = "destination-in";
    o.fillStyle = mask;
    o.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "lighten";
    ctx.drawImage(off, cx - size / 2, cy - size / 2);
    ctx.globalCompositeOperation = "source-over";
  };

  const text = (str, x, y, { font, color, spacing = "0px", align = "center" }) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.letterSpacing = spacing;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(str, x, y);
    ctx.letterSpacing = "0px";
  };

  // Dark brand panel for the welcome/finish pages (left 164 px of the dialog).
  const sidebar = (pw, ph) => {
    ctx.fillStyle = ink(0, ph);
    ctx.fillRect(0, 0, pw, ph);
    dots(0, pw, 0, ph, 0.11);
    const gy = Math.round(ph * 0.36);
    glow(pw / 2, gy, 92, 0.2);
    gem(pw / 2, gy, 112);
    text("Codescry", pw / 2, gy + 84, { font: "800 27px Display", color: TEXT, spacing: "-0.6px" });
    text("LOCAL-FIRST", pw / 2, gy + 104, { font: "500 9px Mono", color: TEAL, spacing: "2.2px" });
    text("NO ACCOUNTS", pw / 2, ph - 34, { font: "500 8px Mono", color: MUTED, spacing: "1.6px" });
    text("NO TELEMETRY", pw / 2, ph - 21, { font: "500 8px Mono", color: MUTED, spacing: "1.6px" });
    const edge = ctx.createLinearGradient(0, 0, 0, ph);
    edge.addColorStop(0, "rgba(45, 212, 191, 0)");
    edge.addColorStop(0.36, "rgba(45, 212, 191, 0.75)");
    edge.addColorStop(1, "rgba(45, 212, 191, 0)");
    ctx.fillStyle = edge;
    ctx.fillRect(pw - 1, 0, 1, ph);
  };

  // Slanted dark tab with a teal edge, used where the art shares a white header
  // with the installer's own black text.
  const tab = (xTop, xBottom, side) => {
    ctx.beginPath();
    if (side === "right") {
      ctx.moveTo(xTop, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(xBottom, h);
    } else {
      ctx.moveTo(0, 0);
      ctx.lineTo(xTop, 0);
      ctx.lineTo(xBottom, h);
      ctx.lineTo(0, h);
    }
    ctx.closePath();
    ctx.fillStyle = ink(0, h);
    ctx.fill();
    ctx.save();
    ctx.clip();
    dots(0, w, 0, h, 0.09);
    ctx.restore();
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xTop, -1);
    ctx.lineTo(xBottom, h + 1);
    ctx.stroke();
  };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  if (kind === "wixBanner") {
    // WiX draws the page title and description over the left ~410 px.
    const wash = ctx.createLinearGradient(300, 0, 430, 0);
    wash.addColorStop(0, "rgba(45, 212, 191, 0)");
    wash.addColorStop(1, "rgba(45, 212, 191, 0.08)");
    ctx.fillStyle = wash;
    ctx.fillRect(300, 0, 130, h);
    tab(428, 414, "right");
    glow(458, h / 2, 36, 0.18);
    gem(458, h / 2 + 2, 50);
  } else if (kind === "wixDialog") {
    // WelcomeDlg/ExitDialog text starts at x≈180 on the white part.
    sidebar(164, h);
  } else if (kind === "nsisSidebar") {
    sidebar(w, h);
  } else if (kind === "nsisHeader") {
    // MUI2 puts the header image on the left, its title text to the right.
    tab(148, 136, "left");
    glow(27, h / 2, 30, 0.18);
    gem(27, h / 2 + 2, 52);
    text("Codescry", 52, h / 2 + 6, { font: "800 17px Display", color: TEXT, spacing: "-0.4px", align: "left" });
  }

  const px = ctx.getImageData(0, 0, w, h).data;
  let bin = "";
  for (let i = 0; i < px.length; i += 0x8000) bin += String.fromCharCode(...px.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** 24-bit bottom-up BMP (BITMAPINFOHEADER, BI_RGB), as WiX and NSIS expect. */
function bmp24(width, height, rgba) {
  const stride = Math.ceil((width * 3) / 4) * 4;
  const buf = Buffer.alloc(54 + stride * height);
  buf.write("BM", 0, "ascii");
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(stride * height, 34);
  buf.writeInt32LE(3780, 38);
  buf.writeInt32LE(3780, 42);
  for (let y = 0; y < height; y++) {
    const row = 54 + (height - 1 - y) * stride;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      buf[row + x * 3] = rgba[i + 2];
      buf[row + x * 3 + 1] = rgba[i + 1];
      buf[row + x * 3 + 2] = rgba[i];
    }
  }
  return buf;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  mkdirSync(outDir, { recursive: true });
  for (const target of targets) {
    const rgba = Buffer.from(await page.evaluate(draw, { assets, target }), "base64");
    writeFileSync(resolve(outDir, target.file), bmp24(target.width, target.height, rgba));
    console.log(`installer-art: src-tauri/installer/${target.file} (${target.width}x${target.height})`);
  }
} finally {
  await browser.close();
}
