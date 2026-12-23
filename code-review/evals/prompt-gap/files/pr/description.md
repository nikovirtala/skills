# feat(coding-agent-feature-prompts): check a PR requirement by requirement

Section 8 compared a PR with the prompt's goal only, so a requirement that was quietly dropped could pass while CI was green. When the design or the prompt sets requirements, the reviewer now lists them before reading the PR description, gives each one a check that would fail if it weren't met, and reports each as met, not met or not checked. Without requirements the review stays as it was.

product-development, the only plugin in plugins.json that lists the skill, goes to 1.1.0 (PL-12).


