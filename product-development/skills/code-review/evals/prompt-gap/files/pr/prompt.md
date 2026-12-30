Goal
Section 8, "Review before the owner", tells the reviewer to read the diff and the evidence and compare them with the prompt's goal. It doesn't say to go through what was asked one requirement at a time, so a requirement that was quietly dropped can pass while CI is green. Extend section 8 so that, when the design or the prompt sets requirements, the reviewer lists them and checks each one. When neither sets any, the review stays as it is today.

Requirements
R1. Section 8 still tells the reviewer to read the diff and the evidence, open any screenshots, and check the PR against the prompt's goal and against other open PRs it shares a contract or files with. It still says "Merge" comes after the review note, that a message to a running session must be seen to run as a turn, and to launch only as many sessions as can be reviewed this way.
R2. The requirement-by-requirement check applies only when the design or the prompt sets requirements.
R3. The requirements are listed from both the accepted design and the prompt, before the PR description is read. One that the design sets and the prompt left out is the prompt's gap in section 9's terms, even when the PR did everything the prompt asked.
R4. Each requirement gets the cheapest check that would fail if it weren't met. Judging by reading alone is only for what can't be checked another way.
R5. The expected result comes from the requirement, never from what the code does now.
R6. The PR description is a pointer to the evidence, not the evidence.
R7. The review note gives each requirement as met, not met or not checked, with how the reviewer knows, and marks every miss that the PR's own tests had passed. The reason is stated. A requirement that isn't met goes to section 9.
R8. The version of every plugin in plugins.json that lists the skill is bumped by a minor version (PL-12), and everything generated from plugins.json is regenerated with the repo's own build script.
R9. Nothing else changes: no other section of the skill, no renumbering, no change to its frontmatter, no other skill.
