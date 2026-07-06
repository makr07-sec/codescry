// Shared component kit (design doc §03).

import { useEffect, useRef, useState, type ReactNode } from "react";
import { healthColor } from "../lib/format";
import type { Severity } from "../lib/types";

export function SeverityBadge({ severity, label }: { severity: Severity | "good" | "neutral"; label?: string }) {
  const cls =
    severity === "critical" ? "sv-crit" :
    severity === "suggested" ? "sv-sugg" :
    severity === "optional" ? "sv-opt" :
    severity === "good" ? "sv-good" : "sv-neutral";
  return <span className={`badge-sev ${cls}`}>{label ?? severity}</span>;
}

export function SevDot({ severity }: { severity: Severity | "clean" }) {
  const color =
    severity === "critical" ? "var(--crit)" :
    severity === "suggested" ? "var(--sugg)" :
    severity === "optional" ? "var(--opt)" : "var(--good)";
  return <span aria-hidden style={{ color }}>●</span>;
}

/** Radial health gauge — score centered in mono, track = border color. */
export function HealthRing({ score, size = 64 }: { score: number | null; size?: number }) {
  const color = healthColor(score);
  const pct = score ?? 0;
  const inner = size - 14;
  return (
    <div
      className="ring"
      role="img"
      aria-label={score == null ? "not analyzed" : `health score ${score} of 100`}
      style={{
        width: size,
        height: size,
        background:
          score == null
            ? "var(--line)"
            : `conic-gradient(${color} 0 ${pct}%, var(--line) ${pct}% 100%)`,
      }}
    >
      <div
        className="inner"
        style={{ width: inner, height: inner, fontSize: size >= 56 ? 18 : 12, color }}
      >
        {score == null ? "—" : score}
      </div>
    </div>
  );
}

export function HealthBar({ score }: { score: number | null }) {
  if (score == null) {
    return <span className="mono" style={{ color: "var(--tx3)", fontSize: 12 }}>—</span>;
  }
  const color = healthColor(score);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <span className="bar"><div style={{ width: `${score}%`, background: color }} /></span>
      <span className="mono" style={{ color, fontSize: 12.5 }}>{score}</span>
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  note,
  action,
}: {
  icon: string;
  title: string;
  note?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-block">
      <div className="eicon" aria-hidden>{icon}</div>
      <h3>{title}</h3>
      {note && <p>{note}</p>}
      {action}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          {title}
          <button className="btn ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="mbody">{children}</div>
        {footer && <div className="mfoot">{footer}</div>}
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`toggle ${on ? "on" : ""}`}
      onClick={() => onChange(!on)}
    />
  );
}

export function Stepper({
  steps,
  current,
  done,
  onJump,
}: {
  steps: string[];
  current: number;
  done: boolean[];
  onJump?: (i: number) => void;
}) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center" }}>
        {steps.map((_, i) => (
          <span key={i} style={{ display: "contents" }}>
            <button
              type="button"
              className={`step ${i === current ? "cur" : done[i] ? "done" : ""}`}
              onClick={() => onJump?.(i)}
              aria-label={`Step ${i + 1}: ${steps[i]}`}
              aria-current={i === current ? "step" : undefined}
            >
              {done[i] && i !== current ? "✓" : i + 1}
            </button>
            {i < steps.length - 1 && <span className={`stepline ${done[i] ? "done" : ""}`} />}
          </span>
        ))}
      </div>
      <div
        className="mono"
        style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--tx3)", margin: "6px 2px 0" }}
      >
        {steps.map((s, i) => (
          <span key={s} style={{ color: i === current ? "var(--accent)" : undefined }}>{s}</span>
        ))}
      </div>
    </div>
  );
}

export function TagInput({
  tags,
  onChange,
  placeholder,
  suggestions,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const add = (value: string) => {
    const v = value.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setDraft("");
  };
  const remaining = (suggestions ?? []).filter((s) => !tags.includes(s));
  return (
    <div>
      <div className="taginput" onClick={() => inputRef.current?.focus()}>
        {tags.map((t) => (
          <span key={t} className="tag">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>✕</button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={draft}
          placeholder={placeholder ?? "+ add"}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && tags.length) {
              onChange(tags.slice(0, -1));
            }
          }}
          onBlur={() => draft && add(draft)}
        />
      </div>
      {remaining.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          {remaining.slice(0, 8).map((s) => (
            <button key={s} type="button" className="sugchip" onClick={() => add(s)}>+ {s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Shimmer({ height = 6, style }: { height?: number; style?: React.CSSProperties }) {
  return <div className="shimmer" aria-hidden style={{ height, borderRadius: 5, ...style }} />;
}
