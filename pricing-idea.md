# Codescry — Pricing Idea

> **Superseded on the licence (2026-11-27):** Codescry is no longer MIT. The owner chose the
> PolyForm Noncommercial License 1.0.0 plus a paid commercial licence (see README,
> "Commercial licence"). The MIT assumptions below are history.

**Status:** proposal, v2. Written 2026-09-03 against `main`.
**Constraint it must respect:** MIT, one binary, no account, no telemetry, no license key
(`landing.html` §get, footer "© 2026 · MIT-licensed core").

> v1 of this doc proposed open-core: sell a signed build to individuals, sell rubric packs, then a
> CLI. Stress-testing it broke three of those conclusions. The corrections are marked **[reversed
> from v1]** where they appear. Read §1 first — it is the reason the rest looks nothing like a
> normal pricing table.

---

## 0. The thesis

**Free for humans. Paid for organizations. And what an organization buys is the warranty that MIT
explicitly refuses to give.**

Three independent lines of reasoning converge on this — the value curve (§1), the piracy math (§5),
and the EU Cyber Resilience Act (§9). When three unrelated arguments land on the same answer, that's
the answer.

Concretely:

| Who | Price | What they get |
| --- | --- | --- |
| Every individual | **€0** | The entire app. Signed, notarized, auto-updating, every rubric pack. No tiers, no key, no nag, no cap. |
| Anyone who wants to | tip jar | GitHub Sponsors; a suggested amount scaled to portfolio size, shown **once**. |
| A company using it at work | **€490–2,900/yr** | *Commercial Use License*: warranty, named security contact, 90-day patch commitment, SBOM + CRA technical file, a vendor name for their risk register, email support. **Contains zero extra software.** Specified in §16. |
| A company that wants its own standard encoded | **€1,500–5,000** | Bespoke rubric pack authored to their internal engineering standard. |
| A team that wants it in CI | later, **~€3,900/yr** self-hosted | `codescry-ci` + a self-hosted scorecard server. Separate repo, non-MIT. Build only after three paying orgs exist. |
| Parallel, non-customer | **€5k–50k** | NLnet / Sovereign Tech Fund style grants — the one funding path where being free and MIT is an *asset*. |

The revenue lines that require the most new code are last on purpose.

---

## 1. The structural problem nobody's pricing table survives

Codescry's value is **front-loaded and low-frequency.**

Install → first scan of 34 repos → the heatmap comes back mostly red, average health 41 → *that
moment is where ~80% of the product's lifetime value is delivered.* Then the user fixes two things
and doesn't open it again for five months. Next scan is a small delta.

Every pricing model has to be checked against that curve, and most die on it:

- **Subscription for the app** — dies. Two sessions a year cannot justify a recurring charge, and
  the user will notice within one billing cycle.
- **One-time license** — survives the frequency test, but the ceiling is *(niche audience) × (1%
  honor-system conversion) × (€29)*. That's a tip jar with paperwork.
- **Usage metering** — impossible, and forbidden. No telemetry.

Only two honest fixes exist:

