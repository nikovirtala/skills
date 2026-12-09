# Keep each case's pass counts and sizes in ledger proof entries

## Goal
Record W, B, a and r per case in evals/ledger.jsonl, so a verdict, its flags and any re-scoring can be recomputed from the ledger alone.

## Notes
The sketched entry in docs/design/writing-skills.md stores per case [W − B, T, result], e.g. "groups-by-component": [6, 3, "win"]. From that, saturated, slipped and noisy cases cannot be recomputed, and a stability check that widens T to 25% (Prove it) cannot re-score past entries. [W, B, a, r] is still numbers only, so SC-32 holds.

Worth settling before skill-ledger/v1 entries exist: past entries cannot be backfilled.

## Done when
The design's ledger sketch and SC-44 (or a new requirement) record W, B, a and r for every case of a proof, and the verdict, T and flags are described as derived from them. The design-docs check and markdownlint pass.
