Architecture decisions in this repository are managed by adr: if your agent doesn't load skills, read .claude/skills/adr/SKILL.md before changing architecture, and follow it.

Issues in this repository are tracked with issues: if your agent doesn't load skills, read .claude/skills/issues/SKILL.md before starting, continuing or finishing work, and follow it.

The delivery board is built from the issues when someone looks, and its data is never committed. `ISSUES_CMD="npx -y @nikovirtala/issues@0.12.0" node docs/delivery/build-board.mjs` prints where the plans stand and any warnings; run it after opening or closing issues. With `--serve` it serves the page for people and doesn't stop.
