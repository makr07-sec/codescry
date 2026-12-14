// Last line of defence for the React tree (features.md §9). Without it an
// uncaught render error white-screens a local app that has no telemetry to
// report it — the user sees nothing and there is no trace afterwards. So the
// boundary does both jobs: it shows a real screen, and it writes the error to
// the local rotating log via the Rust shell (src-tauri/src/logs.rs).
//
// The fallback deliberately uses no context, router or app state: those are
// exactly what may have crashed. It reads only i18n strings and the CSS custom
// properties, which `:root` defines unconditionally in index.css.

import { Component, Fragment, useState, type ErrorInfo, type ReactNode } from "react";
import { strings } from "../i18n";
import { appVersion, ipc, isTauri } from "../lib/ipc";
import type { ClientError } from "../lib/types";

const t = strings.crash;

/**
 * Fire-and-forget write to the local crash log. Never throws: in the web
 * preview there is no Rust shell at all, and a failed log write must not
 * replace the fallback UI with a second crash.
 */
export async function reportError(
  kind: ClientError["kind"],
  error: unknown,
  componentStack = "",
): Promise<void> {
  try {
    const e = error instanceof Error ? error : undefined;
    await ipc.logClientError({
      kind,
      message: e ? `${e.name}: ${e.message}` : String(error),
      at: new Date().toISOString(),
      stack: e?.stack ?? "",
      component_stack: componentStack,
      route: window.location.hash || "#/",
      app_version: await appVersion().catch(() => ""),
    });
  } catch {
    // No desktop shell (web preview) or the write failed. There is nowhere
    // else to put this — by design, nothing is sent off the machine.
  }
}

/** Installs the handlers for errors React never sees: async callbacks, event
 *  handlers and rejected promises. These only log — the app is usually still
 *  usable, so a stray rejection must not blank the screen. */
export function installGlobalErrorLogging(): void {
  window.addEventListener("error", (e) => {
    void reportError("uncaught", e.error ?? e.message);
  });
  window.addEventListener("unhandledrejection", (e) => {
    void reportError("unhandled_rejection", e.reason);
  });
}

type Props = { children: ReactNode };
type State = { error: Error | null; componentStack: string; attempt: number };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: "", attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // React 19 types the stack as `string | null`.
    const componentStack = info.componentStack ?? "";
    this.setState({ componentStack });
    void reportError("render", error, componentStack);
  }

  /** Recovery that keeps the session: leave the route that blew up and mount a
   *  fresh tree on the dashboard. The hash moves first so the remount lands on
   *  "/" rather than re-rendering the screen that just threw. */
  private resetToDashboard = () => {
    window.location.hash = "#/";
    this.setState((s) => ({ error: null, componentStack: "", attempt: s.attempt + 1 }));
  };

  render() {
    const { error, componentStack, attempt } = this.state;
    if (error) {
      return (
        <CrashScreen
          error={error}
          componentStack={componentStack}
          onReset={this.resetToDashboard}
        />
      );
    }
    // Keyed so a reset remounts the routed tree: re-rendering the same elements
    // would hand the recovered screen the component state that just crashed.
    return <Fragment key={attempt}>{this.props.children}</Fragment>;
  }
}

function CrashScreen({
  error,
  componentStack,
  onReset,
}: {
  error: Error;
  componentStack: string;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);

  const details = [
    `${error.name}: ${error.message}`,
    `route: ${window.location.hash || "#/"}`,
    error.stack ?? "",
    componentStack,
  ]
    .filter(Boolean)
    .join("\n\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(details);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
  };

  const revealLogs = async () => {
    setRevealError(null);
    try {
      await ipc.revealLogs();
    } catch (e) {
      setRevealError(String(e));
    }
  };

  return (
    <div
      role="alert"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "var(--bg)",
        color: "var(--tx)",
      }}
    >
      <div className="card" style={{ padding: 24, maxWidth: 620, width: "100%" }}>
        <h1 style={{ fontSize: 19, margin: 0 }}>{t.title}</h1>
        <p style={{ fontSize: 13.5, color: "var(--tx2)", marginTop: 10 }}>{t.note}</p>
        <p
          className="mono"
          style={{
            fontSize: 12.5,
            color: "var(--crit)",
            background: "var(--s2)",
            border: "1px solid var(--line)",
            borderRadius: 9,
            padding: "10px 12px",
            margin: "12px 0 0",
            wordBreak: "break-word",
          }}
        >
          {`${error.name}: ${error.message}`}
        </p>
        <p style={{ fontSize: 12.5, color: "var(--tx3)", marginTop: 8 }}>{t.logged}</p>

        <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
          <button className="btn pri" onClick={() => window.location.reload()}>
            ⟳ {t.reload}
          </button>
          <button className="btn sec" onClick={onReset}>
            {t.toDashboard}
          </button>
          <button className="btn sec" onClick={revealLogs} disabled={!isTauri}>
            ▸ {t.revealLogs}
          </button>
          <button className="btn ghost" onClick={copy}>
            ⧉ {copied === "ok" ? t.copied : t.copy}
          </button>
        </div>
        {copied === "fail" && (
          <div style={{ fontSize: 12, color: "var(--crit)", marginTop: 8 }}>{t.copyFailed}</div>
        )}
        {revealError && (
          <div style={{ fontSize: 12, color: "var(--crit)", marginTop: 8 }}>{revealError}</div>
        )}

        <details style={{ marginTop: 18 }}>
          <summary style={{ fontSize: 12.5, color: "var(--tx3)", cursor: "pointer" }}>
            {t.detailsLabel}
          </summary>
          <pre
            className="mono"
            style={{
              fontSize: 11,
              color: "var(--tx2)",
              background: "var(--s2)",
              border: "1px solid var(--line)",
              borderRadius: 9,
              padding: 12,
              marginTop: 10,
              maxHeight: 260,
              overflow: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {details}
          </pre>
        </details>
      </div>
    </div>
  );
}
