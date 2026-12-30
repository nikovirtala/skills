// Checks the Claude Code plugin marketplace in .claude-plugin/marketplace.json:
// it is what scripts/build-plugins.mjs makes of plugins.json (PL-5, PL-6), its
// entry with every skill lists every skill folder, the build touches no skill
// folder (PL-4), and no entry carries an MCP server or a hook of this
// repository's own setup (PL-22, issue zp1fr9ky). Main holds no copy of a skill
// and no symlink for the plugins: the plugins are built on the claude-plugins
// branch, and the built folders are what these tests read.
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { ANTIGRAVITY_MANIFEST, build, buildClaudePlugins, buildMarketplace, CLAUDE_BRANCH, CLAUDE_REPO_URL, claudeSource, EVERY_SKILL, isLeftOut, MARKETPLACE } from "../scripts/build-plugins.mjs";
import { compareTrees, layoutProblems, listTree as listTreeOf, parseDetails } from "../scripts/check-claude-plugins.mjs";
const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();
const text = readFileSync(join(root, MARKETPLACE), "utf8");
const marketplace = JSON.parse(text);
const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));

// The plugins as CI publishes them, built once into a folder of their own.
const built = mkdtempSync(join(tmpdir(), "claude-built-"));
buildClaudePlugins(root, built);
process.on("exit", () => rmSync(built, { force: true, recursive: true }));
const skillsOf = (name) => readdirSync(join(built, name, "skills")).sort();

it("names the marketplace and its owner", () => {
  assert.match(marketplace.name ?? "", /^[a-z0-9]+(-[a-z0-9]+)*$/, "use a lower-case, hyphenated name");
  assert.ok(marketplace.owner?.name, "owner.name is required");
});

it("PL-6: matches what plugins.json produces", () => {
  assert.ok(text === buildMarketplace(root), "marketplace.json is out of date; run node scripts/build-plugins.mjs");
});

describe("PL-5: one entry per plugin, with its name, description, source and skills", () => {
  for (const p of plugins) {
    it(p.name, () => {
      const e = marketplace.plugins.find((x) => x.name === p.name);
      assert.ok(e, `${p.name} has no entry in marketplace.json`);
      assert.equal(e.description, p.description);
      assert.deepEqual(e.source, claudeSource(p.name));
      assert.equal(e.strict, false);
      assert.equal("skills" in e, false, "the entry lists no skills: Claude Code scans the folder's skills/");
      assert.equal("version" in e, false, "the version is the folder's plugin.json's");
      assert.deepEqual(skillsOf(p.name), [...p.skills].sort());
    });
  }
  it("has no other entries", () => {
    assert.deepEqual(
      marketplace.plugins.map((e) => e.name).sort(),
      [EVERY_SKILL.name, ...plugins.map((p) => p.name)].sort(),
    );
  });
});

it("PL-24: points each entry at its folder on the claude-plugins branch, with the full https URL", () => {
  for (const e of marketplace.plugins) {
    assert.equal(e.source.source, "git-subdir");
    assert.equal(e.source.url, CLAUDE_REPO_URL);
    assert.match(e.source.url, /^https:\/\/github\.com\/[^/]+\/[^/]+\.git$/, "the app rejects the owner/repo shorthand");
    assert.equal(e.source.ref, CLAUDE_BRANCH);
    assert.equal(e.source.path, e.name);
  }
});

it("PL-19: has a nikovirtala-skills entry with every skill folder, standalone ones included", () => {
  const e = marketplace.plugins.find((x) => x.name === "nikovirtala-skills");
  assert.ok(e, "nikovirtala-skills has no entry in marketplace.json");
  assert.equal(e.strict, false);
  assert.deepEqual(skillsOf("nikovirtala-skills"), skills, "the nikovirtala-skills plugin must hold every skill folder");
});

it("has no nikovirtala entry, the old name of nikovirtala-skills", () => {
  assert.ok(!marketplace.plugins.some((e) => e.name === "nikovirtala"), "rename the nikovirtala entry to nikovirtala-skills");
});

