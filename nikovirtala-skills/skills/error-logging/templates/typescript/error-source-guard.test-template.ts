/**
 * Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging): the guard test. Copy it beside
 * error-source-scan.ts as error-source-guard.test.ts (the skill's own copy is named so that its tests don't run it). Written for `node:test` (Node 22.18+ runs TypeScript directly); with vitest, import `describe`/`it`/`expect` from
 * "vitest" instead and keep the cases.
 *
 * oxlint refuses a `throw new Error(...)` in a catch without `cause` (preserve-caught-error), a useless catch, an empty block, a thrown
 * value that is not an Error, a promise nobody handles, and `child_process` outside command.ts. This test holds what oxlint has no rule
 * for, over every TypeScript and JavaScript file outside `.lintignore`:
 *
 *  1. a `catch` that does not look at the error says why, with `// expected: <reason>` in the block;
 *  2. `.catch(() => ...)` and `.then(ok, () => ...)` on a promise, which drop the error the same way, say why too;
 *  3. an error constructed inside a catch block carries the caught error as its `cause`;
 *  4. a message built from a caught error's text (`err.message`, `String(err)`, `${err}`) keeps the error as well: as `cause`, in a log
 *     call, thrown or passed on. The text itself comes from a helper (`describeFailure`, `rootCauseLine`, `errorText`).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPO, scanRepository, scannedFiles, scanSource } from "./error-source-scan.ts";

describe("no code drops the source of an error", () => {
  it("covers the repository's code and nothing in .lintignore", () => {
    const files = scannedFiles();
    assert.ok(files.length > 0, `no code found under ${REPO}: run the tests from the repository root`);
    assert.deepEqual(files.filter((f) => /\.(?:test\.tsx?|d\.ts)$/.test(f) || /[/\\](?:node_modules|spikes)[/\\]/.test(f)), []);
  });

  it("finds nothing (fix each finding, or say why on its line with `// expected: <reason>`)", () => {
    assert.deepEqual(scanRepository(), []);
  });

  it("refuses a snippet of each kind, and accepts one that says why", () => {
    const rules = (code: string): string[] => scanSource("snippet.ts", code).map((f) => f.rule);
    assert.deepEqual(rules("try { a(); } catch { return 1; }"), ["unused-catch"]);
    assert.deepEqual(rules("try { a(); } catch (err) { return 1; }"), ["unused-catch"]);
    assert.deepEqual(rules("p.catch(() => undefined);"), ["swallowing-promise-catch"]);
    assert.deepEqual(rules("p.then(ok, () => undefined);"), ["swallowing-promise-catch"]);
    assert.deepEqual(rules("try { a(); } catch (err) { throw new TypeError(`bad: ${String(err)}`); }"), ["error-text-in-message", "error-without-cause"]);
    assert.deepEqual(rules('try { a(); } catch (err) { throw new TypeError("bad", { cause: err }); }'), []);
    assert.deepEqual(rules("try { a(); } catch { /* expected: the file may not exist yet */ return 1; }"), []);
    assert.deepEqual(rules("// expected: a lost race is fine\np.catch(() => undefined);"), []);
    assert.deepEqual(rules("p.catch((err: unknown) => log(err));"), []);
  });

  it("refuses a message built from an error's text unless the error is kept or the text comes from a helper", () => {
    const rules = (code: string): string[] => scanSource("snippet.ts", code).map((f) => f.rule);
    const text = "error-text-in-message";
    assert.deepEqual(rules("try { a(); } catch (err) { errors.push(`failed: ${(err as Error).message}`); }"), [text]);
    assert.deepEqual(rules("try { a(); } catch (e) { out.push(`failed: ${e}`); }"), [text]);
    assert.deepEqual(rules("main().catch((err: unknown) => { console.error(`FAIL: ${String(err)}`); });"), [text]);
    assert.deepEqual(rules("try { a(); } catch (err) { log.warn(`failed: ${(err as Error).message}`, { error: err }); }"), []);
    assert.deepEqual(rules("try { a(); } catch (err) { throw new Failed(`failed: ${(err as Error).message}`, { cause: err }); }"), []);
    assert.deepEqual(rules("try { a(); } catch (err) { return rootCauseLine(err); }"), []);
    assert.deepEqual(rules("try { a(); } catch (err) { if ((err as NodeJS.ErrnoException).code === 'ENOENT') return `${(err as Error).message}`; }"), [text]);
  });
});
