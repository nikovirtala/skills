# Review skills and agent instructions as medium risk, with questions to the owner

## Context
The research behind code-review puts skills and agent instructions at high risk, because a mistake there spreads. It also shows that AI reviewers recovered at most 3.9% of the concerns people raised on such files. In this repository nearly every change is one.

## Decision
A change to a skill or to agent instructions is medium risk. The reviewer checks what can be checked, such as contradictions, dead references and commands that don't run, and brings the judgement calls to the owner as questions. Rules on what an agent may approve or merge stay high. The alternatives were high everywhere, and medium without the questions.

## Scope
The risk tiers of the code-review skill.

## Consequences
The owner's attention goes where agents are weakest. A second agent does not try to disprove findings on these files.
