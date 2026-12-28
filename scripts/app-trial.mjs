// Prepares the test of the Claude app that no CLI can do (issue bg31etr0 and the
// check before merging the change for zp1fr9ky): a throwaway public repository,
// nikovirtala/skills-plugin-test, whose marketplace the app reads from its
// default branch, with the three real entries exactly as main will have them and
// variants that tell the causes of the missing plugin apart. Delete this file
// with the repository when the test is done.
//   node scripts/app-trial.mjs --folders <dir>   writes the variants' folders, built as the real plugins are
//   node scripts/app-trial.mjs --marketplace     prints the test repository's .claude-plugin/marketplace.json
//   node scripts/app-trial.mjs --commands        prints the commands that create the repository (round 1)
//   node scripts/app-trial.mjs --update          prints the commands that replace the file in it (round 2)
// Run from the repository root. The variants' folders go on the branch
// claude-plugins-app-test of nikovirtala/skills (push them with --folders <dir>,
// then `git init`, commit and push <dir>).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildClaudePlugins, CLAUDE_REPO_URL, claudePlugins, claudeSource, EVERY_SKILL } from "./build-plugins.mjs";

export const TEST_REPO = "nikovirtala/skills-plugin-test";
export const VARIANTS_BRANCH = "claude-plugins-app-test";
// The marketplace has the repository's name, so a plugin can have the marketplace's own name.
export const TEST_MARKETPLACE = "skills-plugin-test";

// The variants, each with one difference from the real plugin it is read against.
// Round 1 found that the app lists a plugin only when it holds no writing-skills, and
// that error-logging alone is listed. Round 2 tests the cause: writing-skills' evals/
// has five SKILL.md files and the longest paths. The old way copies everything.
const oldWay = () => false;
const nestedSkillMd = (rel) => rel !== "SKILL.md" && rel.split("/").pop() === "SKILL.md";
export function variants(root = ".") {
  const every = claudePlugins(root)[0].skills;
  const v = (name, tests, skills, leftOut) => ({ name, description: `Test variant: ${tests}`, skills, tests, leftOut });
  return [
    v("every-skill-renamed", "the same eleven skills as nikovirtala-skills, built as CI builds them, under another name", every),
    v("skills-plugin-test", "a plugin named like its marketplace, with two skills", ["story-writing", "voice-file"]),
    v("error-logging-only", "error-logging alone", ["error-logging"]),
    v("writing-skills-only", "writing-skills alone, built as CI builds it, without evals/", ["writing-skills"]),
    v("writing-skills-with-evals", "writing-skills alone, built the old way, with evals/ and its five nested SKILL.md files", ["writing-skills"], oldWay),
    v("writing-skills-evals-no-nested-skill-md", "writing-skills alone with evals/ and its long paths, without the five nested SKILL.md files", ["writing-skills"], nestedSkillMd),
  ];
}

export function marketplace(root) {
  const real = claudePlugins(root).map((p) => ({ name: p.name, description: p.description, source: claudeSource(p.name), strict: false }));
  const test = variants(root).map((v) => ({
    name: v.name,
    description: v.description,
    source: { ...claudeSource(v.name), ref: VARIANTS_BRANCH },
    strict: false,
  }));
  return JSON.stringify(
    {
      name: TEST_MARKETPLACE,
      owner: { name: "Niko Virtala" },
      metadata: { description: "Throwaway test of nikovirtala/skills' plugins in the Claude app" },
      plugins: [...real, ...test],
    },
    null,
    2,
  ) + "\n";
}

export function commands(root) {
  const json = marketplace(root);
  return `(
  set -eu
  gh repo create ${TEST_REPO} --public --add-readme --description "Throwaway test of nikovirtala/skills' plugins in the Claude app"
  JSON=$(cat <<'MARKETPLACE_JSON'
${json.trimEnd()}
MARKETPLACE_JSON
)
  gh api -X PUT repos/${TEST_REPO}/contents/.claude-plugin/marketplace.json \\
    -f message="Add the marketplace" \\
    -f content="$(printf '%s\\n' "$JSON" | base64 | tr -d '\\n')" \\
    --jq '.content.html_url'
  echo "Repository: https://github.com/${TEST_REPO}"
)
`;
}

// Replaces the marketplace file in the repository that exists, with the file's current sha.
export function update(root) {
  const json = marketplace(root);
  return `(
  set -eu
  REPO=${TEST_REPO}
  FILE=.claude-plugin/marketplace.json
  SHA=$(gh api "repos/$REPO/contents/$FILE" --jq .sha)
  JSON=$(cat <<'MARKETPLACE_JSON'
${json.trimEnd()}
MARKETPLACE_JSON
)
  gh api -X PUT "repos/$REPO/contents/$FILE" \
    -f message="Round 2: the plugins built without evals/, and the variants" \
    -f sha="$SHA" \
    -f content="$(printf '%s\n' "$JSON" | base64 | tr -d '\n')" \
    --jq '.commit.html_url'
  echo "Updated: https://github.com/$REPO/blob/main/$FILE"
)
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  const arg = process.argv[2];
  if (arg === "--folders") {
    const out = process.argv[3];
    if (!out) throw new Error("--folders needs a directory");
    buildClaudePlugins(root, out, variants(root));
    console.log(`wrote ${variants().length} folders to ${out}`);
  } else if (arg === "--marketplace") process.stdout.write(marketplace(root));
  else if (arg === "--update") process.stdout.write(update(root));
  else if (arg === "--commands") process.stdout.write(commands(root));
  else throw new Error("use --folders <dir>, --marketplace, --commands or --update");
}
