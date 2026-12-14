/* status.html behavior — a status page for an app with no servers.
 *
 * Every check runs in the visitor's browser against the third-party endpoints
 * Codescry actually touches (download host, model host, the three registries
 * behind the `outdated` axis). There is no backend to aggregate uptime, so the
 * heartbeat history is this browser's own measurements in localStorage; a fresh
 * browser starts with an empty strip and says so rather than showing invented
 * history. A failed probe is reported as "unreachable from here", never as
 * "the service is down" — an ad-blocker or captive portal looks identical.
 */

import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/familjen-grotesk/400.css";
import "@fontsource/familjen-grotesk/500.css";
import "@fontsource/familjen-grotesk/600.css";
import "@fontsource/familjen-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./landing.css";
import "./status.css";
import { wireMenu, wireNav } from "./chrome";
import { localizePage, tr } from "./i18n";
import {
  BEAT_CAP,
  HISTORY_KEY,
  type Beat,
  type CheckState,
  type History,
  type ProbeOutcome,
  appendBeat,
  bannerText,
  classify,
  formatAgo,
  formatMs,
  formatPct,
  medianMs,
  overall,
  parseHistory,
  uptimePct,
} from "./statusCore";

interface Monitor {
  id: string;
  name: string;
  host: string;
  url: string;
  /** no-cors when the host sends no CORS headers: reachability only, no status code. */
  mode: "cors" | "no-cors";
  why: string;
}

interface MonitorGroup {
  title: string;
  note: string;
  monitors: Monitor[];
}

const PROBE_TIMEOUT_MS = 8000;
const REFRESH_MS = 60_000;
const AGO_TICK_MS = 10_000;

const GROUPS: MonitorGroup[] = [
  {
    title: tr("Getting Codescry", "Codescry bekommen"),
    note: tr(
      "What has to answer for a first install to work. Only the download host is ours.",
      "Was antworten muss, damit die erste Installation klappt. Nur die Download-Adresse ist von uns.",
    ),
    monitors: [
      {
        id: "releases",
        name: tr("Download host", "Download-Server"),
        host: "github.com",
        // no-cors: GitHub serves release files without CORS headers, so a
        // cors-mode probe would fail on a host that is perfectly healthy. An
        // opaque response still proves reach.
        url: "https://github.com/makr07-sec/codescry-downloads/releases/latest/download/SHA256SUMS",
        mode: "no-cors",
        why: tr(
          "Installers, SHA256SUMS and the updater manifest are served from here.",
          "Von hier kommen die Installer, SHA256SUMS und die Update-Liste.",
        ),
      },
      {
        id: "ollama",
        name: tr("Model host", "Modell-Server"),
        host: "ollama.com",
        url: "https://ollama.com/favicon.ico",
        mode: "no-cors",
        why: tr(
          "The first-run model pull goes to the Ollama library.",
          "Beim ersten Start wird das Modell aus der Ollama-Bibliothek geladen.",
        ),
      },
      {
        id: "site",
        name: tr("This page", "Diese Seite"),
        host: "codescry.app",
        url: "/favicon.ico",
        mode: "cors",
        why: tr("You are reading it, so it answered at least once.", "Du liest sie, also hat sie mindestens einmal geantwortet."),
      },
    ],
  },
  {
    title: tr("Version checks", "Versionsabfragen"),
    note: tr(
      "Touched only by the outdated axis, and only with offline mode off. Package names go out; your code never does. All three failing costs you version numbers — scans still run.",
      "Nur der Bereich „Veraltete Technik“ spricht sie an, und nur ohne Offline-Modus. Paketnamen gehen raus, dein Code nie. Fallen alle drei aus, fehlen dir nur die Versionsnummern — die Scans laufen trotzdem.",
    ),
    monitors: [
      {
        id: "npm",
        name: tr("npm registry", "npm-Registry"),
        host: "registry.npmjs.org",
        url: "https://registry.npmjs.org/react/latest",
        mode: "cors",
        why: tr("Latest versions for package.json dependencies.", "Neuste Versionen zu den Paketen aus package.json."),
      },
      {
        id: "pypi",
        name: "PyPI",
        host: "pypi.org",
        url: "https://pypi.org/pypi/pip/json",
        mode: "cors",
        why: tr(
          "Latest versions for requirements / pyproject dependencies.",
          "Neuste Versionen zu den Paketen aus requirements / pyproject.",
        ),
      },
      {
        id: "nuget",
        name: "NuGet",
        host: "api.nuget.org",
        url: "https://api.nuget.org/v3/index.json",
        mode: "cors",
        why: tr(
          "Latest versions for .csproj / packages.config dependencies.",
          "Neuste Versionen zu den Paketen aus .csproj / packages.config.",
        ),
      },
    ],
  },
];

