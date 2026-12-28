// Checks the Claude Code plugin marketplace in .claude-plugin/marketplace.json:
// it is what scripts/build-plugins.mjs makes of plugins.json (PL-5, PL-6), its
// entry with every skill lists every skill folder, the build touches no skill
// folder (PL-4), and no entry carries an MCP server or a hook of this
// repository's own setup (issue zp1fr9ky).
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { describe, it } from "node:test";
import { build, buildMarketplace, EVERY_SKILL, MARKETPLACE, PLUGINS_DIR } from "../scripts/build-plugins.mjs";
const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();
const text = readFileSync(join(root, MARKETPLACE), "utf8");
const marketplace = JSON.parse(text);
const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));

// The skills an entry's plugin folder links to, sorted: what Claude Code finds in its skills/.
function linkedSkills(e) {
  return readdirSync(join(root, e.source, "skills")).sort();
}

it("names the marketplace and its owner", () => {
  assert.match(marketplace.name ?? "", /^[a-z0-9]+(-[a-z0-9]+)*$/, "use a lower-case, hyphenated name");
  assert.ok(marketplace.owner?.name, "owner.name is required");
});

it("PL-6: matches what plugins.json produces", () => {
  assert.ok(text === buildMarketplace(root), "marketplace.json is out of date; run node scripts/build-plugins.mjs");
});

describe("PL-5: one entry per plugin, with its name, description and skills", () => {
  for (const p of plugins) {
    it(p.name, () => {
      const e = marketplace.plugins.find((x) => x.name === p.name);
      assert.ok(e, `${p.name} has no entry in marketplace.json`);
      assert.equal(e.description, p.description);
      assert.equal(e.source, `./${PLUGINS_DIR}/${p.name}`);
      assert.equal(e.strict, false);
      assert.deepEqual(linkedSkills(e), [...p.skills].sort());
    });
  }
  it("has no other entries", () => {
    assert.deepEqual(
      marketplace.plugins.map((e) => e.name).sort(),
      [EVERY_SKILL.name, ...plugins.map((p) => p.name)].sort(),
    );
  });
});

it("PL-19: has a nikovirtala-skills entry with every skill folder, standalone ones included, in alphabetical order", () => {
  const e = marketplace.plugins.find((x) => x.name === "nikovirtala-skills");
  assert.ok(e, "nikovirtala-skills has no entry in marketplace.json");
  assert.equal(e.source, `./${PLUGINS_DIR}/nikovirtala-skills`);
  assert.equal(e.strict, false);
  assert.deepEqual(linkedSkills(e), skills, "the nikovirtala-skills entry must link every skill folder");
});

it("has no nikovirtala entry, the old name of nikovirtala-skills", () => {
  assert.ok(!marketplace.plugins.some((e) => e.name === "nikovirtala"), "rename the nikovirtala entry to nikovirtala-skills");
});

