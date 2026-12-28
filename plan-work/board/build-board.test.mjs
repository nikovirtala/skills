// Tests for build-board.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { request } from "node:http";
import { describe, it } from "node:test";
import {
  boardServer,
  buildBoards,
  compareIds,
  coverageWarnings,
  designIds,
  parseSections,
  phaseTitle,
  prsForTask,
  repoFromUrl,
  summaryLines,
  taskStatus,
  taskTitle,
  toPr,
} from "./build-board.mjs";

const pr = (number, head, title, state = "open") => ({ number, state, mergedAt: null, head, title, url: `u/${number}` });

const issue = (over) => ({
  id: "x",
  display: "?1",
  title: "",
  state: "open",
  resolution: null,
  labels: [],
  assignees: [],
  parent: null,
  implements: [],
  body_path: null,
  closed_at: null,
  ...over,
});

describe("parseSections", () => {
  it("keys sections by lower-case heading and joins their lines", () => {
    const s = parseSections("# Title\n\n## Goal\nTwo services,\nboth deployed.\n\n## Done when\nBoth deploy.\n");
    assert.deepEqual(s, { goal: "Two services, both deployed.", "done when": "Both deploy." });
  });

  it("ignores text before the first section and keeps an empty section", () => {
    assert.deepEqual(parseSections("intro\n## Notes\n\n## Goal\nX"), { notes: "", goal: "X" });
  });
});

describe("compareIds", () => {
  it("orders ids numerically, part by part", () => {
    const ids = ["1.10", "0", "1.2", "10", "1.1", "2"];
    assert.deepEqual(ids.sort(compareIds), ["0", "1.1", "1.2", "1.10", "2", "10"]);
  });
});

describe("prsForTask", () => {
  const prs = [
    pr(4, "blog/1.1-tokens", "the tokens"),
    pr(2, "chore/whatever", "blog(1.1): fix the tokens"),
    pr(3, "blog/1.10-model", "the content model"),
    pr(6, "blog/1.1", "branch that is the id"),
    pr(7, "feat/x", "feat(blog/1.1): scoped title"),
    pr(8, "sleeves/1.1-skill", "sleeves(1.1): another plan"),
    pr(9, "blog/12.1-x", "blog(12.1): twelve"),
    pr(10, "feat/1.1-unscoped", "feat(1.1): no plan name"),
    pr(11, "x", "myblog(1.1): a plan whose name ends in blog"),
  ];

  it("matches the plan's branch prefix or title scope, sorted by number", () => {
    assert.deepEqual(prsForTask(prs, "blog", "1.1").map((p) => p.number), [2, 4, 6, 7]);
  });

  it("keeps the same id in another plan apart", () => {
    assert.deepEqual(prsForTask(prs, "sleeves", "1.1").map((p) => p.number), [8]);
  });

  it("does not confuse 1.1 with 1.10, or 2.1 with 12.1", () => {
    assert.deepEqual(prsForTask(prs, "blog", "1.10").map((p) => p.number), [3]);
    assert.deepEqual(prsForTask(prs, "blog", "2.1").map((p) => p.number), []);
  });

  it("ignores a pull request that names no plan, or another plan whose name contains this one", () => {
    const numbers = prsForTask(prs, "blog", "1.1").map((p) => p.number);
    assert.ok(!numbers.includes(10));
    assert.ok(!numbers.includes(11));
  });
});

describe("taskStatus", () => {
  const merged = pr(1, "blog/1.1-a", "", "merged");
  const open = pr(2, "blog/1.1-b", "");

  it("is done only when closed as done", () => {
    assert.equal(taskStatus(issue({ state: "closed", resolution: "done" }), [merged]), "done");
  });

  it("is deferred when labelled, or closed any other way", () => {
    assert.equal(taskStatus(issue({ labels: ["deferred"] }), [open]), "deferred");
    assert.equal(taskStatus(issue({ state: "closed", resolution: "wontfix" }), []), "deferred");
  });

  it("is in review with an open pull request, even beside a merged one", () => {
    assert.equal(taskStatus(issue({}), [merged, open]), "in_review");
  });

  it("is built when merged but the issue is still open", () => {
    assert.equal(taskStatus(issue({ state: "in-progress" }), [merged]), "built");
  });

  it("is in progress when started, and to do otherwise", () => {
    assert.equal(taskStatus(issue({ state: "in-progress" }), []), "in_progress");
    assert.equal(taskStatus(issue({}), []), "todo");
  });
});