**(a) Change the frequency.** Make it a monitor rather than a scanner: watch mode (FUT1), a weekly
local digest, auto-audit on newly detected project, CI on every push. Frequency goes from ~2/yr to
~50/yr and recurring pricing becomes legitimate. But — see §3 — a solo dev's 30 side projects have
no CI *by definition* (that is literally one of Codescry's own findings), so this fix only reaches
teams, and reaching teams means a different product.

**(b) Sell into the front-loaded moment instead of the download.** The willingness-to-pay spike is
20 minutes after install, when the heatmap turns red — not at the download button, where v1 put the
paywall. See §6; this is the single highest-leverage mechanic in the document and it costs about 20
lines of code.

---

## 2. The buyer's real alternative

v1 anchored prices against developer tools (Dash, TablePlus, Sublime). Wrong comparison set. Two
substitutes actually matter.

**Substitute 1 — the LLM they already pay for.** `repomix . | claude`, for $20/mo they've already
spent. That covers a good chunk of the missing-pieces axis for free. What survives the comparison:

| Codescry does | A chat window doesn't |
| --- | --- |
| 34 repos in one sweep | batches |
| fingerprints, resolve / snooze / **reopened** across scans | remember |
| deterministic 15/5/1 scoring, comparable across projects | score consistently |
| zero marginal token cost on a full portfolio sweep | come free at that volume |

So the defensible core is **batch + persistent state + deterministic scoring** — *not* "an LLM reads
your code." Which means the sellable layer is the state layer, and specifically the parts one laptop
can't provide.

**Substitute 2 — the category that already sells this to enterprises.** Backstage scorecards, Cortex,
OpsLevel: "service maturity scorecards," sold per service/team at enterprise prices. v1 missed this
entirely and it is the most important competitive fact in the document, because it **validates that
organizations already pay real money for exactly Codescry's output.** Their weakness is setup: a
service catalog, YAML per repo, a platform team to run it. Codescry's pitch against them is one
sentence — *point it at a folder, get the scorecard, run nothing.*

Positioning follows: **not** "SonarQube but local" (that comparison is lost — Sonar is deeper at code
level). **Not** a Renovate/Dependabot competitor either; be honest that axis 3 is weaker than free
Renovate and don't sell it. The line is: **a zero-setup, local-first Cortex for people who will never
stand up Backstage.**

---

## 3. Why "just ship a CLI and sell seats" is a different company

`codescry-ci` sounds like packaging. It isn't:

- Detection model breaks. Spec E1 is "top-level subfolders of a local folder." A team has 200 repos
  on a forge, not 30 directories on one laptop. Per-repo, in-pipeline is a different data model.
- The privacy pitch weakens where it's easiest to sell. On GitHub-hosted CI the code is already on
  someone else's server, so "nothing leaves your machine" buys nothing. It stays strong **only** for
  self-hosted GitLab / on-prem / air-gapped shops.
- Inference in CI. No GPU on a hosted runner; a 4B model on CPU is feasible but slow, so realistically
  self-hosted runners — which again points at on-prem shops.

That's not a reason to drop it. It's a reason to sequence it last and scope it right: **self-hosted
scorecards for regulated, on-prem engineering orgs.** Narrower market, much higher price, and it is
precisely where Cortex/OpsLevel *can't* easily follow (they're SaaS).

Note the accident in the repo: `backend/` is a FastAPI scaffold that `CLAUDE.md` correctly forbids
wiring into the product. That prohibition should stand for the free app — and that scaffold is the
shape of the paid self-hosted server, in a separate repo, under a separate license.

---

## 4. What can be sold, ranked by whether it survives a fork

MIT means every line here is free by construction, forever, retroactively — and any check you add can
be removed and recompiled. So rank the surfaces by *piracy resistance*, not by how nice they'd be:

| Rank | Surface | Why it survives | v1 got it |
| --- | --- | --- | --- |
| 1 | **Relationship** — warranty, support, bespoke packs, private rubrics | Cannot be copied. Works at N=1 customer. Needs no new code. | buried in §10 |
| 2 | **Coordination** — team seats, shared/self-hosted state, CI gates | Copying the binary doesn't give you your colleagues | roughly right |
| 3 | **Identity** — signed builds, the trademark, the official channel | Cert is bound to a legal person; MIT grants **no** trademark rights | right, mispriced |
| 4 | **Recency** — new packs as they ship | A mirror is always stale | not considered |
| 5 | **Files** — generic rubric packs, tuned adapters | Small text files. Mirrored within a week of the first sale. | **v1's tier 2. Wrong.** |

v1 built its second-biggest tier on the *least* defensible surface. Corrected in §5.

---

## 5. Three reversals from v1

**[reversed from v1] Generic rubric packs should be free, not €19.**
They're small text files. First sale → mirrored on GitHub within a week → any fork bundles them →
the Ed25519 check is worthless the moment a forker compiles with their own public key. Real piracy
rate for anything popular is ~100%, not the 30–50% v1 claimed. And the anti-piracy property was never
the signature — it's **specificity**: a pack authored for one company's internal standard has an
audience of one and cannot leak usefully. So: *generic packs are marketing* (they make Codescry
visibly better than a chat window and drive every other tier), *bespoke packs are the product.*

**[reversed from v1] The signed build should be free.**
Selling a compiled binary to an audience defined by its ability to compile is the weakest possible
value prop — Krita and Ardour sell binaries to artists, who can't build. Devs can, and a five-line
GitHub Action in the README obviates the whole tier. Signing costs the same whether one person or
fifty thousand download it, so charging for it taxes adoption to raise hobby money. Give it away.
What *is* sellable from signing is the other half — **provenance for an organization**: a named legal
entity, a checksum chain, an SBOM, a security contact. That's not a consumer tier; it's the bottom
rung of the commercial one.

