Architecture decisions in this repository are managed by adr: if your agent doesn't load skills, read .claude/skills/adr/SKILL.md before changing architecture, and follow it.

Issues in this repository are tracked with issues: if your agent doesn't load skills, read .claude/skills/issues/SKILL.md before starting, continuing or finishing work, and follow it.

The delivery board in `docs/delivery/` is never served: rebuild its data with `ISSUES_CMD="npx -y @nikovirtala/issues@0.10.0" node docs/delivery/build-board.mjs --title "skills delivery" --out docs/delivery` after opening or closing issues, commit it with them, and open it locally with any static server (`npx serve docs/delivery`, then `/index.html?plan=plugins`).
