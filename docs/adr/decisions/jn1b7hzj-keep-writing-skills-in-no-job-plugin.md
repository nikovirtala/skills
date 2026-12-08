# Keep writing-skills in no job plugin

## Context
writing-skills is in nikovirtala-skills (decision 68tc737r) and installs on its own (rzqy046d); whether it also joins a job plugin was open (design question Q-10). In 9hnrec60, product-visions joined product-development because it feeds design, and error-logging stayed in no plugin because it serves another job.

## Decision
writing-skills joins no job plugin. Like error-logging, it is only in nikovirtala-skills and installs on its own.

## Scope
plugins.json, the README tables and the Kiro powers branch, which gets no power for it.

## Consequences
The storytelling and product-development plugins stay focused, and product-development installs gain no eval harness. Kiro users install writing-skills on its own. A job plugin such as agent-tooling stays a small, additive change if a second skill of the kind appears or Kiro users want a power.
