// Tests of the error-logging skill's templates, so that what a project copies works as the skill says.
// Run from the root of the skills repository with: node --test (Node 22.18+ runs the TypeScript templates directly).
// The Python templates are run with python3 when it is installed, and ruff.toml with ruff when it is.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

const here = import.meta.dirname;
const { describeError, errorText, markLogged, registerErrorExtractor, rootCauseLine, wasLogged, MAX_ERROR_BYTES } = await import(join(here, "typescript", "error-detail.ts"));
const { CommandError, describeFailure, runCommand, runCommandAsync } = await import(join(here, "typescript", "command.ts"));
const { scanRepository, scanSource } = await import(join(here, "typescript", "error-source-scan.ts"));

const has = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" }).status === 0;

function chained() {
  const inner = new RangeError("the innermost cause");
  const middle = new TypeError("the middle error", { cause: inner });
  return new Error("the outer error", { cause: middle });
}

describe("error-detail.ts", () => {
  it("keeps every link of the chain, outermost first, with each one's stack", () => {
    const d = describeError(chained(), { includeStack: true });
    assert.equal(d.name, "Error");
    assert.equal(d.message, "the outer error");
    assert.match(d.stack, /the outer error/);
    assert.deepEqual(d.causes.map((c) => [c.name, c.message, c.via]), [["TypeError", "the middle error", "cause"], ["RangeError", "the innermost cause", "cause"]]);
    for (const c of d.causes) assert.match(c.stack, new RegExp(c.name));
  });

  it("follows the errors of an AggregateError and survives a cycle", () => {
    const a = new Error("a");
    const b = new Error("b", { cause: a });
    a.cause = b;
    const d = describeError(new AggregateError([b, new Error("c")], "several"));
    assert.deepEqual(d.causes.map((c) => c.via), ["errors[0]", "cause", "errors[1]"]);
  });

  it("stays within the byte cap and keeps the first link and the innermost cause", () => {
    let error = new Error("root ".repeat(2000));
    for (let i = 0; i < 15; i++) error = new Error(`link ${String(i)} `.repeat(500), { cause: error });
    const d = describeError(error, { includeStack: true });
    assert.ok(new TextEncoder().encode(JSON.stringify(d)).length <= MAX_ERROR_BYTES);
    assert.match(d.message, /^link 14/);
    assert.match(d.causes.at(-1).message, /^root/);
    assert.ok(d.omitted_links > 0);
  });

  it("keeps a library error's facts through an extractor, and says when an extractor throws", () => {
    const sdk = Object.assign(new Error("Requested resource not found"), { name: "ResourceNotFoundException", $fault: "client", $metadata: { httpStatusCode: 400, requestId: "REQ123", attempts: 3 } });
    const d = describeError(new Error("load failed", { cause: sdk }));
    assert.deepEqual([d.causes[0].http_status, d.causes[0].detail.request_id, d.causes[0].detail.attempts], [400, "REQ123", 3]);
    assert.equal(rootCauseLine(new Error("load failed", { cause: sdk })), "ResourceNotFoundException: Requested resource not found (HTTP 400, request id REQ123, 3 attempts)");
    registerErrorExtractor({ id: "test-broken", match: (e) => e.name === "Broken", extract: () => { throw new Error("no facts"); } });
    const broken = Object.assign(new Error("x"), { name: "Broken" });
    assert.match(describeError(broken).extractor_failed, /^test-broken: Error: no facts/);
    assert.throws(() => registerErrorExtractor({ id: "test-broken", match: () => false, extract: () => ({}) }));
  });

  it("caps an extractor's facts: text at 2 KB, lists at 20 items", () => {
    registerErrorExtractor({ id: "test-big", match: (e) => e.name === "Big", extract: () => ({ query: "x".repeat(10_000), list: Array.from({ length: 50 }, (_, i) => i) }) });
    const d = describeError(Object.assign(new Error("big"), { name: "Big" }));
    assert.ok(d.detail.query.length < 2200);
    assert.equal(d.detail.list.length, 21);
  });

  it("gives the root cause on one line, and the whole chain as text", () => {
    assert.equal(rootCauseLine(chained()), "RangeError: the innermost cause");
    const text = errorText(chained());
    assert.match(text, /the outer error[\s\S]*Caused by: TypeError[\s\S]*Caused by: RangeError/);
  });

  it("marks an error as logged so an entry point does not log it twice", () => {
    const e = new Error("x");
    assert.equal(wasLogged(e), false);
    markLogged(e);
    assert.equal(wasLogged(e), true);
  });
});