// What an entry would carry of this repository's own setup, as a list of findings
// (empty when it carries none). Claude Code installs the folder an entry's source
// names, from the claude-plugins branch, and reads .mcp.json, hooks and the other
// component files from the top of it. builtDir holds the plugins as built.
const COMPONENTS = [".mcp.json", ".lsp.json", ".claude", ".kiro", "hooks", "agents", "commands", "bin", "settings.json", "monitors", "output-styles"];
const COMPONENT_FIELDS = ["mcpServers", "hooks", "lspServers", "agents", "commands", "outputStyles", "monitors", "settings", "userConfig", "channels"];
const MANIFEST_KEYS = ["name", "version", "description", "author", "repository"];
function repositorySetupOf(entry, builtDir) {
  const found = [];
  for (const f of COMPONENT_FIELDS) if (f in entry) found.push(`the entry declares ${f}`);
  const src = entry.source;
  if (src?.source !== "git-subdir" || typeof src.path !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(src.path)) {
    return [...found, "the source is not a git-subdir folder of its own"];
  }
  const dir = join(builtDir, src.path);
  if (!existsSync(dir)) return [...found, `${src.path} is not a folder that the build writes`];
  for (const name of readdirSync(dir)) if (![".claude-plugin", "skills"].includes(name)) found.push(`the plugin has ${name}`);
  for (const name of readdirSync(dir)) if (COMPONENTS.includes(name)) found.push(`the plugin has the component ${name}`);
  const manifestPath = join(dir, ".claude-plugin", "plugin.json");
  if (!existsSync(manifestPath)) return [...found, "the plugin has no .claude-plugin/plugin.json"];
  for (const k of Object.keys(JSON.parse(readFileSync(manifestPath, "utf8")))) if (!MANIFEST_KEYS.includes(k)) found.push(`plugin.json declares ${k}`);
  for (const name of readdirSync(join(dir, ".claude-plugin"))) if (name !== "plugin.json") found.push(`.claude-plugin has ${name}`);
  return found;
}

