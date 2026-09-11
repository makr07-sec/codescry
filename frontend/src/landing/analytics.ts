// Website-only visitor analytics for landing.html (codescry.app).
//
// SCOPE: this file is imported by the landing entry and NOTHING else. The
// desktop app (index.html / src/main.tsx) must never import it — the shipped
// application stays zero-telemetry, and PRIVACY.md says so.
//
// Provider: Plausible. Cookieless, no localStorage, no cross-site identifier,
// no fingerprint stored; it counts page views and outbound clicks (the GitHub
// release links) in aggregate. Disclosed in PRIVACY.md §"The website".
//
// Off by default: with VITE_ANALYTICS_DOMAIN unset no script is requested at
// all, so local dev, e2e runs and self-built landing pages stay request-free.

const DOMAIN = import.meta.env.VITE_ANALYTICS_DOMAIN as string | undefined;
const HOST = (import.meta.env.VITE_ANALYTICS_HOST as string | undefined) ?? "https://plausible.io";

// Plausible does not honour these on its own. We do it before the request, so
// an opted-out visitor never contacts the analytics host in the first place.
function optedOut(): boolean {
  const nav = navigator as Navigator & {
    globalPrivacyControl?: boolean;
    doNotTrack?: string | null;
    msDoNotTrack?: string | null;
  };
  if (nav.globalPrivacyControl === true) return true;
  const dnt =
    nav.doNotTrack ??
    nav.msDoNotTrack ??
    (window as Window & { doNotTrack?: string | null }).doNotTrack ??
    null;
  return dnt === "1" || dnt === "yes";
}

export function initAnalytics(): void {
  if (!DOMAIN) return;
  if (optedOut()) return;
  // Defensive: landing.html is a web page, never loaded by the Tauri shell.
  // If that ever changes, the app must still make no analytics request.
  if ("__TAURI_INTERNALS__" in window) return;

  const s = document.createElement("script");
  s.defer = true;
  s.dataset.domain = DOMAIN;
  s.src = `${HOST}/js/script.outbound-links.js`;
  document.head.appendChild(s);
}
