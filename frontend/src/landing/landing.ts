// Landing page behavior: OS-aware download (spec F16, §5.11), solid-on-scroll
// nav, gallery tab switcher, mobile menu. Detection never blocks a click —
// on failure all three platforms render equally, no "recommended".

import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/familjen-grotesk/400.css";
import "@fontsource/familjen-grotesk/500.css";
import "@fontsource/familjen-grotesk/600.css";
import "@fontsource/familjen-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./landing.css";

type Os = "Windows" | "Linux" | "macOS" | null;

const DOWNLOADS: Record<string, string | undefined> = {
  windows: import.meta.env.VITE_DOWNLOAD_URL_WINDOWS as string | undefined,
  linux: import.meta.env.VITE_DOWNLOAD_URL_LINUX as string | undefined,
  macos: import.meta.env.VITE_DOWNLOAD_URL_MACOS as string | undefined,
};

const BUILD_META: Record<Exclude<Os, null>, string> = {
  Windows: ".msi",
  Linux: ".AppImage / .deb",
  macOS: ".dmg",
};

function detectOs(): Os {
  const ua = `${navigator.userAgent} ${navigator.platform ?? ""}`.toLowerCase();
  // Mobile browsers are "unsupported" (desktop app) — treat as undetected so
  // all three platforms render equally with the desktop-app note.
  if (/android|iphone|ipad|mobile/.test(ua)) return null;
  if (/win/.test(ua)) return "Windows";
  if (/mac/.test(ua)) return "macOS";
  if (/linux|x11/.test(ua)) return "Linux";
  return null;
}

function applyOs(os: Os): void {
  const nameEl = document.querySelector("[data-os-name]");
  const metaEl = document.querySelector("[data-os-meta]");
  const suffixEl = document.querySelector("[data-os-suffix]");
  if (os) {
    if (nameEl) nameEl.textContent = os.toUpperCase();
    if (metaEl) metaEl.textContent = `[${BUILD_META[os]}]`;
    if (suffixEl) suffixEl.textContent = ` · ${os}`;
  } else {
    if (nameEl) nameEl.textContent = "YOUR OS";
    if (metaEl) metaEl.textContent = "[Win·Linux·macOS]";
  }
  document.querySelectorAll<HTMLElement>("[data-dl]").forEach((row) => {
    row.setAttribute("data-hl", row.getAttribute("data-dl") === os ? "1" : "0");
  });
}

function wireDownloads(): void {
  document.querySelectorAll<HTMLAnchorElement>("[data-dl-link]").forEach((a) => {
    const key = a.getAttribute("data-dl-link");
    const url = key ? DOWNLOADS[key] : undefined;
    if (url) a.href = url;
  });
}

function wireNav(): void {
  const nav = document.getElementById("topnav");
  if (!nav) return;
  const onScroll = () => nav.classList.toggle("solid", window.scrollY > 14);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

function wireMenu(): void {
  const menu = document.querySelector<HTMLElement>("[data-mobmenu]");
  if (!menu) return;
  const toggle = () => {
    menu.hidden = !menu.hidden;
  };
  document.querySelectorAll("[data-menu-toggle]").forEach((b) => b.addEventListener("click", toggle));
  menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => (menu.hidden = true)));
}

function wireGallery(): void {
  const titles: Record<string, string> = {
    dashboard: "~/dev/projects — portfolio",
    report: "payment-gateway — report",
    heatmap: "portfolio — heatmap",
    ideas: "ideas — for you",
  };
  const tabs = document.querySelectorAll<HTMLButtonElement>(".gtab");
  const panes = document.querySelectorAll<HTMLElement>("[data-pane]");
  const titleEl = document.querySelector("[data-gallery-title]");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.getAttribute("data-tab");
      tabs.forEach((x) => {
        const on = x === tab;
        x.setAttribute("data-on", on ? "1" : "0");
        x.setAttribute("aria-selected", on ? "true" : "false");
      });
      panes.forEach((pane) => {
        pane.hidden = pane.getAttribute("data-pane") !== target;
      });
      if (titleEl && target) titleEl.textContent = titles[target] ?? "";
    });
  });
}

applyOs(detectOs());
wireDownloads();
wireNav();
wireMenu();
wireGallery();
