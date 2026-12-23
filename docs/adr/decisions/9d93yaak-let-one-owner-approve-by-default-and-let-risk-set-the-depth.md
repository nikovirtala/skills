# Let one owner approve by default and let risk set the depth of a review

## Context
The draft code-review skill asks for two people on every high-risk change. A repository with one owner can never meet that, and this repository is one. Teams need more than one approver on some paths, and already have places to say so: CODEOWNERS, branch protection and approval policies.

## Decision
One owner of the repository approves by default, and that can be the person asking. The risk of a change sets how deep its review goes: one reviewer, and on high-risk changes a second agent that tries to disprove the findings. Where a repository's written policy asks for more approvers, the report names them. An agent approves only where such a policy allows it. The alternatives were two people on high risk by default, and saying nothing about approval.

## Scope
The code-review skill, and the review sections of the skills that point to it.

## Consequences
The skill works in a one-person repository without setup. A team that writes nothing down gets the weaker default, so it has to write its policy down. More review passes, as in the research skills, wait for a miss that one would have caught.
