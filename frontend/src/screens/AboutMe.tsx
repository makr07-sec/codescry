// About Me profile (spec §5.7, design §10): six autosaving steps, non-linear
// stepper, completeness ring, Generate gate (skills + ≥1 domain).

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SegRadio, Shimmer, Stepper, TagInput } from "../components/ui";
import { en } from "../i18n/en";
import { ipc } from "../lib/ipc";
import type { Profile, SkillEntry } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.aboutMe;

const SUGGESTIONS = {
  skills: ["TypeScript", "Python", "React", "Rust", "Go", "SQL", "Docker", "C#"],
  interests: ["home automation", "music production", "self-hosting", "game dev", "data viz", "electronics"],
  tools: ["Raspberry Pi", "Home server", "3D printer", "NAS", "Arduino", "Steam Deck", "Home Assistant", "GPU"],
  goals: ["Learn a new stack", "Automate chores", "Build a portfolio piece", "Sharpen fundamentals", "Scratch an itch"],
  domains: ["Productivity", "Automation", "Music", "Crypto", "Home lab", "Health", "Gamedev", "Finance"],
};

const emptyProfile: Profile = {
  skills: [], interests: [], tools_hardware: [], goals: [], goals_freeform: "",
  time_per_week: 5, domains: [], completeness: 0, updated_at: 0, last_step: 0,
};

