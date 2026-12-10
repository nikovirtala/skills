// A test helper, not a command: makes a temporary folder of files for the
// writing-skills tests.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** A temporary folder with the given files (relative path -> text). */
export function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), "writing-skills-"));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}
