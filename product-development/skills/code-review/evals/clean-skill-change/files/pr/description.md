# feat(coding-agent-feature-prompts, design-agent-prompts): turn a PR that falls short into the next change

Both skills reviewed a PR against the prompt's goal, then stopped at writing a review note. A new section now sorts each miss before anything changes, using the prompt's line next to the diff, screenshot or measurement that missed it:

- **Prompt gap:** revise the prompt.
- **Agent gap:** send a follow-up turn. If the same step is missed again, start a fresh session with that step first.
- **Skill gap:** the same kind of miss has happened before. Fix the prompt, and propose one rule for the skill with the PRs that showed it.

A miss caused by something outside both (a dependency release, an outage) changes nothing. In the design skill, "review your own diff n times" becomes "until a pass finds nothing, at most 3 passes".