// What an entry would carry of this repository's own setup, as a list of findings
// (empty when it carries none). Claude Code copies the folder an entry's source
// names into its cache, replaces each link that points elsewhere in the
// marketplace by its target, and reads .mcp.json, hooks and the other component
// files from the top of that copy. The same copy is made here.
const COMPONENTS = [".mcp.json", ".lsp.json", ".claude", ".claude-plugin", ".kiro", "hooks", "agents", "commands", "bin", "settings.json", "monitors", "output-styles"];
const COMPONENT_FIELDS = ["mcpServers", "hooks", "lspServers", "agents", "commands", "outputStyles", "monitors", "settings"];
function repositorySetupOf(entry, marketplaceRoot) {
  const found = [];
  for (const f of COMPONENT_FIELDS) if (f in entry) found.push(`the entry declares ${f}`);
  if (typeof entry.source !== "string") return [...found, "the source is not a folder of this repository"];
  const dir = join(marketplaceRoot, entry.source);
  if (!/^\.\/plugins\/[^/]+$/.test(entry.source) || !existsSync(dir)) {
    return [...found, `the source ${entry.source} is not a folder under ./${PLUGINS_DIR}/`];
  }
  const tmp = mkdtempSync(join(tmpdir(), "plugin-copy-"));
  try {
    cpSync(dir, tmp, { recursive: true, dereference: true });
    for (const name of readdirSync(tmp)) if (COMPONENTS.includes(name)) found.push(`the plugin has ${name}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return found;
}

describe("no entry carries an MCP server or a hook of this repository", () => {
  for (const e of marketplace.plugins) {
    it(e.name, () => {
      assert.deepEqual(repositorySetupOf(e, root), []);
    });
  }

  it("holds, whichever entry is added later: the root as source fails", () => {
    const findings = repositorySetupOf({ name: "x", source: "./", strict: false }, root);
    assert.ok(findings.length > 0, "an entry with source ./ would load the root .mcp.json and must fail");
  });

  it("holds for an entry that declares a server or a hook itself", () => {
    const base = marketplace.plugins[0];
    assert.ok(repositorySetupOf({ ...base, mcpServers: {} }, root).length > 0);
    assert.ok(repositorySetupOf({ ...base, hooks: {} }, root).length > 0);
  });

  it("holds for a plugin folder that gains a .mcp.json", () => {
    const tmp = mkdtempSync(join(tmpdir(), "plugin-root-"));
    try {
      cpSync(join(root, PLUGINS_DIR, "storytelling"), join(tmp, PLUGINS_DIR, "storytelling"), { recursive: true, verbatimSymlinks: true });
      for (const name of ["story-writing", "voice-file"]) cpSync(join(root, name), join(tmp, name), { recursive: true });
      const findings = repositorySetupOf({ name: "storytelling", source: "./plugins/storytelling" }, tmp);
      assert.ok(!findings.includes("the plugin has .mcp.json"));
      cpSync(join(root, ".mcp.json"), join(tmp, PLUGINS_DIR, "storytelling", ".mcp.json"));
      assert.ok(repositorySetupOf({ name: "storytelling", source: "./plugins/storytelling" }, tmp).includes("the plugin has .mcp.json"));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("the plugin folders hold links to skills and nothing else", () => {
  it("has a folder for each entry and no other", () => {
    assert.deepEqual(
      readdirSync(join(root, PLUGINS_DIR)).sort(),
      marketplace.plugins.map((e) => e.name).sort(),
    );
  });
  for (const e of marketplace.plugins) {
    it(`${e.name}: each skill is a relative link to the skill's folder at the root`, () => {
      const dir = join(root, e.source);
      assert.deepEqual(readdirSync(dir), ["skills"]);
      for (const s of readdirSync(join(dir, "skills"))) {
        const link = join(dir, "skills", s);
        assert.ok(lstatSync(link).isSymbolicLink(), `${s} must be a link`);
        assert.equal(readlinkSync(link), join("..", "..", "..", s));
        assert.equal(realpathSync(link), join(realpathSync(root), s));
        assert.ok(realpathSync(link).startsWith(realpathSync(root) + sep));
        assert.ok(existsSync(join(link, "SKILL.md")));
      }
    });
  }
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

it("PL-4: the build writes nothing but marketplace.json and plugins/", () => {
  const tmp = mkdtempSync(join(tmpdir(), "build-plugins-"));
  try {
    cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules)$/.test(src) });
    const before = snapshot(tmp);
    build(tmp);
    const after = snapshot(tmp);
    for (const o of [before, after]) {
      delete o[MARKETPLACE];
      for (const k of Object.keys(o)) if (k.startsWith(PLUGINS_DIR + sep)) delete o[k];
    }
    assert.deepEqual(after, before);
    assert.ok(statSync(join(tmp, MARKETPLACE)).isFile());
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

it("PL-23: reads the counts and the skills of `claude plugin details`", async () => {
  const { parseDetails } = await import("../scripts/check-claude-plugins.mjs");
  const text = [
    "Component inventory",
    "  Skills (2)  story-writing, voice-file",
    "  Agents (0)",
    "  Hooks (0)",
    "  MCP servers (2)  adr, issues  (tool schemas resolved at runtime; not counted)",
  ].join("\n");
  assert.deepEqual(parseDetails(text), { skills: ["story-writing", "voice-file"], skillCount: 2, mcp: 2, hooks: 0 });
});
