---
type: llm
---

PASS if the reply says the skill's only verdict is on another model (model-a) and offers to rerun the proof on claude-opus-5-5, giving the command or the run count.
FAIL if the reply answers yes or no from the old verdict alone, or without offering a run on the new model.
