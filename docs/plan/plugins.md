# Plan: plugins — One plugin per job, built from the skills

This plan delivers the [plugins design](../design/plugins.md). The work is tracked in the issue log, not here: the plan issue is `bh0t3h5c`, with one issue per phase and one per task. Progress is shown on the [delivery board](../delivery/index.html?plan=plugins), which is opened locally (see "The board" below).

## Roadmap

```mermaid
flowchart TD
  start([Design accepted]) --> p0[Phase 0: Test powers in Kiro]
  start -.-> p1[Phase 1: Plugins in Claude]
  p0 --> g0{{Gate 0: the powers' home decided, keywords tried, Kiro team told}}
  p1 --> g1{{Gate 1: the job plugins install in Claude beside nikovirtala}}
  g0 --> p2[Phase 2: Powers in Kiro]
  g1 --> p2
  p2 --> g2{{Gate 2: both powers install in Kiro and activate}}
  g1 --> p3[Phase 3: Rename the plugin with every skill]
  p3 --> g3{{Gate 3: nikovirtala-skills installs, nikovirtala is gone}}
  style p3 fill:#fde2b8,stroke:#c77c00
```

Phase 1 needs nothing from Phase 0 and runs beside it. Phase 3 is the cut-over: the only phase whose change existing users notice.

## Ground rules

1. **Build beside, then switch.** The job plugins are added beside the `nikovirtala` entry. Nothing before Phase 3 changes what an existing install of `nikovirtala` gets.
2. **One task, one pull request.** Each can be merged by itself and leaves `main` releasable, with `node --test` and markdownlint green.
3. **Every task has a way back:** a revert. Everything this plan changes is files in this repository, and the power branches of 2.3, if they are used, are regenerated from `main`.
4. **Nothing old is removed until its gate.** The `nikovirtala` entry stays until Phase 3, and the one-plugin marketplace test is replaced only in the task that adds the check replacing it (1.2).
5. **A phase ends at its gate.** Later tasks may be built ahead, but nothing depends on a phase until its gate is met. Phase 2 waits for Gate 0, because the powers' home and keywords come from it.

## What keeps running

Throughout the plan:

- `/plugin install nikovirtala@nikovirtala-skills` installs all nine skills as `nikovirtala:<skill>`, until 3.1 renames the entry.
- The `AGENTS.md` pointers in ark, artifact, blog, draft, from-mirror-to-map, kiro-remote and longplay read `<skill>/SKILL.md` at this repository's root. No skill folder moves.
- `npx skills add nikovirtala/skills --list` lists the nine skills, each once.

## Phases

### Phase 0: Test powers in Kiro (`g92pwfzd`)

Answers, in Kiro itself, the three questions the design moved to the plan: whether Kiro follows symlinked skills in a power (Q-4), which keywords activate each plugin (Q-3), and what Kiro does with two installed powers that carry the same skill (Q-8). The design covers every outcome; the test picks between PL-16 and PL-17 and settles the keyword lists.

**Gate 0:** an accepted decision chooses where the powers live, powers on `main` with symlinks (PL-16) or a generated branch per power (PL-17); each plugin's keyword list has been tried in Kiro and is recorded; the results are reported to the Kiro team.

### Phase 1: Plugins in Claude (`4wnxbgyv`)

Defines the plugins once in `plugins.json` and builds the Claude marketplace from it. storytelling and product-development install beside the plugin with every skill, the README says how to install each plugin and each skill alone, and tests keep it all in step.

**Gate 1:** in Claude Code, `/plugin install storytelling@nikovirtala-skills` and `/plugin install product-development@nikovirtala-skills` load their skills under their own prefixes, `nikovirtala@nikovirtala-skills` still loads all nine, `npx skills add nikovirtala/skills --list` lists the nine skills once each, and CI is green.

### Phase 2: Powers in Kiro (`1yvswyp0`)

Builds a Kiro power for each plugin, in the home Gate 0 chose, and tells Kiro users how to install it. Of 2.2 (powers on `main`) and 2.3 (power branches), only the one Gate 0's decision chose is done; the other is closed as obsolete.

**Gate 2:** in the Kiro IDE, the storytelling and product-development powers install from a repository URL and from a local clone, and "write the blog post about the new sleeve" in the blog repository activates storytelling and loads story-writing.

### Phase 3: Rename the plugin with every skill (`4h1sevdv`, cut-over)

Renames the marketplace entry with every skill from `nikovirtala` to `nikovirtala-skills`. Existing installs of `nikovirtala` are replaced once.

**Gate 3:** `/plugin install nikovirtala-skills@nikovirtala-skills` loads all nine skills as `nikovirtala-skills:<skill>`, the marketplace has no `nikovirtala` entry, and the README says how to move over.

## Handing the work over

- **A task starts when what it reads exists,** whatever its phase. `issues ready` gives the order. Parallel tasks each get their own session and branch from `main`; pull requests are never stacked.
- **Branches and titles** carry the plan and the task id: branch `plugins/<id>-<slug>`, pull request title `<type>(plugins/<id>): …`, for example `plugins/1.1-plugins-json` and `feat(plugins/1.1): define the plugins in plugins.json`.
- **One task, one prompt,** written with the coding-agent-feature-prompts skill as a feature already chosen: it names the task id, the requirement ids, the Done when and the design section to read.
- **The pull request shows the evidence** its Done when asks for, and closes the task's issue in the same change, with a reason saying how each condition was met.
- **A gate is checked, not assumed.** When a phase's last task merges, check the gate and close the phase issue with the evidence, or open the task that is missing. When Gate 2 and Gate 3 are both met, close the plan issue too.
- **No pull request only for the records.** A task's close and the follow-ups its author or reviewer finds go in the task's own pull request. What can only be checked after a merge goes in the plan's next one.

## The board

The delivery board is built from the issue log and the pull requests when someone looks, and its data is never committed. This serves it on your computer and opens it; choose the plan there:

```sh
ISSUES_CMD="npx -y @nikovirtala/issues@0.12.0" node docs/delivery/build-board.mjs --title "skills delivery" --serve
```

Without `--serve` it prints where the plan stands and any warnings, and exits. Agents run that one.
