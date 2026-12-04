# 3.1 Rename the nikovirtala entry to nikovirtala-skills

## Goal
Change the name of the entry with every skill in scripts/build-plugins.mjs to nikovirtala-skills, rebuild marketplace.json, add the PL-19 test, and update the README's commands and skill names, with a short note for anyone who installed nikovirtala.

## Notes
Requirement PL-19. Decision 68tc737r. Design: The Claude marketplace.

## Done when
node --test passes with a test that the nikovirtala-skills entry lists every skill folder, standalone ones included (PL-19), and fails in a run where a skill is left out of it. The README's commands use nikovirtala-skills@nikovirtala-skills and the skill names nikovirtala-skills:<skill>, and it says to uninstall nikovirtala and install nikovirtala-skills. A transcript shows the new install loading nikovirtala-skills:design-docs.
