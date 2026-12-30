// Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging). Put it in scripts/ at the
// repository root; every package runs oxlint through it (`"lint": "node ../scripts/lint-ts.mjs"`): the package's .oxlintrc.json (which
// extends ../.oxlintrc.shared.json), type-aware rules on (oxlint-tsgolint), and the paths of ../.lintignore left out. oxlint does not
// carry `ignorePatterns` across `extends`, so the list lives in one file and is passed in here. Further arguments go to oxlint.
// oxlint runs in this process (its bin only imports its CLI), so no program is started from here and the exit code is oxlint's own.
// In a repository with one package at the root, the script is `node scripts/lint-ts.mjs` and .oxlintrc.json extends ./.oxlintrc.shared.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ignored = fs
  .readFileSync(path.join(root, ".lintignore"), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));
const bin = path.join(process.cwd(), "node_modules", "oxlint", "bin", "oxlint");
if (!fs.existsSync(bin)) {
  throw new Error(`oxlint is not installed in ${process.cwd()}: add it, with oxlint-tsgolint, to this package's devDependencies`);
}
process.argv = [process.argv[0], bin, "--config", ".oxlintrc.json", "--type-aware", ...ignored.flatMap((pattern) => ["--ignore-pattern", pattern]), ...process.argv.slice(2)];
await import(pathToFileURL(bin).href);
