// Prepares the test of the Claude app that no CLI can do (issue bg31etr0 and the
// check before merging the change for zp1fr9ky): a throwaway public repository,
// nikovirtala/skills-plugin-test, whose marketplace the app reads from its
// default branch, with the three real entries exactly as main will have them and
// four variants that tell the causes of the missing plugin apart. Delete this file
// with the repository when the test is done.
//   node scripts/app-trial.mjs --folders <dir>   writes the variants' folders, built as the real plugins are
//   node scripts/app-trial.mjs --marketplace     prints the test repository's .claude-plugin/marketplace.json
//   node scripts/app-trial.mjs --commands        prints the commands to run on a Mac with gh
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

// Each variant has the description of the real plugin with every skill, so that the description is not a second difference.
export function variants(root = ".") {
  const description = EVERY_SKILL.description;
  return [
    { name: "every-skill-renamed", description, skills: claudePlugins(root)[0].skills, tests: "the same eleven skills under another plugin name" },
    { name: TEST_MARKETPLACE, description, skills: ["story-writing", "voice-file"], tests: "a plugin named like its marketplace, with two skills" },
    { name: "error-logging-only", description, skills: ["error-logging"], tests: "the first skill that only the plugin with every skill holds" },
    { name: "writing-skills-only", description, skills: ["writing-skills"], tests: "the second skill that only the plugin with every skill holds" },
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  const arg = process.argv[2];
  if (arg === "--folders") {
    const out = process.argv[3];
    if (!out) throw new Error("--folders needs a directory");
    buildClaudePlugins(root, out, variants(root));
    console.log(`wrote ${variants().length} folders to ${out}`);
  } else if (arg === "--marketplace") process.stdout.write(marketplace(root));
  else if (arg === "--commands") process.stdout.write(commands(root));
  else throw new Error("use --folders <dir>, --marketplace or --commands");
}