describe("command.ts", () => {
  it("a failed program is a CommandError with its exit code and its own words", () => {
    try {
      runCommand(process.execPath, ["-e", "console.error('the program says why'); process.exit(3)"]);
      assert.fail("should throw");
    } catch (error) {
      assert.ok(error instanceof CommandError);
      assert.equal(error.exitCode, 3);
      assert.match(error.message, /exited with code 3:\nthe program says why/);
      const d = describeError(error);
      assert.equal(d.detail.exit_code, 3);
      assert.match(d.detail.stderr, /the program says why/);
      assert.match(describeFailure(error), /exited with code 3/);
    }
  });

  it("a program that cannot start keeps the system error as its cause", async () => {
    assert.throws(() => runCommand("no-such-program-xyz", []), (e) => e instanceof CommandError && e.cause?.code === "ENOENT");
    await assert.rejects(runCommandAsync("no-such-program-xyz", []), (e) => e instanceof CommandError && e.cause?.code === "ENOENT");
    await assert.rejects(runCommandAsync(process.execPath, ["-e", "process.exit(2)"]), (e) => e instanceof CommandError && e.exitCode === 2);
    assert.equal(await runCommandAsync(process.execPath, ["-e", "process.stdout.write('ok')"]), "ok");
  });
});

describe("error-source-scan.ts and the guard test", () => {
  const repo = mkdtempSync(join(tmpdir(), "error-logging-"));
  after(() => rmSync(repo, { recursive: true, force: true }));

  it("finds nothing in the templates themselves", () => {
    cpSync(join(here, "lintignore"), join(repo, ".lintignore"));
    cpSync(join(here, "typescript"), join(repo, "src"), { recursive: true });
    assert.deepEqual(scanRepository(repo), []);
  });

  it("finds a dropped error in a project, and leaves out the paths of .lintignore", () => {
    writeFileSync(join(repo, "src", "bad.ts"), "try { a(); } catch { return 1; }\n");
    cpSync(join(repo, "src", "bad.ts"), join(repo, "src", "bad.test.ts"));
    assert.deepEqual(scanRepository(repo), ["src/bad.ts:1 unused-catch: try { a(); } catch { return 1; }"]);
    rmSync(join(repo, "src", "bad.ts"));
  });

  it("runs the guard test template against a clean project", () => {
    cpSync(join(here, "typescript", "error-source-guard.test-template.ts"), join(repo, "src", "error-source-guard.test.ts"));
    const run = spawnSync(process.execPath, ["--test", "src/error-source-guard.test.ts"], { cwd: repo, encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });

  it("every rule of the scan has a snippet", () => {
    const rules = new Set(["try { a(); } catch { }", "p.catch(() => 1);", "try { a(); } catch (e) { log(e); throw new FooError('x'); }", "try { a(); } catch (e) { m = e.message; }"].flatMap((s) => scanSource("s.ts", s).map((f) => f.rule)));
    assert.deepEqual([...rules].sort(), ["error-text-in-message", "error-without-cause", "swallowing-promise-catch", "unused-catch"]);
  });
});

describe("the shared lint configuration", () => {
  const ignored = readFileSync(join(here, "lintignore"), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

  it("ruff.toml excludes the directories of .lintignore that can hold Python", () => {
    const dirs = ignored.filter((l) => l.endsWith("/")).map((l) => l.slice(0, -1)).filter((d) => !["node_modules", "dist"].includes(d));
    const exclude = /extend-exclude = \[(.*)\]/.exec(readFileSync(join(here, "ruff.toml"), "utf8"))[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
    assert.deepEqual(exclude.sort(), dirs.map((d) => `**/${d}`).sort());
  });

  it("oxlint's shared config turns on every rule the skill names", () => {
    const rules = JSON.parse(readFileSync(join(here, "typescript", "oxlintrc.shared.json"), "utf8")).rules;
    for (const r of ["preserve-caught-error", "no-useless-catch", "no-empty", "no-unsafe-finally", "typescript/only-throw-error", "typescript/no-floating-promises", "typescript/no-misused-promises", "typescript/prefer-promise-reject-errors", "typescript/use-unknown-in-catch-callback-variable"]) assert.equal(rules[r], "error", r);
    assert.equal(rules["no-restricted-imports"][0], "error");
  });

  it("ruff.toml refuses what the skill says it refuses", { skip: !has("ruff", ["--version"]) && "ruff is not installed" }, () => {
    const dir = mkdtempSync(join(tmpdir(), "ruff-"));
    try {
      writeFileSync(join(dir, "bad.py"), [
        "import subprocess", "import logging", "log = logging.getLogger()", "",
        "def f():", "    try:", "        subprocess.run(['x'])", "    except ValueError as e:", "        raise RuntimeError('x')", "",
        "def g():", "    try:", "        f()", "    except Exception:", "        pass", "",
        "def h():", "    try:", "        f()", "    except ValueError:", "        log.error('failed')", "",
      ].join("\n"));
      const run = spawnSync("ruff", ["check", "--config", join(here, "ruff.toml"), "--output-format", "json", dir], { encoding: "utf8" });
      const codes = new Set(JSON.parse(run.stdout).map((d) => d.code));
      for (const c of ["TID251", "B904", "BLE001", "S110", "TRY400"]) assert.ok(codes.has(c), `${c} in ${[...codes].join(", ")}`);
      const clean = spawnSync("ruff", ["check", "--config", join(here, "ruff.toml"), join(here, "python")], { encoding: "utf8" });
      assert.equal(clean.status, 0, clean.stdout);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("python templates", { skip: !has("python3", ["--version"]) && "python3 is not installed" }, () => {
  it("pass their checks", () => {
    const run = spawnSync("python3", ["-I", "-B", join(here, "python", "check_templates.py"), join(here, "python")], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });
});