**[reversed from v1] Stop trying to charge individuals at all.**
Follow the previous two corrections and there is nothing left on the individual side that isn't
(a) pirateable in a week, (b) a tax on adoption for hobby money, or (c) a breach of the brand. The
correct individual price is **€0 with a visible tip jar**, and no engineering effort should ever be
spent on it. This is not defeatism — see §8; the free tier is what makes the commercial tier
sellable at all.

---

## 6. The one mechanic that matters

Maximum willingness-to-pay is ~20 minutes after install, at the red heatmap. But at that moment the
user already has the whole app for free, so "buy" is the wrong ask.

**The right ask is: export this.**

The export already exists (`exportReport`, `exportPriorityList`, `.md`/`.json`). An engineering
manager who ran Codescry against the team's checkout and found 14 repos with no CI and 40 criticals
*needs to show someone*. So:

- After a scan whose portfolio-level criticals exceed a threshold, surface **one** non-modal line in
  the Portfolio view: *"Export this as a team report."* Dismissible forever. Never repeated. No nag.
- Every exported `.md`/`.json` carries a short, plain footer: what generated it, the MIT/free status,
  and one line — *"Using this at work? There's a commercial license with support and a warranty:
  codescry.app/commercial."*

The artifact travels through the organization; the pitch rides along inside a document the *user*
chose to send. Zero telemetry, zero nagging, zero accounts. It converts a solo-dev download into a
B2B lead, which is the exact bridge this whole plan needs — and it's the cheapest thing in the doc
to build.

---

## 7. Enforcement, and the honest version of it

- **No phone-home. Ever.** No activation, no seat check, no expiry, no analytics in the app.
- **The app never asks who you are.** No key field, no login. The §get promise stays literally true,
  because with a free app and a paper commercial license *there is nothing to enforce in software.*
- **The Commercial Use License is a document, not a mechanism.** It is bought by companies whose
  legal and procurement processes make compliance the default. Companies pay for licenses they
  aren't technically forced to pay for, all the time — because the alternative is an unlicensed
  dependency in an audit. That's the entire enforcement model, and it's the honest one.
- **Anti-fork protection is the trademark, not code.** See §9.1.
- Bespoke packs need no protection: they're worthless to anyone but their commissioner.

---

## 8. Why free-for-humans is a *revenue* decision, not charity

The commercial tier is only sellable if adoption is wide, because:

1. Commercial deals start as *"an engineer here already uses this"*. Bottom-up B2B needs a big,
   frictionless bottom. Every euro charged to an individual shrinks the funnel that feeds the only
   tier that pays.
2. The free tier is the credibility. "10k developers run this, MIT, audit the source" is the entire
   reason a security-conscious org will consider a one-person vendor.
