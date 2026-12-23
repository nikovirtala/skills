# Check a change against the accepted design first, then the prompt

## Context
The draft code-review skill checks a pull request against its prompt, so a gap in the prompt passes. Accepted designs hold numbered requirements and decisions hold the rules. In Anthropic's test, agents found 11 of 21 known logic bugs unaided and 20 when told the rule each one broke.

## Decision
The reviewer checks the accepted design's requirements first, then the accepted decisions, the prompt and the agent instructions on the base branch, and checks the prompt against the design. With neither a design nor a prompt it writes down the rules it infers and marks them as inferred. The alternatives were the prompt alone, and a REVIEW.md that owners write in each repository.

## Scope
The code-review skill, and the review sections of the skills that point to it.

## Consequences
No new file has to be kept true. A repository without designs or decisions gets a weaker review.
