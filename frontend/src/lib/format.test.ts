import { describe, expect, it } from "vitest";
import { clock, elapsed, runSeconds } from "./format";

const base = { started_at: 1_000, paused_secs: 0, paused_since: null, ended_at: null };

describe("run clock", () => {
  it("counts wall time while running", () => {
    expect(runSeconds(base, 1_125)).toBe(125);
    expect(elapsed(base, 1_125)).toBe("2:05");
  });

  it("stands still while paused, however long the pause lasts", () => {
    const paused = { ...base, paused_since: 1_100 };
    expect(runSeconds(paused, 1_100)).toBe(100);
    expect(runSeconds(paused, 1_160)).toBe(100);
    expect(runSeconds(paused, 9_999)).toBe(100);
  });

  it("leaves out earlier pauses once the run resumed", () => {
    // 100 s of work, 60 s paused, 25 s more work.
    const resumed = { ...base, paused_secs: 60 };
    expect(runSeconds(resumed, 1_185)).toBe(125);
  });

  it("combines a closed pause with an open one", () => {
    const run = { ...base, paused_secs: 30, paused_since: 1_200 };
    expect(runSeconds(run, 5_000)).toBe(170);
  });

  it("stops at the end of a finished run", () => {
    const done = { ...base, paused_secs: 10, ended_at: 1_300 };
    expect(runSeconds(done, 1_300)).toBe(290);
    expect(runSeconds(done, 99_999)).toBe(290);
  });

  it("never goes negative", () => {
    expect(runSeconds({ ...base, paused_secs: 500 }, 1_010)).toBe(0);
    expect(runSeconds(base, 900)).toBe(0);
  });

  it("formats minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(61)).toBe("1:01");
    expect(clock(3_725)).toBe("62:05");
  });
});
