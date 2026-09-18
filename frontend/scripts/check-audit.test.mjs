// The audit gate is the one check whose failure mode is silence, so its policy
// is tested directly rather than through a real `npm audit` (which reports
// whatever today's registry says and would make this suite time-dependent).
import { describe, expect, it } from "vitest";
import { collectAdvisories, evaluate, readAllowlist } from "./check-audit.mjs";

const TODAY = new Date("2026-09-12T12:00:00Z");

function report(...advisories) {
  const vulnerabilities = {};
  for (const adv of advisories) {
    vulnerabilities[adv.package] = {
      name: adv.package,
      severity: adv.severity,
      fixAvailable: adv.fixAvailable ?? false,
      via: [
        {
          source: 1234,
          name: adv.package,
          title: adv.title ?? "something bad",
          url: `https://github.com/advisories/${adv.id}`,
          severity: adv.severity,
        },
      ],
    };
  }
  return { auditReportVersion: 2, vulnerabilities };
}

const HIGH = { id: "GHSA-aaaa-bbbb-cccc", package: "left-pad", severity: "high" };

describe("collectAdvisories", () => {
  it("keys advisories by GHSA id and skips transitive string `via` pointers", () => {
    const raw = report(HIGH);
    raw.vulnerabilities["downstream"] = { name: "downstream", severity: "high", via: ["left-pad"] };
    const found = collectAdvisories(raw);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: HIGH.id, package: "left-pad", severity: "high" });
  });

  it("refuses a report format it does not understand", () => {
    expect(() => collectAdvisories({ auditReportVersion: 1 })).toThrow(/unsupported audit report/);
  });
});

describe("readAllowlist", () => {
  it("requires a reason and a YYYY-MM-DD expiry", () => {
    const { errors } = readAllowlist(
      { allow: [{ id: "GHSA-1", expires: "2026-12-01" }, { id: "GHSA-2", reason: "ok" }] },
      TODAY,
    );
    expect(errors).toEqual([
      expect.stringContaining("GHSA-1: allowlist entry has no reason"),
      expect.stringContaining('GHSA-2: allowlist entry needs "expires"'),
    ]);
  });

  it("treats an entry as live through the end of its expiry day", () => {
    const { entries, errors } = readAllowlist(
      { allow: [{ id: "GHSA-1", reason: "r", expires: "2026-09-12" }] },
      TODAY,
    );
    expect(errors).toEqual([]);
    expect(entries.has("GHSA-1")).toBe(true);
  });
});

describe("evaluate", () => {
  it("blocks an unaccepted high advisory", () => {
    const { blocking, accepted } = evaluate(report(HIGH), { allow: [] }, TODAY);
    expect(accepted).toEqual([]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0].id).toBe(HIGH.id);
  });

  it("ignores anything below the high threshold", () => {
    const moderate = { id: "GHSA-dddd-eeee-ffff", package: "semver", severity: "moderate" };
    const { blocking } = evaluate(report(moderate), { allow: [] }, TODAY);
    expect(blocking).toEqual([]);
  });

  it("accepts an advisory listed with a live expiry", () => {
    const allow = { allow: [{ id: HIGH.id, package: "left-pad", reason: "dev-only", expires: "2026-12-01" }] };
    const { blocking, accepted } = evaluate(report(HIGH), allow, TODAY);
    expect(blocking).toEqual([]);
    expect(accepted[0].allow.reason).toBe("dev-only");
  });

  it("blocks again once the entry expires, and says so", () => {
    const allow = { allow: [{ id: HIGH.id, reason: "dev-only", expires: "2026-08-01" }] };
    const { blocking, errors } = evaluate(report(HIGH), allow, TODAY);
    expect(errors[0]).toMatch(/expired on 2026-08-01/);
    expect(blocking).toHaveLength(1);
  });

  it("reports an allowlist entry that no longer matches anything", () => {
    const allow = { allow: [{ id: "GHSA-stale", reason: "fixed upstream", expires: "2026-12-01" }] };
    const { unused, blocking } = evaluate(report(), allow, TODAY);
    expect(unused).toEqual(["GHSA-stale"]);
    expect(blocking).toEqual([]);
  });
});