describe("repoFromUrl and toPr", () => {
  it("reads owner/name from https and ssh remotes", () => {
    assert.equal(repoFromUrl("https://github.com/nikovirtala/blog.git"), "nikovirtala/blog");
    assert.equal(repoFromUrl("git@github.com:nikovirtala/blog.git"), "nikovirtala/blog");
    assert.equal(repoFromUrl("https://example.com/a/b"), null);
  });

  it("turns a merged pull request's state into merged", () => {
    const p = toPr({ number: 7, state: "closed", merged_at: "2026-11-28T10:00:00Z", head: "f/1.1-a", title: "t", url: "u" });
    assert.equal(p.state, "merged");
    assert.equal(toPr({ number: 8, state: "closed", merged_at: null, head: "h", title: "t", url: "u" }).state, "closed");
  });
});

describe("titles", () => {
  it("reads the plan, the id and the name, and the form without a plan", () => {
    assert.deepEqual(phaseTitle("ark-package/4 Read and link any record"), { plan: "ark-package", id: "4", name: "Read and link any record" });
    assert.deepEqual(phaseTitle("Phase 4: Ship"), { plan: null, id: "4", name: "Ship" });
    assert.deepEqual(taskTitle("ark-package/6.14 Move it"), { plan: "ark-package", id: "6.14", name: "Move it" });
    assert.deepEqual(taskTitle("6.14 Move it"), { plan: null, id: "6.14", name: "Move it" });
  });

  it("never takes one for the other, or an ordinary title for either", () => {
    assert.equal(taskTitle("blog/4 Ship"), null);
    assert.equal(phaseTitle("blog/4.1 Ship"), null);
    for (const t of ["Plan: blog — Mirror to Map", "A bug with no phase", "docs/README is wrong", "blog/4"]) {
      assert.equal(phaseTitle(t), null, t);
      assert.equal(taskTitle(t), null, t);
    }
  });

  it("warns about a title that names another plan, and not about an ordinary title with a slash", () => {
    const { boards, warnings } = buildBoards({
      title: "t",
      prs: [],
      readBody: () => "## Notes\n[design doc](d.md)\n",
      blob: (p) => p,
      source: {},
      readDoc: () => "",
      list: {
        format: "issues-list/v1",
        issues: [
          issue({ id: "a", title: "Plan: blog" }),
          issue({ id: "b", display: "?2", title: "sleeves/1 Frame", parent: "a" }),
          issue({ id: "c", display: "?3", title: "sleeves/1.1 Draw", parent: "b" }),
          issue({ id: "d", display: "?4", title: "blog/1.2 Paint", parent: "b" }),
          issue({ id: "e", display: "?5", title: "blog/9 Lost" }),
          issue({ id: "f", display: "?6", title: "404/500 pages look the same" }),
          issue({ id: "g", display: "?7", title: "docs/3 columns break on a phone" }),
        ],
      },
    });
    assert.deepEqual(boards.blog.phases[0].tasks.map((t) => t.id), ["1.1", "1.2"]);
    assert.deepEqual(warnings, [
      '?5 "blog/9 Lost" is not part of a plan, so no board shows it',
      '?2 "sleeves/1 Frame" is under plan blog, but its title names sleeves',
      '?3 "sleeves/1.1 Draw" is under plan blog, but its title names sleeves',
    ]);
  });
});

