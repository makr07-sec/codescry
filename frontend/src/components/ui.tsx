// Shared component kit (design doc §03).
//
// Accessibility contract for everything severity-shaped in here: a level is
// never carried by color alone (WCAG 1.4.1). Each one gets three channels —
// a badge/chip shape, a glyph that differs per level, and the level's word as
// text (visible where there is room, screen-reader-only in dense cells).

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { strings } from "../i18n";
import { healthColor } from "../lib/format";
import type { Severity } from "../lib/types";

type SevKey = Severity | "good" | "neutral" | "clean";

/** Per-level glyph — the non-color half of the encoding. Distinct shapes, not
 *  three identical dots in three colors. */
export const SEV_GLYPH: Record<SevKey, string> = {
  critical: "▲",
  suggested: "◆",
  optional: "▪",
  good: "✓",
  clean: "✓",
  neutral: "–",
};

const SEV_CLASS: Record<SevKey, string> = {
  critical: "sv-crit",
  suggested: "sv-sugg",
  optional: "sv-opt",
  good: "sv-good",
  clean: "sv-good",
  neutral: "sv-neutral",
};

export function SeverityBadge({ severity, label }: { severity: SevKey; label?: string }) {
  return (
    <span className={`badge-sev ${SEV_CLASS[severity]}`}>
      <span aria-hidden>{SEV_GLYPH[severity]}</span>
      {label ?? strings.severity[severity]}
    </span>
  );
}

/**
 * Standalone level marker. `label` is required: the glyph is decoration and
 * the word is what actually carries the meaning, visibly or to a reader only.
 */
export function SevDot({
  severity,
  label,
  labels = "sr",
}: {
  severity: SevKey;
  label: string;
  labels?: "visible" | "sr";
}) {
  const color =
    severity === "critical" ? "var(--crit)" :
    severity === "suggested" ? "var(--sugg)" :
    severity === "optional" ? "var(--opt)" :
    severity === "neutral" ? "var(--tx3)" : "var(--good)";
  return (
    <span className="sevdot">
      <span aria-hidden style={{ color }}>{SEV_GLYPH[severity]}</span>
      <span className={labels === "sr" ? "sr-only" : undefined}>{label}</span>
    </span>
  );
}

/**
 * The critical · suggested · optional triple used in tables, cards and report
 * headers. `labels="visible"` spells the words out; `"sr"` keeps the glyph and
 * count visible and the word for readers only, for cells with no room.
 */
