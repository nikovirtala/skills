// Tests for build-board.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBoard,
  compareIds,
  parseSections,
  prsForTask,
  repoFromUrl,
  taskStatus,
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
    pr(4, "platform/1.1-tokens", "the tokens"),
    pr(2, "chore/whatever", "feat(1.1): fix the tokens"),
    pr(3, "feat/1.10-model", "the content model"),
    pr(5, "feat/11-other", "unrelated"),
    pr(6, "feat/1.1", "branch that ends with the id"),
    pr(7, "feat/12.1-x", "feat(12.1): twelve"),
  ];

  it("matches the branch or the title scope, sorted by number", () => {
    assert.deepEqual(prsForTask(prs, "1.1").map((p) => p.number), [2, 4, 6]);
  });

  it("does not confuse 1.1 with 1.10, or 2.1 with 12.1", () => {
    assert.deepEqual(prsForTask(prs, "1.10").map((p) => p.number), [3]);
    assert.deepEqual(prsForTask(prs, "2.1").map((p) => p.number), []);
  });
});

describe("taskStatus", () => {
  const merged = pr(1, "x/1.1-a", "", "merged");
  const open = pr(2, "x/1.1-b", "");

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

describe("buildBoard", () => {
  const bodies = {
    p0: "## Goal\nClose the open questions.\n\n## Done when\nThe design is accepted. Every deferral names its phase.\n",
    p1: "## Goal\nTokens and the content model.\n\n## Notes\nReaders see nothing of this phase.\n\n## Done when\nA track builds.\n",
    t01: "## Goal\nMake four sleeves (MTM-7, Q-1).\n\n## Done when\nFour sleeves in a preview.\n",
    t02: "## Goal\nPropose the ADRs.\n\n## Done when\nNine ADRs proposed.\n",
    t110: "## Goal\nThe schema (MTM-15, MTM-15).\n\n## Done when\nA bad file fails the build.\n",
    t11: "## Goal\nBoth palettes.\n\n## Done when\nContrast passes.\n",
  };
  const list = {
    format: "issues-list/v1",
    issues: [
      issue({ id: "p1", display: "?4", title: "Phase 1: Foundations", labels: ["cutover"], body_path: "p1" }),
      issue({ id: "p0", display: "?1", title: "Phase 0: Decide", state: "closed", resolution: "done", closed_at: "2026-11-29T08:00:00Z", body_path: "p0" }),
      issue({ id: "t110", display: "?6", title: "1.10 Content model", parent: "p1", body_path: "t110" }),
      issue({ id: "t11", display: "?5", title: "1.1 Design tokens", parent: "p1", state: "in-progress", assignees: ["kiro"], body_path: "t11" }),
      issue({ id: "t02", display: "?3", title: "0.2 Record the ADRs", parent: "p0", state: "closed", resolution: "done", closed_at: "2026-11-28T12:00:00Z", implements: ["adr:abc123"], body_path: "t02" }),
      issue({ id: "t01", display: "?2", title: "0.1 Spike the sleeve skill", parent: "p0", body_path: "t01" }),
      issue({ id: "loose", display: "?7", title: "A bug with no phase", body_path: null }),
      issue({ id: "noid", display: "?8", title: "Untitled chore", parent: "p1" }),
    ],
  };
  const prs = [pr(10, "feat/1.1-tokens", "feat(1.1): tokens"), pr(9, "feat/0.2-adrs", "docs(0.2): adrs", "merged"), pr(11, "fix/typo", "fix typo")];
  const board = buildBoard({
    title: "Demo delivery",
    list,
    prs,
    readBody: (i) => bodies[i.body_path] ?? "",
    blob: (p) => `https://github.com/o/r/blob/abc/${p}`,
    source: { repo: "o/r" },
  });

  it("orders phases and tasks by id, and leaves out issues that are not tasks", () => {
    assert.deepEqual(board.phases.map((p) => p.id), ["0", "1"]);
    assert.deepEqual(board.phases[1].tasks.map((t) => t.id), ["1.1", "1.10"]);
  });

  it("takes the gate from the phase's Done when and marks it met when the phase is closed as done", () => {
    const [p0, p1] = board.phases;
    assert.equal(p0.gate.met, true);
    assert.equal(p0.gate.metNote, "met 2026-11-29");
    assert.equal(p0.gate.short, "The design is accepted");
    assert.equal(p1.gate.met, false);
    assert.equal(p1.note, "Readers see nothing of this phase.");
    assert.equal(p1.cutover, true);
  });

  it("gives each task its state, pull requests, requirements and issue link", () => {
    const t = Object.fromEntries(board.phases.flatMap((p) => p.tasks).map((x) => [x.id, x]));
    assert.equal(t["0.1"].status, "todo");
    assert.deepEqual(t["0.1"].reqs, ["MTM-7", "Q-1"]);
    assert.equal(t["0.2"].status, "done");
    assert.equal(t["0.2"].date, "2026-11-28");
    assert.deepEqual(t["0.2"].reqs, ["adr:abc123"]);
    assert.equal(t["1.1"].status, "in_review");
    assert.equal(t["1.1"].statusNote, "Assigned to kiro");
    assert.deepEqual(t["1.1"].prs.map((p) => p.number), [10]);
    assert.deepEqual(t["1.10"].reqs, ["MTM-15"]);
    assert.equal(t["1.10"].issueUrl, "https://github.com/o/r/blob/abc/t110");
    assert.equal(t["1.10"].doneWhen, "A bad file fails the build.");
  });

  it("lists only open pull requests that belong to a task", () => {
    assert.deepEqual(board.openPrs.map((p) => p.number), [10]);
  });

  it("refuses an unknown format and a log with no phases", () => {
    const args = { title: "t", prs: [], readBody: () => "", blob: (p) => p, source: {} };
    assert.throws(() => buildBoard({ ...args, list: { format: "other/v1", issues: [] } }), /unexpected issues output format/);
    assert.throws(() => buildBoard({ ...args, list: { format: "issues-list/v1", issues: [] } }), /no phase issues/);
  });
});