3. Zero marginal inference cost (the user's own hardware) means a free user costs bandwidth and
   nothing else — with one exception, below.

**The real marginal cost is support, not money.** A local-first app running an arbitrary local model
on arbitrary hardware has a huge support surface: Ollama missing, model OOM, GPU drivers, a 90-minute
scan on a ThinkPad, weird repo layouts. For a solo maintainer that, not hosting, is the binding
constraint. So the free/paid line should also **route support**: free = GitHub issues, community,
best-effort. Paid = a mailbox with a response commitment. State it plainly on the commercial page;
it's half of what the license buys.

---

## 9. Legal and operational reality

### 9.1 Trademark first — it's what makes any of this enforceable

MIT grants no rights to the name or logo. Without a registered wordmark, a fork ships as "Codescry"
with the bespoke packs bundled and there is no remedy. DPMA (DE) ≈ €290 for three classes; EUIPO
≈ €850 for one class + €50 for a second — classes 9 and 42. Then add `TRADEMARK.md`: *MIT covers the
code, not the name or the logo; forks are welcome and must rename.* This one file converts "the
official build" from a wish into a rule, and it costs less than a weekend.

### 9.2 The EU Cyber Resilience Act cuts both ways — and it is an argument for this plan

CRA is in force; reporting obligations land **Sept 2026**, main obligations **Dec 2027**. Open-source
development is largely exempt — *until there's commercial activity*. Charging for Codescry plausibly
moves you from "open-source developer/steward" to **manufacturer**, which brings a support period
with security updates, vulnerability reporting, technical documentation and CE marking.

Read that against §5's third reversal: **the first €29 from an individual may attach obligations that
€29 does not fund.** Whereas a €490–1,900/yr commercial license is priced to *carry* that burden —
and orgs will increasingly need supplier attestations and SBOMs anyway, so the same work you're
forced to do becomes part of what you sell. This is the third independent argument landing on
free-for-humans / paid-for-orgs. **Get actual legal advice before the first invoice; this is a
flag, not a legal opinion.**

### 9.3 The rest

- **CLA/DCO before the first outside PR.** `CONTRIBUTING.md` has neither. Inbound MIT contributions
  are fine for an MIT core but poison anything you later license differently. Safe policy: core stays
  MIT with DCO sign-off; paid modules live in separate repos taking no outside contributions.
- **The 🔴 legal gaps in `features.md` (items 1–5)** — privacy policy as a document, EULA/Terms,
  Impressum (§5 TMG / DSG), NOTICE attribution. Non-optional before money moves.
- **Signing** (`features.md` item 13): Apple Developer $99/yr; Windows via Azure Trusted Signing
  ≈ $10/mo, far cheaper than a €300+/yr EV token (check the current individual-vs-org validation
  requirements before budgeting). Now a *free-tier* cost, justified by §8.
- **Merchant of record** (Lemon Squeezy / Paddle / Polar) for any self-serve sale; direct invoicing
  for commercial licenses. §19 UStG Kleinunternehmer covers you to €25k prior-year turnover.
- **Model licensing for anything sold.** An adapter inherits its base model's terms; `gemma3` carries
  the Gemma Terms' propagating use policy, Llama adds a naming clause. Train sold adapters on an
  **Apache-2.0 base** (Qwen2.5-Coder, Mistral). Keep `gemma3:4b` as the free default — fine there.
- **Mac App Store is likely a dead end**: the sandbox will not comfortably allow arbitrary folder
  scanning plus talking to a local Ollama server on `127.0.0.1`. Ship a direct DMG; consider Setapp
  (sandbox-free). Microsoft Store (12%) is worth it for the free build's reach.

---

## 10. Measuring without breaking the promise

The app has no telemetry and never will. **The landing page is not the app.** A self-hosted,
cookieless Plausible instance on `codescry.app` is on-brand and gives the entire funnel:
visits → downloads → clicks on `/commercial`. That single distinction — *measure the web, never the
binary* — resolves the "how do we know anything" problem v1 hand-waved, and it's worth saying out
loud on the privacy page so nobody thinks it's a contradiction.

---

## 11. The 90-day test, before building anything

Total build cost: one static page and a footer string.

1. Ship `codescry.app/commercial` — the license tiers, what's included (warranty, security contact,
   patch window, SBOM, support mailbox), a "request an invoice" mailto. No product changes.
2. Add the export footer from §6.
3. Add `TRADEMARK.md`, GitHub Sponsors, and the one-time suggested-amount screen.
4. Close the 🔴 legal gaps and ship signing — needed for the free tier regardless.

**Kill criteria, at day 90:**

- **≥5 qualified inbound org conversations** → the thesis holds. Build toward §3, sell licenses now.
- **1–4** → real but thin. Stay on licenses + bespoke packs; do not build `codescry-ci`.
- **0** → the org thesis is wrong too. Go to §13 and stop spending time on pricing.

---

## 12. Revenue math, three scenarios

Assume a good but not miraculous launch: ~20k landing visits over six months, ~8% download.

**Individual monetization (tip jar only, per §5):** €0–200/mo. Design it to cost zero effort. It pays
the certificates and the domain. That is the entire ambition and it should not be exceeded.

**Commercial licenses:** 8 orgs × €490 = **€3,900/yr**, growing with adoption; 2 mid-size at €1,900
adds **€3,800**. Realistic year-one range **€4k–10k**, and every deal costs an email thread, not a
sprint.

**Bespoke packs + audits:** €1,500–5,000 per engagement, 4–8 a year once the funnel exists =
**€6k–40k**. Highest margin, and each engagement produces a reusable rubric plus the field knowledge
you'd otherwise have to guess at when specifying `codescry-ci`. **This is both the first revenue and
the research method for the team product** — you cannot design a CI scorecard from a laptop; you
design it from three customers' actual pipelines.

**Team/CI (year two, only if §11 clears):** 6 orgs × €3,900 self-hosted = **€23k/yr** recurring.

The shape: consulting and licenses fund the year; the recurring product is a year-two decision made
with real customers instead of assumptions. Note that v1's plan — €1.2–3k of consumer sales funding
ten months of solo CLI development — was not a plan.

---

## 13. Steelmanning "nothing to price"