export function SevCounts({
  critical,
  suggested,
  optional,
  labels = "sr",
  style,
}: {
  critical: number;
  suggested: number;
  optional: number;
  labels?: "visible" | "sr";
  style?: React.CSSProperties;
}) {
  const levels: Array<[Severity, number]> = [
    ["critical", critical],
    ["suggested", suggested],
    ["optional", optional],
  ];
  return (
    <span className="sevcounts" style={style}>
      {levels.map(([sev, n]) => (
        <span key={sev} className={`sevcount ${n > 0 ? SEV_CLASS[sev] : "zero"}`}>
          <span aria-hidden>{SEV_GLYPH[sev]}</span>
          <span className="mono">{n}</span>
          <span className={labels === "sr" ? "sr-only" : "sevword"}>{strings.severity[sev]}</span>
        </span>
      ))}
    </span>
  );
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
      aria-label={score == null ? strings.kit.notAnalyzed : strings.kit.healthScore(score)}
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

export function HealthBar({ score, band }: { score: number | null; band?: string }) {
  if (score == null) {
    return <span className="mono" style={{ color: "var(--tx3)", fontSize: 12 }}>—</span>;
  }
  const color = healthColor(score);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      {/* The fill length duplicates the number beside it, so it is decoration. */}
      <span className="bar" aria-hidden><div style={{ width: `${score}%`, background: color }} /></span>
      <span className="mono" style={{ color, fontSize: 12.5 }}>{score}</span>
      {band && <span className="sr-only">{band}</span>}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  note,
  action,
  /** Use "h1" when the empty state *is* the screen, so the page keeps a top
   *  heading instead of starting at h3. */
  heading = "h3",
}: {
  icon: string;
  title: string;
  note?: string;
  action?: ReactNode;
  heading?: "h1" | "h3";
}) {
  const Heading = heading;
  return (
    <div className="empty-block">
      <div className="eicon" aria-hidden>{icon}</div>
      <Heading className="etitle">{title}</Heading>
      {note && <p>{note}</p>}
      {action}
    </div>
  );
}

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function Modal({
  title,
  onClose,
  children,
  footer,
  locked = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Cannot be dismissed: no close button, and Escape or a click outside do nothing. */
  locked?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Focus enters the dialog on open and returns to the trigger on close —
  // without this, keyboard focus stays on the page behind the scrim.
  useEffect(() => {
    const restoreTo = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    (dialog?.querySelector<HTMLElement>(FOCUSABLE) ?? dialog)?.focus();
    return () => restoreTo?.focus?.();
  }, []);

  // Escape closes; Tab cycles inside the dialog instead of escaping behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!locked) onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, locked]);

  return (
    <div className="scrim" onClick={locked ? undefined : onClose} role="presentation">
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mhead">
          <h2 id={titleId} className="mtitle">{title}</h2>
          {!locked && <button className="btn ghost" onClick={onClose} aria-label={strings.common.close}>✕</button>}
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

export interface SegOption<T extends string> {
  value: T;
  /** Accessible name. Also the visible text unless `content` replaces it. */
  label: string;
  content?: ReactNode;
  /** Content is a glyph only — keep `label` as the accessible name. */
  iconOnly?: boolean;
  className?: string;
}

/**
 * Single-select control with real radio semantics: one tab stop for the whole
 * group, arrows/Home/End to move between options, `aria-checked` for state.
 * A `role="radiogroup"` full of plain buttons announces "button" with no
 * selected state and needs a Tab per option, which is what this replaces.
 */
export function SegRadio<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "seg",
  orientation = "horizontal",
  style,
}: {
  label: string;
  value: T;
  options: Array<SegOption<T>>;
  onChange: (value: T) => void;
  className?: string;
  orientation?: "horizontal" | "vertical";
  style?: React.CSSProperties;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const found = options.findIndex((o) => o.value === value);
  const index = found === -1 ? 0 : found;

  const select = (next: number) => {
    const i = (next + options.length) % options.length;
    onChange(options[i].value);
    refs.current[i]?.focus();
  };

  return (
    <div
      className={className}
      role="radiogroup"
      aria-label={label}
      aria-orientation={orientation}
      style={style}
      onKeyDown={(e) => {
        const forward = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
        const back = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
        if (e.key === forward) select(index + 1);
        else if (e.key === back) select(index - 1);
        else if (e.key === "Home") select(0);
        else if (e.key === "End") select(options.length - 1);
        else return;
        e.preventDefault();
      }}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.iconOnly ? o.label : undefined}
            tabIndex={i === index ? 0 : -1}
            className={`${o.className ?? ""} ${on ? "on" : ""}`.trim()}
            onClick={() => onChange(o.value)}
          >
            {o.content ?? o.label}
          </button>
        );
      })}
    </div>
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
              aria-label={strings.kit.step(i + 1, steps[i], done[i])}
              aria-current={i === current ? "step" : undefined}
            >
              {done[i] && i !== current ? "✓" : i + 1}
            </button>
            {i < steps.length - 1 && <span className={`stepline ${done[i] ? "done" : ""}`} aria-hidden />}
          </span>
        ))}
      </div>
      <div
        className="mono"
        style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--tx3)", margin: "6px 2px 0" }}
        aria-hidden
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
  label,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  label?: string;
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
      {/* Clicking the padding focuses the field; the field itself is the only
          focusable thing here, so the wrapper is presentational. */}
      <div className="taginput" onClick={() => inputRef.current?.focus()} role="presentation">
        {tags.map((t) => (
          <span key={t} className="tag">
            {t}
            <button type="button" aria-label={strings.common.remove(t)} onClick={() => onChange(tags.filter((x) => x !== t))}>✕</button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={draft}
          aria-label={label ?? placeholder ?? strings.common.add}
          placeholder={placeholder ?? strings.common.addPlaceholder}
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
