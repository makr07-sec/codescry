// Unknown hash route. Previously a silent Navigate to "/" — which made a stale
// or mistyped link look like the dashboard was the intended destination. Now
// the dead address is named, with one way back.

import { Link, useLocation } from "react-router-dom";
import { EmptyState } from "../components/ui";
import { strings } from "../i18n";

const t = strings.notFound;

export function NotFound() {
  const { pathname, search } = useLocation();
  return (
    <div className="card">
      <EmptyState
        heading="h1"
        icon="⦸"
        title={t.title}
        note={t.note}
        action={<Link className="btn pri" to="/"><span aria-hidden>←</span> {t.toDashboard}</Link>}
      />
      <div
        className="mono"
        style={{ textAlign: "center", fontSize: 11.5, color: "var(--tx3)", padding: "0 24px 30px" }}
      >
        {t.routeLabel} <span style={{ color: "var(--tx2)" }}>{`#${pathname}${search}`}</span>
      </div>
    </div>
  );
}