describe("PL-22: no entry carries an MCP server or a hook of this repository", () => {
  for (const e of marketplace.plugins) {
    it(e.name, () => {
      assert.deepEqual(repositorySetupOf(e, built), []);
    });
  }

  it("fails an entry that is added later with the root as its source", () => {
    assert.ok(repositorySetupOf({ name: "x", source: "./", strict: false }, built).length > 0);
    assert.ok(repositorySetupOf({ name: "x", source: { source: "git-subdir", url: CLAUDE_REPO_URL, path: ".", ref: CLAUDE_BRANCH } }, built).length > 0);
  });

  it("fails an entry that points at a folder the build does not write", () => {
    assert.ok(repositorySetupOf({ name: "x", source: claudeSource("x") }, built).length > 0);
  });

  it("fails an entry that declares a server or a hook itself", () => {
    const base = marketplace.plugins[0];
    assert.ok(repositorySetupOf({ ...base, mcpServers: {} }, built).length > 0);
    assert.ok(repositorySetupOf({ ...base, hooks: {} }, built).length > 0);
  });

  it("fails a plugin folder that gains a .mcp.json, a hooks folder or a server in its manifest", () => {
    const tmp = mkdtempSync(join(tmpdir(), "plugin-root-"));
    try {
      cpSync(join(built, "storytelling"), join(tmp, "storytelling"), { recursive: true });
      const e = marketplace.plugins.find((x) => x.name === "storytelling");
      assert.deepEqual(repositorySetupOf(e, tmp), []);
      cpSync(join(root, ".mcp.json"), join(tmp, "storytelling", ".mcp.json"));
      assert.ok(repositorySetupOf(e, tmp).includes("the plugin has the component .mcp.json"));
      rmSync(join(tmp, "storytelling", ".mcp.json"));
      mkdirSync(join(tmp, "storytelling", "hooks"));
      assert.ok(repositorySetupOf(e, tmp).includes("the plugin has the component hooks"));
      rmSync(join(tmp, "storytelling", "hooks"), { recursive: true });
      const manifest = join(tmp, "storytelling", ".claude-plugin", "plugin.json");
      writeFileSync(manifest, JSON.stringify({ ...JSON.parse(readFileSync(manifest, "utf8")), mcpServers: {} }));
      assert.ok(repositorySetupOf(e, tmp).includes("plugin.json declares mcpServers"));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("the built plugins hold the skills as they are at the root", () => {
  for (const e of marketplace.plugins) {
    it(`${e.name}: every file of every skill is the root folder's, and none is a link`, () => {
      for (const s of skillsOf(e.name)) assert.deepEqual(compareTrees(join(root, s), join(built, e.name, "skills", s)), [], s);
    });
  }

  it("reports a link, a missing file, a file with other bytes and an extra file, nested ones too", () => {
    const tmp = mkdtempSync(join(tmpdir(), "compare-"));
    try {
      const want = join(tmp, "want");
      const got = join(tmp, "got");
      mkdirSync(join(want, "a", "b"), { recursive: true });
      writeFileSync(join(want, "SKILL.md"), "x");
      writeFileSync(join(want, "a", "b", "deep.md"), "deep");
      writeFileSync(join(want, "a", "gone.md"), "gone");
      cpSync(want, got, { recursive: true });
      assert.deepEqual(compareTrees(want, got), []);
      writeFileSync(join(got, "a", "b", "deep.md"), "other");
      rmSync(join(got, "a", "gone.md"));
      writeFileSync(join(got, "extra.md"), "e");
      symlinkSync(join(want, "SKILL.md"), join(got, "link.md"));
      assert.deepEqual(compareTrees(want, got).sort(), ["a/b/deep.md differs", "a/gone.md is missing", "extra.md is extra", "link.md is a link", "link.md is extra"].sort());
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// The Claude app counts every SKILL.md in a plugin as a skill, at any depth, and skips the
// plugin when two have the same name (issue bg31etr0): writing-skills' evals/ had five.
describe("a built plugin leaves out what only work on a skill needs, by one rule", () => {
  it("leaves out evals/, the test files and their fixtures, and keeps everything else", () => {
    for (const rel of ["evals", "evals/scope.json", "evals/a/files/b/SKILL.md", "scripts/x.test.mjs", "eval-viewer/generate-review.test.mjs", "scripts/fixtures", "scripts/fixtures/tree.mjs"]) {
      assert.equal(isLeftOut(rel), true, rel);
    }
    for (const rel of ["", "SKILL.md", "scripts/check.mjs", "references/evals.md", "references/cases.md", "scripts/fixtures.md", "templates/typescript/error-source-guard.test-template.ts", "assets/evals-logo.png", "board/build-board.mjs", "a/evals/x"]) {
      assert.equal(isLeftOut(rel), false, rel);
    }
  });

  for (const e of marketplace.plugins) {
    it(`${e.name}: holds no evals/ and no test file or fixture`, () => {
      for (const s of skillsOf(e.name)) {
        const files = Object.keys(listTreeOf(join(built, e.name, "skills", s)));
        assert.deepEqual(files.filter((f) => isLeftOut(f)), [], s);
      }
    });
    it(`${e.name}: holds no SKILL.md but skills/<skill>/SKILL.md and no .claude-plugin or other manifest below its root`, () => {
      assert.deepEqual(layoutProblems(join(built, e.name)), []);
    });
  }

  it("fails a SKILL.md deeper than skills/<skill>/ and a .claude-plugin folder below the root", () => {
    const tmp = mkdtempSync(join(tmpdir(), "layout-"));
    try {
      cpSync(join(built, "storytelling"), join(tmp, "p"), { recursive: true });
      assert.deepEqual(layoutProblems(join(tmp, "p")), []);
      mkdirSync(join(tmp, "p", "skills", "voice-file", "evals", "a", "files"), { recursive: true });
      writeFileSync(join(tmp, "p", "skills", "voice-file", "evals", "a", "files", "SKILL.md"), "x");
      writeFileSync(join(tmp, "p", "SKILL.md"), "x");
      mkdirSync(join(tmp, "p", "skills", "voice-file", ".claude-plugin"));
      writeFileSync(join(tmp, "p", "skills", "voice-file", "plugin.json"), "{}");
      assert.deepEqual(layoutProblems(join(tmp, "p")).sort(), [
        "skills/voice-file/plugin.json is a manifest outside .claude-plugin/plugin.json",
        "SKILL.md is a SKILL.md outside skills/<skill>/SKILL.md",
        "skills/voice-file/.claude-plugin is a .claude-plugin folder below the root",
        "skills/voice-file/evals/a/files/SKILL.md is a SKILL.md outside skills/<skill>/SKILL.md",
      ].sort());
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("fails the two nested SKILL.md files that made the Claude app skip a plugin: the app counts every SKILL.md as a skill, at any depth", () => {
    // writing-skills' evals/ had release-notes/SKILL.md twice; the app said "Duplicate skill name 'release-notes' found in ..." and skipped the plugin.
    const tmp = mkdtempSync(join(tmpdir(), "duplicate-"));
    try {
      cpSync(join(built, "storytelling"), join(tmp, "p"), { recursive: true });
      for (const c of ["a", "b"]) {
        mkdirSync(join(tmp, "p", "skills", "voice-file", "evals", c, "files", "release-notes"), { recursive: true });
        writeFileSync(join(tmp, "p", "skills", "voice-file", "evals", c, "files", "release-notes", "SKILL.md"), "---\nname: release-notes\n---\n");
      }
      assert.equal(layoutProblems(join(tmp, "p")).length, 2);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("the comparison with the root folder expects the left-out files to be absent, and everything else to be there", () => {
    const tmp = mkdtempSync(join(tmpdir(), "leftout-"));
    try {
      const want = join(tmp, "want");
      const got = join(tmp, "got");
      mkdirSync(join(want, "evals"), { recursive: true });
      mkdirSync(join(want, "scripts"), { recursive: true });
      writeFileSync(join(want, "SKILL.md"), "x");
      writeFileSync(join(want, "evals", "case.md"), "c");
      writeFileSync(join(want, "scripts", "a.mjs"), "a");
      writeFileSync(join(want, "scripts", "a.test.mjs"), "t");
      mkdirSync(join(got, "scripts"), { recursive: true });
      writeFileSync(join(got, "SKILL.md"), "x");
      writeFileSync(join(got, "scripts", "a.mjs"), "a");
      assert.deepEqual(compareTrees(want, got), []);
      rmSync(join(got, "scripts", "a.mjs"));
      assert.deepEqual(compareTrees(want, got), ["scripts/a.mjs is missing"]);
      writeFileSync(join(got, "scripts", "a.mjs"), "a");
      mkdirSync(join(got, "evals"));
      assert.deepEqual(compareTrees(want, got), ["evals is extra"]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("the version of a built plugin follows its content, not the commit", () => {
  const versionIn = (dir, name) => JSON.parse(readFileSync(join(dir, name, ".claude-plugin", "plugin.json"), "utf8")).version;
  const rebuild = (change) => {
    const tmp = mkdtempSync(join(tmpdir(), "version-"));
    try {
      const copy = join(tmp, "root");
      mkdirSync(copy);
      for (const f of ["plugins.json", ...skills]) cpSync(join(root, f), join(copy, f), { recursive: true });
      change?.(copy);
      buildClaudePlugins(copy, join(tmp, "out"));
      return Object.fromEntries(marketplace.plugins.map((e) => [e.name, versionIn(join(tmp, "out"), e.name)]));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  };
  const current = Object.fromEntries(marketplace.plugins.map((e) => [e.name, versionIn(built, e.name)]));

  it("is 12 hexadecimal digits and the same for the same content", () => {
    for (const v of Object.values(current)) assert.match(v, /^[0-9a-f]{12}$/);
    assert.deepEqual(rebuild(), current);
  });

  it("changes for the plugins that hold a changed skill file, nested ones included, and for no other", () => {
    const changed = rebuild((copy) => writeFileSync(join(copy, "voice-file", "SKILL.md"), readFileSync(join(copy, "voice-file", "SKILL.md"), "utf8") + "\nmore\n"));
    assert.notEqual(changed.storytelling, current.storytelling);
    assert.notEqual(changed["nikovirtala-skills"], current["nikovirtala-skills"]);
    assert.equal(changed["product-development"], current["product-development"]);
  });

  it("changes when a plugin's description does", () => {
    const changed = rebuild((copy) => {
      const file = join(copy, "plugins.json");
      writeFileSync(file, readFileSync(file, "utf8").replace("Write true stories", "Write honest stories"));
    });
    assert.notEqual(changed.storytelling, current.storytelling);
    assert.equal(changed["product-development"], current["product-development"]);
  });
});

it("PL-11: main holds no symlink and no plugins/ folder: the plugins are built on the claude-plugins branch", () => {
  assert.ok(!existsSync(join(root, "plugins")), "plugins/ would hold copies or links of skills on main");
  let tracked;
  try {
    tracked = execFileSync("git", ["ls-files", "-s"], { cwd: root, encoding: "utf8" });
  } catch {
    return; // not a git checkout
  }
  const links = tracked.split("\n").filter((l) => l.startsWith("120000 ")).map((l) => l.split("\t")[1]);
  assert.deepEqual(links, [], "a symlink is dropped by the Claude app's sync and by a clone without symlinks");
});

// Every file under dir, as relative path -> sha256, following no links.
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else out[relative(dir, p)] = ent.isFile() ? createHash("sha256").update(readFileSync(p)).digest("hex") : "link";
    }
  };
  walk(dir);
  return out;
}

it("PL-4: the build writes nothing but marketplace.json and .antigravity-plugin/plugin.json", () => {
  const tmp = mkdtempSync(join(tmpdir(), "build-plugins-"));
  try {
    cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules)$/.test(src) });
    const before = snapshot(tmp);
    build(tmp);
    const after = snapshot(tmp);
    for (const f of [MARKETPLACE, ANTIGRAVITY_MANIFEST]) {
      delete before[f];
      delete after[f];
    }
    assert.deepEqual(after, before);
    assert.ok(statSync(join(tmp, MARKETPLACE)).isFile());
    assert.ok(statSync(join(tmp, ANTIGRAVITY_MANIFEST)).isFile());
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

it("PL-23: reads the counts and the skills of `claude plugin details`", () => {
  const text = [
    "Component inventory",
    "  Skills (2)  story-writing, voice-file",
    "  Agents (0)",
    "  Hooks (0)",
    "  MCP servers (2)  adr, issues  (tool schemas resolved at runtime; not counted)",
  ].join("\n");
  assert.deepEqual(parseDetails(text), { skills: ["story-writing", "voice-file"], skillCount: 2, mcp: 2, hooks: 0 });
});