const ALL: Monitor[] = GROUPS.flatMap((g) => g.monitors);

const STATE_LABEL: Record<CheckState, string> = {
  up: tr("Reachable", "Erreichbar"),
  degraded: tr("Degraded", "Eingeschränkt"),
  down: tr("Unreachable", "Nicht erreichbar"),
  unknown: tr("Checking…", "Wird geprüft …"),
};

let history: History = {};
let lastChecked: number | null = null;

function loadHistory(): History {
  try {
    return parseHistory(window.localStorage.getItem(HISTORY_KEY));
  } catch {
    // Private mode / blocked storage: run without history rather than not at all.
    return {};
  }
}

function saveHistory(): void {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    /* nothing to do — the page still works, the strip just won't persist */
  }
}

/** One timed fetch. A CORS-blocked host is retried opaque so we don't call it down. */
async function probe(monitor: Monitor): Promise<ProbeOutcome> {
  const attempt = async (mode: RequestMode): Promise<ProbeOutcome> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    const started = performance.now();
    try {
      const res = await fetch(monitor.url, {
        method: "HEAD",
        mode,
        cache: "no-store",
        redirect: "follow",
        signal: controller.signal,
      });
      // Opaque responses report status 0 — resolving at all proves reachability.
      return { status: res.status, ms: Math.round(performance.now() - started) };
    } catch (err) {
      return {
        status: 0,
        ms: Math.round(performance.now() - started),
        error: err instanceof Error ? err.message : "request failed",
      };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const first = await attempt(monitor.mode === "no-cors" ? "no-cors" : "cors");
  if (!first.error || monitor.mode === "no-cors") return first;
  return attempt("no-cors");
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderRow(monitor: Monitor): HTMLElement {
  const row = el("article", "st-row");
  row.dataset.monitor = monitor.id;

  const head = el("div", "st-row-head");
  const name = el("div", "st-name");
  name.append(el("b", undefined, monitor.name), el("span", "st-host mono", monitor.host));
  const pill = el("span", "st-pill mono", STATE_LABEL.unknown);
  pill.dataset.state = "unknown";
  head.append(name, pill);

  const strip = el("div", "st-strip");
  strip.dataset.strip = monitor.id;
  strip.setAttribute("role", "img");
  strip.setAttribute(
    "aria-label",
    tr(
      `${monitor.name}: last ${BEAT_CAP} checks from this browser`,
      `${monitor.name}: die letzten ${BEAT_CAP} Prüfungen dieses Browsers`,
    ),
  );

  const meta = el("div", "st-meta mono");
  meta.append(
    el("span", "st-uptime", tr("no history yet", "noch kein Verlauf")),
    el("span", "st-sep", "·"),
    el("span", "st-lat", tr("median —", "Median —")),
  );

  row.append(head, strip, meta, el("p", "st-why", monitor.why));
  return row;
}

function renderStrip(monitor: Monitor): void {
  const strip = document.querySelector<HTMLElement>('[data-strip="' + monitor.id + '"]');
  if (!strip) return;
  const beats = history[monitor.id] ?? [];
  const now = Date.now();
  strip.textContent = "";
  // Right-aligned: empty slots first, so the newest beat always sits at the edge.
  for (let i = 0; i < BEAT_CAP - beats.length; i += 1) {
    strip.append(el("i", "st-beat empty"));
  }
  for (const beat of beats) {
    const bar = el("i", "st-beat");
    bar.dataset.state = beat.s;
    bar.title =
      STATE_LABEL[beat.s] + " · " + formatMs(beat.ms) + " · " + formatAgo(beat.t, now);
    strip.append(bar);
  }
}

function renderRowState(monitor: Monitor): void {
  const row = document.querySelector<HTMLElement>('[data-monitor="' + monitor.id + '"]');
  if (!row) return;
  const beats = history[monitor.id] ?? [];
  const latest = beats[beats.length - 1];
  const pill = row.querySelector<HTMLElement>(".st-pill");
  const uptime = row.querySelector<HTMLElement>(".st-uptime");
  const latency = row.querySelector<HTMLElement>(".st-lat");
  const state = latest?.s ?? "unknown";
  if (pill) {
    pill.dataset.state = state;
    pill.textContent = STATE_LABEL[state];
  }
  if (uptime) {
    const pct = uptimePct(beats);
    uptime.textContent =
      pct === null
        ? tr("no history yet", "noch kein Verlauf")
        : tr(`${formatPct(pct)} reachable`, `${formatPct(pct)} erreichbar`);
  }
  if (latency) latency.textContent = tr("median ", "Median ") + formatMs(medianMs(beats));
  renderStrip(monitor);
}

function renderBanner(): void {
  const banner = document.querySelector<HTMLElement>("[data-banner]");
  const label = document.querySelector<HTMLElement>("[data-banner-text]");
  const states = ALL.map((m) => {
    const beats = history[m.id] ?? [];
    return beats[beats.length - 1]?.s ?? "unknown";
  });
  const state = overall(states);
  if (banner) banner.dataset.state = state;
  if (label) label.textContent = bannerText(state);
}

function renderChecked(): void {
  const node = document.querySelector<HTMLElement>("[data-checked]");
  if (!node) return;
  node.textContent =
    lastChecked === null
      ? tr("checking…", "wird geprüft …")
      : tr("last checked ", "zuletzt geprüft ") + formatAgo(lastChecked, Date.now());
}

async function runChecks(): Promise<void> {
  const button = document.querySelector<HTMLButtonElement>("[data-recheck]");
  if (button) button.disabled = true;
  try {
    const outcomes = await Promise.all(
      ALL.map(async (monitor) => [monitor, await probe(monitor)] as const),
    );
    const t = Date.now();
    for (const [monitor, outcome] of outcomes) {
      const beat: Beat = { t, s: classify(outcome), ms: outcome.error ? null : outcome.ms };
      history[monitor.id] = appendBeat(history[monitor.id] ?? [], beat);
      renderRowState(monitor);
    }
    lastChecked = t;
    saveHistory();
    renderBanner();
    renderChecked();
  } finally {
    if (button) button.disabled = false;
  }
}

function mount(): void {
  const host = document.querySelector<HTMLElement>("[data-groups]");
  if (!host) return;
  for (const group of GROUPS) {
    const section = el("section", "st-group");
    const head = el("div", "st-group-head");
    head.append(el("h2", "st-group-t disp", group.title), el("p", "st-group-n", group.note));
    const rows = el("div", "st-rows");
    group.monitors.forEach((monitor) => rows.append(renderRow(monitor)));
    section.append(head, rows);
    host.append(section);
  }
  ALL.forEach(renderRowState);
  renderBanner();
  renderChecked();
}

function wireClear(): void {
  const button = document.querySelector<HTMLElement>("[data-clear]");
  if (!button) return;
  button.addEventListener("click", () => {
    history = {};
    try {
      window.localStorage.removeItem(HISTORY_KEY);
    } catch {
      /* nothing stored, nothing to clear */
    }
    ALL.forEach(renderRowState);
    renderBanner();
  });
}

localizePage();
history = loadHistory();
wireNav();
wireMenu();
mount();
wireClear();
document.querySelector<HTMLButtonElement>("[data-recheck]")?.addEventListener("click", () => {
  void runChecks();
});
void runChecks();
window.setInterval(() => void runChecks(), REFRESH_MS);
window.setInterval(renderChecked, AGO_TICK_MS);