The opening instinct was *"Free, MIT, one binary, no license key — nothing to price."* That may
simply be right, and it deserves a fair hearing rather than a footnote.

Against monetizing at all:

- Expected consumer revenue is a rounding error (§12) against 100+ hours of legal, billing, support
  and pricing-page work.
- The first euro may trigger CRA manufacturer obligations (§9.2).
- Some brand cost is unavoidable; "MIT-licensed core" plus a commercial page invites the open-core
  suspicion even when the free tier is genuinely complete.

For staying free, and monetizing sideways:

- **Career capital.** For a solo developer, a polished MIT tool with real users is plausibly worth
  more in salary, consulting rate, or a job than every tier in this document combined. That's not a
  consolation prize; it's often the dominant strategy, and it should be chosen deliberately rather
  than by default.
- **Grants.** NLnet / NGI Zero and Sovereign Tech Fund style programmes fund exactly this profile —
  privacy-preserving, local-first, open-source, EU-relevant — at €5k–50k. It is the **only** funding
  path where being free and MIT is an asset rather than an obstacle. Cost: one application.
- **Underwriting.** A local-first flagship desktop app is a showcase for adjacent vendors (Ollama,
  Tauri, DevEx tooling). A sponsorship or a "built with" arrangement costs one cold email.
- **Corpus licensing.** The calibrated rubrics have value to other tool vendors, B2B2C. Small, but
  real, and it doesn't touch end users.

**Decision rule.** Pick the goal first; the pricing follows mechanically:

| If the goal is… | Then |
| --- | --- |
| **Income now** | §0 ladder, starting at bespoke packs and commercial licenses. Skip every consumer tier. |
| **A company** | Same, but treat it as customer discovery for the on-prem team product in §3. Expect 12–18 months. |
| **Reputation / career / reach** | Charge nothing. Ship signing, apply for a grant, publish `features.md` as a public page, and spend the saved 100 hours on the product. |

Choosing the third is a legitimate answer to "how do I price this," not an evasion of it.

---

## 14. Free side-assets already in the repo

- **`features.md` is a marketing asset.** A 37 KB, honestly-graded production-readiness checklist —
  including the `🚫 N/A by design` rows — is exactly what this audience shares. Publish it as a free
  page on `codescry.app`. It is the best possible demonstration of what the rubrics know, and it's
  already written.
- **Exports are the sales channel** (§6) — already built, needs a footer.
- **A local, self-signed portfolio-health badge** for a GitHub profile README. Unverifiable, and that
  is fine; it's free distribution. Never build a verification service for it — that's the one feature
  that would require a server and break the promise.

---

## 15. The landing copy

Current §get: *"One binary. No installer account, no license key. Free, with an open local model."*

Keep it. **Do not put a price near the download.** Add one line to the footer instead:

> Free and MIT for everyone, forever — signed builds included. **Using it at work?** A commercial
> licence adds a warranty, a security contact and support:
> [codescry.app/commercial](https://www.codescry.app/commercial). Nothing phones home either way.

Three properties worth noting: the free promise is *strengthened* rather than qualified; the ask is
placed where a company-adjacent reader is, not in the download path; and it is the same sentence as
the export footer in §6, so the pitch is consistent wherever it's encountered.

---

## 16. The commercial licence, specified

§11 says the whole 90-day test is one static page. This is what has to be on it. Note that every
line is an *obligation you take on*, not a feature you build — keep the list short enough that you
can actually honour it alone.

### What the licence promises

| Clause | The promise | Why they want it |
| --- | --- | --- |
| **Warranty** | The software performs materially as documented for the licence term. Sole remedy: fix, or refund of fees paid. | MIT says **"AS IS, WITHOUT WARRANTY OF ANY KIND"** — in capitals. That sentence is the hole the product plugs. |
| **Security response** | Named contact, published disclosure policy, patch for high/critical within 90 days, advisories to licensees first. | Feeds their vulnerability-management process. |
| **Supply chain** | CycloneDX SBOM per release, signed + notarised builds, published checksums, CRA technical documentation on request. | Increasingly a hard procurement gate, not a nice-to-have. |
| **Support** | Email, first response within 2 business days, best-effort resolution. | The thing they actually use. |
| **Liability** | Capped at fees paid in the preceding 12 months. No consequential damages. | Makes the deal insurable and signable by a one-person vendor. |
| **Compliance letter** | A signed statement that this organisation is licensed for commercial use. | Goes in the register; closes the "unlicensed dependency" audit finding. |

Deliberately **not** offered: uncapped IP indemnity (existential risk for a solo vendor at this
price), 24/7 SLA, source escrow (the source is already public — say so; it's a stronger answer).

### Price bands

| Developers in the org | Per year |
| --- | --- |
| ≤ 25 | **€490** |
| 26 – 100 | **€1,200** |
| 101 – 500 | **€2,900** |
| > 500 | quote |

Self-declared headcount. **No audit clause** — it kills small deals, and you couldn't enforce it
anyway.

The €490 entry point is not arbitrary: it's set to land under the threshold where a manager can put
something on a card or a team budget without triggering procurement and vendor onboarding. Bottom-up
B2B lives or dies on that line. Above roughly €1,000 you enter formal vendor review — which is
exactly why the SBOM/security/CRA package is in the licence: at that price the review is the sale.

### The five objections, and the answers

1. **"It's MIT — why would we pay?"** You're not buying permission, you're buying warranty, a patch
   commitment and someone to call. MIT gives you the code with no warranty; that's its literal text.
   Your risk register needs a supplier, not a GitHub URL.
2. **"Can't we just keep using it free?"** Yes, legally, forever, and many will. Organisations with
   an audit or SBOM process buy anyway, because "unlicensed commercial use of a vendor tool" is a
   finding and €490 is cheaper than explaining it.
3. **"What if you get hit by a bus?"** It's MIT — worst case you fork it and keep going. Buying from
   a one-person vendor under an open licence is *lower* risk than buying closed software from a small
   company, and that's a genuinely strong answer rather than a deflection.
4. **"Does our code leave the building?"** No. The only outbound call is the opt-in registry version
   lookup, one toggle disables it, and it's auditable in `src-tauri/src/registry.rs`. This is the
   strongest slide in the deck — lead with it.
5. **"Who else uses it?"** The weak one at the start. Fix it deliberately: give the **first three
   licences away** in exchange for a name, a quote, and a rubric commission. Standard practice, and
   the design-partner conversations are worth more than €1,470.

---

## 17. What actually kills this

| Risk | Severity | Mitigation |
| --- | --- | --- |
| **Finding quality** | **Fatal, and it dominates everything else** | See below. |
| No adoption → no funnel → no commercial leads | High | Free everything (§8); publish `features.md` as a page; launch content before pricing pages. |
| CRA manufacturer obligations exceed revenue | Medium-high | Don't take individual money (§5, §9.2); price org tiers to carry it; legal advice before invoice #1. |
| A fork ships as "Codescry" with the bespoke packs | Medium | Trademark + `TRADEMARK.md` (§9.1). Cheap, do it early. |
| Free-tier support load eats the paid work | Medium | Route support explicitly: free = GitHub issues, paid = mailbox with a response commitment. |
| Solo bus factor as a sales objection | Low | Answer 3 above; MIT turns the objection into an advantage. |

**The finding-quality risk deserves its own paragraph, because it sits underneath every price in
this document.** If a 4B local model returns "add a README" and "consider adding tests" across 34
repos, Codescry is a toy and no tier is sellable at any price — not the licence, not the bespoke
packs, not the team product. The entire plan rests on findings a senior developer reads and agrees
with. So before any pricing work at all: take 20 real repos, run the five axes, and grade every
finding yourself as *agree / generic / wrong*. If the agree rate isn't clearly above half, the answer
to "how do I price this" is **"you don't, yet"** — and the fix is model, prompt and rubric work, not
a pricing page. That measurement is also reusable forever as the regression suite for every rubric
pack you later sell.

---

## 18. The Monday list

Everything below is cheap, and none of it commits you to charging anyone.

1. Grade 20 real repos by hand against the five axes (§17). **Gate on this before item 4.**
2. File the wordmark; add `TRADEMARK.md`.
3. Close the 🔴 legal gaps in `features.md` (items 1–5) — needed for the free tier regardless.
4. Ship signing + notarisation + checksums + SBOM in `desktop-release.yml`. Free-tier cost, and it's
   also 60% of what the commercial licence promises.
5. Add the export footer (§6) — one string, and it's the entire sales channel.
6. Publish `codescry.app/commercial` with §16 on it, plus self-hosted Plausible on the landing (§10).
   Then wait 90 days and read §11's kill criteria.

Items 2–6 are perhaps three days of work in total. The decision they buy is worth considerably more
than the €1,200 of consumer sales that v1 of this document was chasing.
