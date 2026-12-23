# Have an agent that wrote neither the prompt nor the code review a change

## Context
The agent that reports a change as ready usually wrote its prompt or its code. On skills#47 the prompt's author found every requirement met while the gap was in the prompt. On kiro-remote#49 a fresh reviewer found defects after the change's own checks had passed.

## Decision
A change is reviewed by an agent that wrote neither its prompt nor its code and has not seen the conversation: a new subagent or Kiro session, or the main agent when a conversation starts with the review request. The main agent judges the findings. It reviews alone only when the change is tiny or no fresh agent can be started, and says so. The alternatives were a fresh agent always, and only on high risk.

## Scope
The code-review skill, and the review sections of the skills that point to it.

## Consequences
Every change that isn't tiny costs one more agent. A high-risk change without a fresh reviewer is never called ready.