export function AboutMe() {
  const { model, toast, webPreview } = useApp();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [step, setStep] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    ipc.getProfile()
      .then((p) => {
        setProfile({ ...emptyProfile, ...p });
        setStep(Math.min(p.last_step ?? 0, 5));
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  // Per-field autosave, debounced (spec: every change autosaves).
  const update = useCallback((patch: Partial<Profile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(async () => {
        setSaving(true);
        try {
          const saved = await ipc.saveProfile(next);
          setProfile((cur) => ({ ...cur, completeness: saved.completeness }));
        } catch {
          // web preview — nothing persists, UI stays usable
        } finally {
          setSaving(false);
        }
      }, 500);
      return next;
    });
  }, []);

  const jump = (i: number) => {
    setStep(i);
    update({ last_step: i });
  };

  const stepsDone = [
    profile.skills.length > 0,
    profile.interests.length > 0,
    profile.tools_hardware.length > 0,
    profile.goals.length > 0 || profile.goals_freeform.length > 0,
    profile.time_per_week > 0,
    profile.domains.length > 0,
  ];
  const canGenerate = profile.skills.length > 0 && profile.domains.length > 0 && model?.state === "ready";

  const generate = async () => {
    setGenerating(true);
    try {
      const ideas = await ipc.generateIdeas(true);
      sessionStorage.setItem("codescry.ideas", JSON.stringify(ideas));
      navigate("/ideas");
    } catch (e) {
      toast({ kind: "err", text: String(e), sticky: true });
    } finally {
      setGenerating(false);
    }
  };

  if (!loaded) return <Shimmer height={80} style={{ borderRadius: 12 }} />;

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">{t.sub}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--good)" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: saving ? "var(--sugg)" : "var(--good)" }} aria-hidden />
            {saving ? "Saving…" : t.saved}
          </span>
          <div
            className="ring"
            role="img"
            aria-label={`profile ${profile.completeness}% complete`}
            style={{ width: 44, height: 44, background: `conic-gradient(var(--accent) 0 ${profile.completeness}%, var(--line) ${profile.completeness}% 100%)` }}
          >
            <div className="inner" style={{ width: 34, height: 34, fontSize: 10 }}>{profile.completeness}%</div>
          </div>
        </div>
      </div>

      {webPreview && <div className="banner warn" style={{ fontSize: 12.5 }}>{en.onboarding.webPreview}</div>}

      <Stepper steps={t.steps} current={step} done={stepsDone} onJump={jump} />

      <div className="card" style={{ padding: 24, marginTop: 20 }}>
        <div className="lab" style={{ color: "var(--accent)" }}>Part {step + 1} of 6</div>
        {/* h2 under the screen's h1 — h3 here skipped a level. */}
        <h2 style={{ fontSize: 19, margin: "8px 0 6px", fontWeight: 600 }}>{t.stepTitles[step]}</h2>
        <p style={{ color: "var(--tx2)", fontSize: 13, marginTop: 0 }}>{t.stepNotes[step]}</p>

        {step === 0 && (
          <div style={{ marginTop: 14 }}>
            <label className="flab">Skills</label>
            <TagInput
              tags={profile.skills.map((s) => s.name)}
              suggestions={SUGGESTIONS.skills}
              onChange={(names) =>
                update({
                  skills: names.map(
                    (name): SkillEntry =>
                      profile.skills.find((s) => s.name === name) ?? { name, proficiency: "comfortable" },
                  ),
                })
              }
            />
            {profile.skills.length > 0 && (
              <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
                {profile.skills.map((s) => (
                  <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5 }}>
                    <span className="mono" style={{ width: 140, overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</span>
                    {/* One group per skill, so each needs the skill in its
                        name — three groups all called "Proficiency" would be
                        indistinguishable out of context. */}
                    <SegRadio
                      label={`${s.name} proficiency`}
                      value={s.proficiency}
                      onChange={(proficiency) =>
                        update({
                          skills: profile.skills.map((x) =>
                            x.name === s.name ? { ...x, proficiency: proficiency as SkillEntry["proficiency"] } : x,
                          ),
                        })
                      }
                      options={t.proficiency.map((lvl) => ({ value: lvl, label: lvl }))}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div style={{ marginTop: 14 }}>
            <label className="flab">Interests</label>
            <TagInput tags={profile.interests} suggestions={SUGGESTIONS.interests} onChange={(interests) => update({ interests })} />
          </div>
        )}

        {step === 2 && (
          <div style={{ marginTop: 14 }}>
            <label className="flab">Tools & hardware</label>
            <TagInput tags={profile.tools_hardware} suggestions={SUGGESTIONS.tools} onChange={(tools_hardware) => update({ tools_hardware })} />
          </div>
        )}

        {step === 3 && (
          <div style={{ marginTop: 14 }}>
            <label className="flab">Goals</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {SUGGESTIONS.goals.map((g) => {
                const on = profile.goals.includes(g);
                return (
                  <button key={g} className={`fchip ${on ? "on" : ""}`}
                    onClick={() => update({ goals: on ? profile.goals.filter((x) => x !== g) : [...profile.goals, g] })}>
                    {g}
                  </button>
                );
              })}
            </div>
            <label className="flab" style={{ marginTop: 14 }}>In your own words (optional)</label>
            <input
              className="tinput"
              value={profile.goals_freeform}
              placeholder="e.g. finally learn embedded Rust on real hardware"
              onChange={(e) => update({ goals_freeform: e.target.value })}
            />
          </div>
        )}

        {step === 4 && (
          <div style={{ marginTop: 20 }}>
            <label className="flab" htmlFor="tpw">{t.hoursPerWeek(profile.time_per_week)}</label>
            <input
              id="tpw"
              type="range"
              min={1}
              max={20}
              value={profile.time_per_week}
              onChange={(e) => update({ time_per_week: Number(e.target.value) })}
            />
            <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--tx3)" }}>
              <span>1</span><span>10</span><span>20+</span>
            </div>
          </div>
        )}

        {step === 5 && (
          <div style={{ marginTop: 14 }}>
            <label className="flab">Domains</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {SUGGESTIONS.domains.map((d) => {
                const on = profile.domains.includes(d);
                return (
                  <button key={d} className={`fchip ${on ? "on" : ""}`}
                    onClick={() => update({ domains: on ? profile.domains.filter((x) => x !== d) : [...profile.domains, d] })}>
                    {d}
                  </button>
                );
              })}
            </div>
            {generating && (
              <div style={{ marginTop: 18 }}>
                <Shimmer />
                <div style={{ fontSize: 12.5, color: "var(--tx2)", marginTop: 8 }}>{t.generating}</div>
              </div>
            )}
            {!canGenerate && model?.state !== "ready" && (
              <div className="banner warn" style={{ marginTop: 16, fontSize: 12.5 }}>
                Can't generate yet — finish model setup in <button className="flink" style={{ color: "var(--accent)" }} onClick={() => navigate("/settings")}>Settings</button>. Your profile is saved.
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18 }}>
        <button className="btn sec" disabled={step === 0} onClick={() => jump(step - 1)}>{t.back}</button>
        {step < 5 ? (
          <button className="btn pri" onClick={() => jump(step + 1)}>{t.saveContinue}</button>
        ) : (
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {!canGenerate && model?.state === "ready" && (
              <span style={{ fontSize: 12, color: "var(--tx3)" }}>{t.generateHint}</span>
            )}
            <button className="btn pri" disabled={!canGenerate || generating} onClick={generate}>
              ✦ {t.generate}
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