describe("buildBoards", () => {
  const bodies = {
    blog: "## Goal\nThe blog becomes Mirror to Map.\n\n## Notes\nDesign: [design doc](docs/blog/design.md).\n",
    sleeves: "## Goal\nThe sleeve skill.\n\n## Notes\nDesign: [design doc](https://example.com/sleeves).\n",
    old: "## Goal\nThe first design.\n",
    p0: "## Goal\nClose the open questions.\n\n## Done when\nThe design is accepted. Every deferral names its phase.\n",
    p1: "## Goal\nTokens and the content model.\n\n## Notes\nReaders see nothing of this phase.\n\n## Done when\nA track builds.\n",
    s0: "## Goal\nDecide the frame.\n\n## Done when\nFour sleeves read as one blog.\n",
    t01: "## Goal\nMake four sleeves (MTM-7, Q-1).\n\n## Done when\nFour sleeves in a preview.\n",
    t02: "## Goal\nPropose the ADRs.\n\n## Done when\nNine ADRs proposed.\n",
    t110: "## Goal\nThe schema (MTM-15, MTM-15).\n\n## Done when\nA bad file fails the build.\n",
    t11: "## Goal\nBoth palettes.\n\n## Done when\nContrast passes.\n",
    s01: "## Goal\nThe frame.\n\n## Done when\nOne sleeve.\n",
  };
  const list = {
    format: "issues-list/v1",
    issues: [
      issue({ id: "sleeves", display: "?20", title: "Plan: sleeves — The sleeve skill", body_path: "sleeves" }),
      issue({ id: "blog", display: "?10", title: "Plan: blog — Mirror to Map", body_path: "blog" }),
      issue({ id: "old", display: "?1", title: "Plan: first-site", state: "closed", resolution: "done", closed_at: "2026-01-02T00:00:00Z", body_path: "old" }),
      issue({ id: "p1", display: "?14", title: "Phase 1: Foundations", parent: "blog", labels: ["cutover"], body_path: "p1" }),
      issue({ id: "p0", display: "?11", title: "Phase 0: Decide", parent: "blog", state: "closed", resolution: "done", closed_at: "2026-11-29T08:00:00Z", body_path: "p0" }),
      issue({ id: "t110", display: "?16", title: "1.10 Content model", parent: "p1", body_path: "t110" }),
      issue({ id: "t11", display: "?15", title: "1.1 Design tokens", parent: "p1", state: "in-progress", assignees: ["kiro"], body_path: "t11" }),
      issue({ id: "t02", display: "?13", title: "0.2 Record the ADRs", parent: "p0", state: "closed", resolution: "done", closed_at: "2026-11-28T12:00:00Z", implements: ["adr:abc123"], body_path: "t02" }),
      issue({ id: "t01", display: "?12", title: "0.1 Spike the sleeve skill", parent: "p0", body_path: "t01" }),
      issue({ id: "s0", display: "?21", title: "sleeves/0 Frame", parent: "sleeves", body_path: "s0" }),
      issue({ id: "s01", display: "?22", title: "sleeves/0.1 Draw the frame", parent: "s0", body_path: "s01" }),
      issue({ id: "stray", display: "?30", title: "Phase 9: Lost", parent: null }),
      issue({ id: "loose", display: "?31", title: "A bug with no phase" }),
      issue({ id: "noid", display: "?32", title: "Untitled chore", parent: "p1" }),
    ],
  };
  const prs = [
    pr(10, "blog/1.1-tokens", "blog(1.1): tokens"),
    pr(9, "blog/0.2-adrs", "blog(0.2): adrs", "merged"),
    pr(12, "sleeves/0.1-frame", "sleeves(0.1): the frame"),
    pr(11, "fix/typo", "fix typo"),
  ];
  const docs = {
    "docs/blog/design.md": [
      "# Design document: Mirror to Map",
      "## Requirements",
      "- **MTM-7** Sleeves MUST read as one blog.",
      "- **MTM-15** A bad file MUST fail the build.",
      "- **MTM-20** Every page MUST work without JavaScript.",
      "- **MTM-21** Pages SHOULD load in a second.",
      "- **MTM-22** Withdrawn: it MUST NOT matter.",
      "## Open questions",
      "- **Q-1** Which frame?",
      "- **Q-2** Which host?",
      "```",
      "- **Q-3** Inside code.",
      "```",
    ].join("\n"),
  };
  const { index, boards, warnings } = buildBoards({
    title: "Mirror to Map delivery",
    list,
    prs,
    readBody: (i) => bodies[i.body_path] ?? "",
    blob: (p) => `https://github.com/o/r/blob/abc/${p}`,
    source: { repo: "o/r" },
    readDoc: (p) => docs[p] ?? null,
  });
  const tasks = (plan) => Object.fromEntries(boards[plan].phases.flatMap((p) => p.tasks).map((t) => [t.id, t]));

  it("builds one board per plan, and keeps plans with the same ids apart", () => {
    assert.deepEqual(Object.keys(boards).sort(), ["blog", "first-site", "sleeves"]);
    assert.deepEqual(Object.keys(tasks("blog")), ["0.1", "0.2", "1.1", "1.10"]);
    assert.deepEqual(Object.keys(tasks("sleeves")), ["0.1"]);
    assert.equal(tasks("blog")["0.1"].text.startsWith("**Spike the sleeve skill.**"), true);
    assert.deepEqual(tasks("sleeves")["0.1"].prs.map((p) => p.number), [12]);
    assert.deepEqual(tasks("blog")["0.1"].prs, []);
  });

  it("lists active plans first, then finished ones, newest first", () => {
    assert.deepEqual(index.plans.map((p) => [p.plan, p.state]), [["blog", "active"], ["sleeves", "active"], ["first-site", "finished"]]);
    assert.equal(index.plans[2].finishedAt, "2026-01-02");
    assert.equal(index.title, "Mirror to Map delivery");
  });

  it("summarises each plan for the index", () => {
    const blog = index.plans[0];
    assert.equal(blog.title, "Mirror to Map");
    assert.equal(blog.intro, "The blog becomes Mirror to Map.");
    assert.equal(blog.designUrl, "https://github.com/o/r/blob/abc/docs/blog/design.md");
    assert.deepEqual([blog.done, blog.tasks, blog.gatesMet, blog.gates, blog.openPrs], [1, 4, 1, 2, 1]);
    assert.deepEqual(blog.nextGate, { id: "1", text: "A track builds" });
    assert.equal(index.plans[1].designUrl, "https://example.com/sleeves");
    assert.equal(index.plans[2].title, "first-site");
  });

  it("orders phases and tasks by id, and leaves out issues that are not tasks", () => {
    assert.deepEqual(boards.blog.phases.map((p) => p.id), ["0", "1"]);
    assert.deepEqual(boards.blog.phases[1].tasks.map((t) => t.id), ["1.1", "1.10"]);
  });

  it("takes the gate from the phase's Done when and marks it met when the phase is closed as done", () => {
    const [p0, p1] = boards.blog.phases;
    assert.equal(p0.gate.met, true);
    assert.equal(p0.gate.metNote, "met 2026-11-29");
    assert.equal(p0.gate.short, "The design is accepted");
    assert.equal(p1.gate.met, false);
    assert.equal(p1.note, "Readers see nothing of this phase.");
    assert.equal(p1.cutover, true);
  });

  it("gives each task its state, pull requests, requirements and issue link", () => {
    const t = tasks("blog");
    assert.equal(t["0.1"].status, "todo");
    assert.deepEqual(t["0.1"].reqs, ["MTM-7", "Q-1"]);
    assert.equal(t["0.2"].status, "done");
    assert.equal(t["0.2"].date, "2026-11-28");
    assert.deepEqual(t["0.2"].reqs, ["adr:abc123"]);
    assert.equal(t["1.1"].status, "in_review");
    assert.equal(t["1.1"].statusNote, "Assigned to kiro");
    assert.deepEqual(t["1.10"].reqs, ["MTM-15"]);
    assert.equal(t["1.10"].issueUrl, "https://github.com/o/r/blob/abc/t110");
    assert.equal(t["1.10"].doneWhen, "A bad file fails the build.");
  });

  it("lists only open pull requests that belong to the plan's tasks", () => {
    assert.deepEqual(boards.blog.openPrs.map((p) => p.number), [10]);
    assert.deepEqual(boards.sleeves.openPrs.map((p) => p.number), [12]);
  });

  it("says in a few lines where each plan stands, for a terminal", () => {
    assert.deepEqual(summaryLines({ index, boards }), [
      "blog (active): 1 of 4 tasks done, 1 of 2 gates met, open pull requests: 1",
      "  next gate: 1: A track builds",
      "  in review: 1.1 Design tokens #10",
      "sleeves (active): 0 of 1 tasks done, 0 of 1 gates met, open pull requests: 1",
      "  next gate: 0: Four sleeves read as one blog",
      "  in review: 0.1 Draw the frame #12",
      "first-site (finished): 0 of 0 tasks done, 0 of 0 gates met, open pull requests: 0",
    ]);
  });

  it("marks a closed plan finished and carries the design link into its board", () => {
    assert.equal(boards["first-site"].state, "finished");
    assert.equal(boards.blog.source.designUrl, "https://github.com/o/r/blob/abc/docs/blog/design.md");
  });

  it("warns about a phase that is not part of any plan, and about the active plans' coverage", () => {
    assert.deepEqual(warnings, [
      '?30 "Phase 9: Lost" is not part of a plan, so no board shows it',
      "plan sleeves: its design doc is a URL (https://example.com/sleeves), so coverage isn't checked",
      "plan blog: MTM-20 (docs/blog/design.md:5) is a MUST that no task names",
      "plan blog: Q-2 (docs/blog/design.md:10) is closed by no task and deferred to no phase",
    ]);
  });

  it("refuses an unknown format, a log with no plans, duplicate plan names and a plan named plans", () => {
    const args = { title: "t", prs: [], readBody: () => "", blob: (p) => p, source: {} };
    const log = (issues) => ({ ...args, list: { format: "issues-list/v1", issues } });
    assert.throws(() => buildBoards({ ...args, list: { format: "other/v1", issues: [] } }), /unexpected issues output format/);
    assert.throws(() => buildBoards(log([issue({ title: "Phase 0: X" })])), /no plan issues/);
    assert.throws(() => buildBoards(log([issue({ id: "a", title: "Plan: blog" }), issue({ id: "b", title: "Plan: blog — again" })])), /two plans are named "blog"/);
    assert.throws(() => buildBoards(log([issue({ title: "Plan: plans" })])), /can't be named "plans"/);
  });
});

describe("designIds", () => {
  it("reads the MUSTs that aren't withdrawn and the open questions, from lists and tables, outside code", () => {
    const md = [
      "## Requirements",
      "| Id | Requirement |",
      "| --- | --- |",
      "| PL-1 | It MUST build. |",
      "| PL-2 | It MAY cache. |",
      "1. **PL-3** It MUST stop.",
      "- PL-4: withdrawn, it MUST NOT run.",
      "## Open questions",
      "- `Q-1` Where?",
      "- Not a question id",
    ].join("\n");
    assert.deepEqual(designIds(md), {
      musts: [
        { id: "PL-1", line: 4 },
        { id: "PL-3", line: 6 },
      ],
      questions: [{ id: "Q-1", line: 9 }],
    });
  });
});

describe("designIds, items over several lines", () => {
  it("finds a MUST or a withdrawn on a continuation line, and stops at the next item or heading", () => {
    const md = [
      "## Requirements",
      "- **PL-1** A skill",
      "  folder stays put and the build",
      "  MUST NOT change it.",
      "- **PL-2** Was needed.",
      "",
      "  Withdrawn: it MUST have run.",
      "- **PL-3** Only a SHOULD here.",
      "",
      "Prose that follows says the build MUST be fast.",
      "  - **PL-5** an indented line after prose is not a continuation of PL-3.",
      "## Open questions",
      "- **Q-1** Where",
      "  does it live?",
    ].join("\n");
    assert.deepEqual(designIds(md), { musts: [{ id: "PL-1", line: 2 }], questions: [{ id: "Q-1", line: 13 }] });
  });
});

describe("coverageWarnings", () => {
  const sectionsOf = (i) => parseSections(i.body ?? "");
  const design = "## Requirements\n- **PL-1** It MUST build.\n## Open questions\n- **Q-1** Where?\n";
  const phases = [{ id: "1", tasks: [{ text: "Build", doneWhen: "PL-1 passes", reqs: [] }] }];
  const issues = [issue({ id: "p1", parent: "plan1", title: "Phase 1: Build", body: "## Notes\nQ-1 is deferred to this phase.\n" })];
  const run = (over) => coverageWarnings({ name: "x", planId: "plan1", designHref: "d.md", readDoc: () => design, phases, issues, sectionsOf, ...over });

  it("counts a MUST named in a task's Done when, and a question deferred in a phase's Notes", () => {
    assert.deepEqual(run({}), []);
  });

  it("strips an anchor from the design link", () => {
    assert.deepEqual(run({ designHref: "d.md#requirements", readDoc: (p) => (p === "d.md" ? design : null) }), []);
  });

  it("says when coverage can't be checked", () => {
    assert.deepEqual(run({ designHref: null }), ["plan x: its Notes link no design doc, so coverage isn't checked"]);
    assert.deepEqual(run({ readDoc: () => null }), ["plan x: can't read its design doc d.md, so coverage isn't checked"]);
  });

  it("ignores a phase of another plan that has the same id", () => {
    const other = [issue({ id: "p9", parent: "plan2", title: "Phase 1: Build", body: "## Notes\nQ-1 is deferred to this phase.\n" })];
    assert.deepEqual(run({ issues: other }), ["plan x: Q-1 (d.md:4) is closed by no task and deferred to no phase"]);
  });

  it("doesn't take PL-10 for PL-1", () => {
    const p = [{ id: "1", tasks: [{ text: "Build", doneWhen: "PL-10 passes", reqs: [] }] }];
    assert.deepEqual(run({ phases: p }), ["plan x: PL-1 (d.md:2) is a MUST that no task names"]);
  });
});

describe("boardServer", () => {
  const boards = (n) => ({ index: { plans: [{ plan: "blog" }], n }, boards: { blog: { plan: "blog", n } } });
  const start = async (t, options) => {
    const server = boardServer({ page: "<p>board</p>", ...options });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    t.after(() => server.close());
    const { port } = server.address();
    const get = (path, { host = `localhost:${port}`, method = "GET" } = {}) =>
      new Promise((done, failed) => {
        request({ port, host: "127.0.0.1", path, method, headers: { host }, agent: false }, (res) => {
          let body = "";
          res.on("data", (chunk) => (body += chunk));
          res.on("end", () => done({ status: res.statusCode, headers: res.headers, body }));
        }).on("error", failed).end();
      });
    return get;
  };

  it("serves the page, the index and one plan, and keeps nothing in a cache", async (t) => {
    const get = await start(t, { build: () => boards(1) });
    for (const path of ["/", "/index.html", "/?plan=blog"]) assert.equal((await get(path)).body, "<p>board</p>");
    const index = await get("/plans.json");
    assert.equal(index.headers["cache-control"], "no-store");
    assert.deepEqual(JSON.parse(index.body).plans, [{ plan: "blog" }]);
    assert.equal(JSON.parse((await get("/blog.json")).body).plan, "blog");
  });

  it("uses a build again for a moment, and builds again after it", async (t) => {
    let n = 1;
    let time = 0;
    const get = await start(t, { build: () => boards(++n), first: boards(1), now: () => time });
    const seen = [];
    for (time of [0, 2000, 4000, 5000, 60_000]) seen.push(JSON.parse((await get("/plans.json")).body).n);
    assert.deepEqual(seen, [1, 1, 2, 2, 3]);
  });

  it("says why a build failed, and recovers with the next one", async (t) => {
    t.mock.method(console, "error", () => {});
    let broken = true;
    const get = await start(t, {
      build: () => {
        if (broken) throw new Error("issues list failed: bad event");
        return boards(1);
      },
    });
    const res = await get("/plans.json");
    assert.equal(res.status, 500);
    assert.match(res.body, /bad event/);
    broken = false;
    assert.equal((await get("/plans.json")).status, 200);
  });

  it("answers nothing but the page and the plans' data, to nobody but this computer", async (t) => {
    const get = await start(t, { build: () => boards(1) });
    for (const path of ["/build-board.mjs", "/other.json", "/constructor.json", "/../package.json", "/%2e%2e/x.json", "//", "//evil.example/x"]) {
      assert.equal((await get(path)).status, 404, path);
    }
    assert.equal((await get("/plans.json", { host: "evil.example" })).status, 403);
    assert.equal((await get("/plans.json", { host: "localhost.evil.example" })).status, 403);
    assert.equal((await get("/plans.json", { method: "POST" })).status, 405);
  });
});
