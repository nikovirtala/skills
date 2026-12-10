# Refuse an unfilled or mistyped calibration sheet

## Goal
Make `aggregate-benchmark.mjs --calibrate` refuse a sheet with an item it can't read, instead of counting it as a disagreement.

## Notes
- `calibrationEntry()` counts an agreement when `person === grader`, where the grader's answer is `true` or `false`. A `person` of "pass", "fail", "yes" or `null` counts as a disagreement, and any `cares` other than `false` counts as caring, without a warning.
- proving.md says to fill `person` with "pass or fail", so following it literally fails the calibration.
- With `--append`, a mistyped sheet lands in writing-skills' own ledger as a failed calibration (SC-49, decision 81d7fe0v).

## Done when
- `--calibrate` accepts `true`/`false` or "pass"/"fail" for `person`, and `true`/`false` or "yes"/"no" for `cares`, and refuses any other value or an empty item, naming each item's id, before anything is appended.
- proving.md says which values the sheet takes.
- Tests cover a mistyped sheet and an unfilled one.
- `node --test`, check-skill on writing-skills, check-design `--refs`, markdownlint, adr verify and issues verify pass.
