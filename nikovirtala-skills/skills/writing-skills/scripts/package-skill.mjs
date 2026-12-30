#!/usr/bin/env node
// Packages a skill folder into <name>.skill, a zip of the folder, for
// claude.ai and other clients that install skills from a file. Ported from
// skill-creator's scripts/package_skill.py (Apache 2.0, changed: rewritten in
// Node with its own zip writer; it requires exactly one SKILL.md, leaves out
// evals/ and any *-workspace folder, and reports the skill's verdict without
// ever refusing for it).
//
//   node package-skill.mjs <skill-dir> [<output-dir>] [--json]
//
// Refuses (exit 1) a folder without exactly one SKILL.md, or with an error
// check-skill.mjs reports against the specification. It never refuses a skill for its verdict (design requirement
// SC-48, decision e5hbwmc1): the reply says when the skill is unproven or
// regressed. Exits 2 on a usage error. Never prompts.
//
// Needs Node 22 or newer and nothing else. The functions are exported for
// package-skill.test.mjs (node --test).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import { checkSkill } from "./check-skill.mjs";
import { isDir, isWorkspace, listFiles, readSkill } from "./skill.mjs";

export const USAGE = `usage: package-skill.mjs <skill-dir> [<output-dir>] [--json]

Writes <output-dir>/<name>.skill (default: the current directory), a zip of the
skill folder without evals/, *-workspace folders, node_modules, __pycache__,
.DS_Store and *.pyc. Refuses a folder without exactly one SKILL.md or that breaks
the specification (check-skill.mjs's errors); never refuses for the skill's verdict, but says when it
is unproven or regressed.

  --json   print one skill-package/v1 document instead of text
  --help   show this help`;

/** The files that go into the package, relative to the skill folder. */
export function packageFiles(dir) {
  return listFiles(dir, (rel, isDirectory) => isDirectory && (rel === "evals" || isWorkspace(basename(rel))));
}

// --- a minimal zip writer and reader (stored or deflated, no zip64) ---------

const DOS_EPOCH = { time: 0, date: (1980 - 1980) << 9 | 1 << 5 | 1 }; // 1980-01-01, so packages are reproducible

/** A zip archive of `entries` ([{ name, data: Buffer }]) as one Buffer. */
export function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const deflated = deflateRawSync(data);
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(DOS_EPOCH.time, 10);
    local.writeUInt16LE(DOS_EPOCH.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(DOS_EPOCH.time, 12);
    central.writeUInt16LE(DOS_EPOCH.date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, body);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

/** The entries of a zip archive written by zip(): [{ name, data }]. Checks each CRC. */
export function unzip(buf) {
  const endAt = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (endAt < 0) throw new Error("not a zip archive: no end of central directory");
  const count = buf.readUInt16LE(endAt + 10);
  let at = buf.readUInt32LE(endAt + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const localAt = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    const dataAt = localAt + 30 + buf.readUInt16LE(localAt + 26) + buf.readUInt16LE(localAt + 28);
    const body = buf.subarray(dataAt, dataAt + size);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    if ((crc32(data) >>> 0) !== crc) throw new Error(`${name}: CRC mismatch`);
    out.push({ name, data });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

// --- packaging ----------------------------------------------------------------

/** Why `dir` can't be packaged, or null. */
export function refusal(dir) {
  if (!isDir(dir)) return `${dir} is not a folder`;
  const skillMds = packageFiles(dir).filter((f) => basename(f) === "SKILL.md");
  if (skillMds.length !== 1) {
    return skillMds.length === 0
      ? `no SKILL.md in ${dir}`
      : `${skillMds.length} SKILL.md files in ${dir} (${skillMds.join(", ")}); a package holds exactly one skill`;
  }
  if (skillMds[0] !== "SKILL.md") return `SKILL.md is at ${skillMds[0]}, not at the top of ${dir}`;
  const skill = readSkill(dir);
  if (skill.error) return `SKILL.md: ${skill.error}`;
  if (!skill.fields.name) return "SKILL.md has no name";
  // The specification's errors refuse; the ledger's never do (SC-48).
  const errors = checkSkill(dir).findings.filter((f) => f.level === "error" && f.check !== "ledger" && f.check !== "scope");
  if (errors.length) return errors.map((f) => `${f.check}: ${f.message}`).join("; ");
  return null;
}

/**
 * The skill's state for the reply, from evals/ledger.jsonl: "unproven" with no
 * proof, else the latest proof's verdict. `verdictOf(dir)` can replace the
 * reading (the verdict step's own reader, when present).
 */
export function stateOf(dir) {
  const ledger = join(dir, "evals", "ledger.jsonl");
  if (!existsSync(ledger)) return { state: "unproven", note: "no evals/ledger.jsonl" };
  const proofs = readFileSync(ledger, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null; // a broken line is the checker's to report; it is not a proof
      }
    })
    .filter((e) => e && (e.kind === "proof" || e.kind === "release"));
  if (!proofs.length) return { state: "unproven", note: "no proof in evals/ledger.jsonl" };
  const last = proofs.at(-1);
  if (last.verdict === "regression") return { state: "regressed", note: `latest proof (${last.date ?? "undated"}) is a regression` };
  if (last.verdict === "uplift shown") return { state: "proven", note: `latest proof (${last.date ?? "undated"}): uplift shown` };
  return { state: "unproven", note: `latest proof (${last.date ?? "undated"}): ${last.verdict}` };
}

/** Packages `dir` into `outDir`; returns { file, files, name, state } or throws with the refusal. */
export function packageSkill(dir, outDir = process.cwd()) {
  const why = refusal(dir);
  if (why) throw new Error(why);
  const name = basename(resolve(dir));
  const files = packageFiles(dir);
  const archive = zip(files.map((f) => ({ name: `${name}/${f}`, data: readFileSync(join(dir, f)) })));
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `${name}.skill`);
  writeFileSync(file, archive);
  return { file, files, name, ...stateOf(dir) };
}

function main() {
  let opt;
  try {
    opt = parseArgs({ allowPositionals: true, options: { json: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  } catch (error) {
    console.error(`package-skill: ${error.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opt.values.help) {
    console.log(USAGE);
    return;
  }
  const [dir, outDir, ...extra] = opt.positionals;
  if (!dir || extra.length) {
    console.error(USAGE);
    process.exit(2);
  }
  let result;
  try {
    result = packageSkill(dir, outDir);
  } catch (error) {
    if (opt.values.json) console.log(JSON.stringify({ format: "skill-package/v1", ok: false, error: error.message }, null, 1));
    else console.error(`package-skill: refused: ${error.message}`);
    process.exit(1);
  }
  if (opt.values.json) {
    console.log(JSON.stringify({ format: "skill-package/v1", ok: true, ...result }, null, 1));
    return;
  }
  console.log(`packaged ${result.name}: ${result.files.length} files -> ${result.file}`);
  if (result.state !== "proven") console.log(`note: ${result.name} is ${result.state} (${result.note}); packaged anyway, the release is your call`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
