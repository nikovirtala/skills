---
name: "error-logging"
description: "Use when setting up or reviewing how a project logs its failures, so that no error loses its source: adding error logging to a new or existing project, wrapping or rethrowing errors, writing a catch or except block, running other programs, integrating a library or tool whose errors say too little, or fixing a failure whose log said only \"failed\". Typical asks: \"set up error logging\", \"our logs don't say why it failed\", \"add the no-error-loses-its-source practice here\", \"review this error handling\", \"the log only says Plan application failed\"."
---

# No error loses its source

A failure log names the real error and where it came from: the exception's type and message, its stack, every cause, the tool, command or service that raised it, and the facts a library keeps outside its message (an HTTP status, a request id, a row count). "Plan application failed." is not a log. That one line hid the failing model, the SQL error and the stack for two failed deploys in longplay, and the practice in this skill is what replaced it.

The practice has three parts, and a project needs all three:

1. **Rules** for what an error log keeps (section 3).
2. **One module per language** that keeps it, so code keeps it by calling one function (section 4). The templates in `templates/` are that module.
3. **Checks that refuse the rest**: lint rules, a guard scan and tests, all reading one list of excluded paths (section 5). A rule only a reviewer enforces is a rule that was already true on paper.

## 1. Match the work to the request

- **A new project:** sections 2 to 7, in the first pull request that has runnable code, before there is anything to clean up.
- **An existing project:** section 2, then section 8. The inventory comes first.
- **A failure whose log said too little:** fix the failure, then find the rule the log broke (section 3), and add the missing piece and its check in the same pull request: an extractor, a collector, a helper, a lint rule. Record the incident as the decision's context (section 7).
- **A new library or tool:** its error extractor (rule 5) or its failure collector (rule 6), with a test on a real failure.
- **A review of error handling:** section 9.

## 2. Ground yourself first

- Read the repository's agent instructions (`AGENTS.md`, `CLAUDE.md`, steering), its decision log and its issues. If an error-logging section or decision exists, extend it; never write a second one.
- Find the languages and packages with runnable code, the logger each uses (Powertools, pino, winston, `logging`, `console`), where the logs go and the size limit of one record there (CloudWatch: 256 KB per event), and what redacts secrets today. Run section 4's check on the logging library now, before any change: if it falls short, the author chooses the library first (section 4, "When the library falls short").
- Find the existing lint setup (oxlint, ESLint, ruff, flake8) and how CI runs it. The checks join what exists; they don't add a second linter beside it.
- Check the latest versions of the tools before pinning them (oxlint, oxlint-tsgolint, ruff, the TypeScript compiler), and pin the same versions in every package.

## 3. The rules

1. **Keep the original.** A wrapped error carries its cause: `new Error("...", { cause: error })` in TypeScript (a custom error class takes `options?: ErrorOptions` and passes it to `super`), `raise ... from e` in Python. Never turn an error into a string and drop it (`error: type(e).__name__`, `(err as Error).message` alone).
2. **A catch that ignores its error says why**, on the line: `// expected: <reason>` in TypeScript, `# noqa: BLE001  <reason>` in Python. A refusal of untrusted input or a best-effort read is such a case. A failed call to a service is not.
3. **Log the error object, not its message.** `log.error("what failed", { error })` in TypeScript, `log.exception("what failed")` inside the `except` in Python. The logger writes `error: {name, message, stack, causes: [...]}`: every link of the chain (`cause`, `__cause__`, `__context__`, `AggregateError`, exception groups), outermost first, with a stack for records of level error and above.
4. **Text from an error comes from a helper.** A message, status or summary built from a caught error's `.message`, `String(err)` or `${err}` is refused unless the error is kept as well (as `cause`, in a log call, thrown or passed on). For one line, call `rootCauseLine(error)` / `root_cause_line(exc)` (the innermost cause, in a library's own words where it has a summary); for a failed command `describeFailure(error)`; for a build log or a terminal, which have no logger, `errorText(error)` (the stack, every cause and the command's output).
5. **A library's error says more than its message.** Libraries keep their useful facts in attributes the message leaves out: an AWS SDK error's HTTP status, request id and attempts, a database audit's row count and rendered query, a Node system error's `syscall` and `path`. One extractor per error type in the module's registry puts them under `error.detail` for every link. In TypeScript an extractor matches by shape (`$metadata`, `syscall`), never by class name or `instanceof` alone: bundles are minified and a package can be installed twice. In Python it matches by dotted class name, nearest class first, so a library that is not installed costs nothing. Keep identifiers, counts and a capped query or request; never a row, a message body or a payload. Every library error type the code catches or checks by name has an extractor with a test on a real instance of the error, or is listed as message-only with the reason.
6. **A tool that hides its failure is asked for it.** A return value that is truthy or empty on failure, or an exception that says only "failed", has its own failure details pulled out: a collector around the call (a logging handler on the tool's loggers, a callback, the tool's result object) gathers what failed, where and the source exception, and the code raises its own error `from` the tool's with the details attached and logs it once. longplay's SQLMesh runner is the model: a `logging.Handler` on the `sqlmesh` logger collects every failing model, its stage (create, evaluate, audit, promote) and its exception around `plan` and `run`, and the runner raises `SqlMeshFailed` from SQLMesh's `PlanError`. Check status enums explicitly: an `Enum` member is truthy even when it means failure.
7. **A subprocess failure is its exit code, stderr and stdout.** Programs run only through one helper per language (`runCommand` in `command.ts`, `run_command` in `command.py`), whose error names the command, the exit code or signal and the program's own words, and carries the capped output into the log. Every other way to start a program fails lint.
8. **Logged once.** An error that leaves an entry point (a Lambda handler, a job's main, a CLI command) without being logged is logged there, once, by a wrapper. The logger marks an error it logged at level error, so the wrapper skips it (`markLogged` / `wasLogged`).
9. **Bounded and redacted.** One error is at most 32 KB of JSON, cut in this order: outer stacks, then the messages of middle links, then the middle links, then the innermost stack from its far end. The first link and the innermost cause always stay. Everything goes through the project's redactor, stacks included. Never put a row or a message body in an error message of your own: a library's message can quote data, and the redactor catches credentials, not rows.
10. **Summaries stay short and free of data.** A run record, a status page, an alarm message or a ledger gets the one-line root cause; the whole error goes to the log beside it.
11. **In the browser** a failure shown to the person as a status or a short text also goes to the console with its original: `reportError(what, error)`, which is `console.error(what, error)` and nothing else (the browser prints the stack and the `cause` chain).

## 4. One module per language

Each language has one observability module that every piece of code imports for its logger. The rest of it (metrics, tracing, the logger's setup) is the project's own.

**The project's logging library comes first.** Where the project already logs through a library (or a framework, a platform SDK, an error tracker) that can do what rules 3, 5, 8 and 9 ask, use it: configure it, and add only what it lacks. Never put a second logger beside it. Decide by what it does, not by its documentation: log a chained error of three links (with an `AggregateError` or an exception group among them) and an AWS-SDK-shaped error through it, and check the record keeps, for every link:

- the type, its own message and its stack (at level error and above), outermost first, with a cycle followed once;
- the facts a library keeps outside its message, through a hook the project can add to per error type (a serializer, a formatter, a processor);
- a size cap that keeps the first link and the innermost cause;
- redaction over the whole record, stacks and causes included.

That check becomes a test in the project, so a library upgrade that drops a cause fails it. Each item the library can't do itself but takes through a hook is taken from the templates and plugged in there (a serializer for the chain, an extractor registry beside it, a wrapper at the entry points). The same goes for running programs: an existing helper that keeps the exit code, stderr and stdout stays, and gets the lint rule that makes it the only one.

**When the library falls short, stop and ask before changing anything.** If the project's library can't keep an item even through a hook, or the project has no logging library, the choice of library is the author's, and it is made before the first change, not discovered in a pull request. Run the check first, as part of grounding yourself (section 2), and tell the author:

- what the check found: the library and version, which items it keeps, and which it can't, each with the record it wrote;
- the options: switch to a library the author picks (name it, and it gets the same check), or the skill's recommended default (below), or keep the current library and accept the named gaps, written down as such in the decision;
- what each option changes in the project: the dependency, the logger's setup, and the call sites that move.

Then wait for the answer. Where nobody can be asked (an unattended run), do only the inventory (section 8, step 1), write the finding and the options in the pull request or an issue, and change no code. A library that passes the check needs no question: use it and say so in the reply.

**The recommended default**, when the author takes it or there is no library at all:

| Where the code runs | Logger | Error handling |
| --- | --- | --- |
| Node, in AWS Lambda | Powertools for AWS Lambda `Logger` | `error-detail.ts` in its `LogFormatter` (`formatError` returns `describeError(...)`), a `printLog` that runs the whole record through the redactor, and `wrap(handler)` at every handler |
| Node, elsewhere | pino | `error-detail.ts` as the `err` serializer, the redactor in `formatters.log` (pino's `redact` paths can't reach text inside a message or a stack), and a wrapper at every entry point |
| Python, in AWS Lambda | Powertools for AWS Lambda `Logger` | `errors.py`, with Powertools' formatter subclassed as described below |
| Python, elsewhere | the standard library's `logging` | `errors.py`: `ErrorKeepingFormatter(redact=...)` on the handler and `log_unhandled` at every entry point |
| The browser | the console | `reportError(what, error)` (rule 11) |

Running programs is `command.ts` / `command.py` in every case. Check each library's latest version before pinning it.

Say which way it went, and why, in the decision (section 7): which library, what the check found, what came from the templates, and the author's choice where they were asked.

| Template | Goes to | What it gives |
| --- | --- | --- |
| `templates/typescript/error-detail.ts` | the TypeScript observability module | `describeError`, `rootCauseLine`, `errorText`, `registerErrorExtractor` (AWS SDK v3, aws-jwt-verify and Node system errors included), `markLogged` / `wasLogged` |
| `templates/typescript/command.ts` | beside it | `runCommand`, `runCommandResult`, `runCommandJson`, `runCommandAsync`, `CommandError`, `describeFailure` |
| `templates/python/errors.py` | the Python observability module | `describe_exception`, `root_cause_line`, `register_extractor` (botocore and urllib included), `ErrorKeepingFormatter` for `logging`, `log_unhandled`, `mark_logged` / `was_logged` |
| `templates/python/command.py` | beside it | `run_command`, `CommandFailed` |

Copy what the project needs of them, keep the extractors of libraries the project uses and delete the rest, and change their header to say where the practice is written down (section 7). The templates need nothing beyond the standard library and Node; the skill's own tests (`templates/templates.test.mjs`, run with `node --test` from the root of this skills repository; the file is only in the repository, not in an installed plugin) show what each one keeps.

Wire the logger to them, so code that logs an error cannot forget:

- **Powertools for AWS Lambda (TypeScript):** a `LogFormatter` whose `formatError` returns `describeError(error, { includeStack: level >= error })`, and a `printLog` that runs the whole record through the redactor.
- **pino:** `serializers: { err: (e) => describeError(e, { includeStack: true }) }`, with the redaction in pino's `redact` paths or a `formatters.log` hook.
- **Python `logging`:** `ErrorKeepingFormatter(redact=...)` on the handler. With Powertools for Python, subclass its formatter the same way: Powertools turns `exc_info` into text before `serialize`, so keep the exception object in `format` and describe it in `serialize`.
- **An entry point:** wrap it (`log_unhandled` in Python; in TypeScript a `wrap(handler)` that catches, logs with `{ error }` unless `wasLogged(error)`, marks it, and rethrows).
- **Two copies of one module** (a Lambda that cannot import from the shared package): keep them identical, and add a test that compares them.

## 5. The checks: one baseline, one list

Every package and every directory with runnable code is covered by default. What is left out is written once, in `.lintignore` at the repository root (`templates/lintignore`): tests, declarations, installed and generated code, recorded spikes. Three checks read it, so a new package is covered because it exists, not because someone added it to a list.

**oxlint, type-aware, for TypeScript and JavaScript.** `templates/typescript/oxlintrc.shared.json` goes to `.oxlintrc.shared.json` at the root; every package's `.oxlintrc.json` extends it and holds only package-specific rules. `templates/typescript/lint-ts.mjs` goes to `scripts/` and every package's `lint` script is `node ../scripts/lint-ts.mjs`: it passes `--type-aware` (oxlint-tsgolint) and the paths of `.lintignore`, which oxlint does not carry across `extends`. The rules:

| Rule | Refuses |
| --- | --- |
| `preserve-caught-error` | a new error thrown in a catch without the caught one as `cause` |
| `no-useless-catch`, `no-empty`, `no-unsafe-finally` | a catch that only rethrows, an empty block, a `finally` that swallows |
| `typescript/only-throw-error`, `typescript/prefer-promise-reject-errors` | throwing or rejecting with something that is not an `Error` (no stack) |
| `typescript/no-floating-promises`, `typescript/no-misused-promises` | a promise whose rejection nobody handles |
| `typescript/use-unknown-in-catch-callback-variable` | a `.catch((err) => ...)` that treats `err` as `any` |
| `no-restricted-imports` (`child_process`) | starting a program anywhere but `command.ts` |

With ESLint instead of oxlint, the same rules are ESLint's `preserve-caught-error` and typescript-eslint's rules of the same names.

**The guard scan, for what no lint rule covers.** `templates/typescript/error-source-scan.ts` and `templates/typescript/error-source-guard.test-template.ts` (copied as `error-source-guard.test.ts`) read every TypeScript and JavaScript file outside `.lintignore` and refuse: a catch that ignores its error, a `.catch(() => ...)` or `.then(ok, () => ...)` that drops it, an error built in a catch without its cause, and text built from a caught error alone. A small lexer reads the code, so it needs no compiler API. `node error-source-scan.ts <root>` prints every finding, for the inventory of section 8.

**ruff, for Python.** `templates/ruff.toml` holds one config for every Python directory (merge its rules into an existing config): `B904`, `BLE001`, `E722`, `S110`, `S112`, `TRY203`, `TRY400`, and `TID251` banning `subprocess`, `os.system` and `os.popen` outside `command.py`. Its `extend-exclude` repeats the directories of `.lintignore`, and a test compares the two. Python has no check for text built from an error (`str(e)`, `f"{e}"`): review catches it.

**Tests that keep the baseline whole.** Add them in the project's test runner:

- **Every package shares the baseline:** each package's lint config extends the shared one, its `lint` script is the shared script, the oxlint and oxlint-tsgolint pins are the same everywhere, and the guard scan reads at least one file of it.
- **The rules are on:** lint a deliberately bad file in each package and assert that every rule above refuses it. A config that silently stops loading fails here, not in production.
- **Library errors checked by name are covered:** scan the code for `instanceof X` with `X` imported from a package, `error.name === "X"` and `error.code === "EX..."`, and fail each one that has no extractor and no entry, with its reason, in a `MESSAGE_ONLY` list. Fail an entry for a check that is no longer made.
- **ruff's scope:** `extend-exclude` equals the directories of `.lintignore`, and ruff lists every Python file git sees outside them.

CI runs lint, the guard and these tests on every pull request, and `check` (or the project's equivalent) runs the same locally before a push.

## 6. Saying why

A catch that is right as it is says so on its line, once: `// expected: the file may not exist yet`, `# noqa: BLE001  a broken summary falls back to Name: message`. The reason names the case, never "ignore". Never add a path to `.lintignore`, a rule exception to a package's config or a `noqa` without a reason to silence a finding: fix the code, or write the reason where the next reader sees it.

## 7. Write it down

- **In the agent instructions** (`AGENTS.md` or `CLAUDE.md`), a section "No error loses its source" that states the rules of section 3 in the project's own terms (its module paths, its helpers, its logger), then "Every package, one baseline" naming the three checks and `.lintignore`. Each rule names what enforces it. Point to this skill for the reasoning: `Error logging follows the error-logging skill from https://github.com/nikovirtala/skills.`
- **In the decision log**, where the repository has one (`adr`), one decision: what every error log keeps, the module per language, and the checks. Its context is the failure that showed the gap, with what the log said and what it hid. Alternatives to name: fixing the one case only, waiting for the library to keep the cause, a convention without enforcement. Extend it with a new decision when the scope grows (library extractors, more packages); never rewrite an accepted one.
- **In a runbook**, where failures are diagnosed: where the log is, what `error.detail` holds for each tool, and how to find "which model failed, and why" from one log line.

## 8. Adopting it in an existing project

1. **Take the inventory.** Add `.lintignore`, then run the guard scan (`node error-source-scan.ts .`), oxlint with the shared config, and ruff with the shared rules, and count the findings per package and per kind. Search for subprocess calls and for catches of library errors by name. The counts go in the pull request and the decision's context.
2. **Check the existing logging library, then fill its gaps** (section 4) before touching any catch, so each fix has a helper to call. Use what the library does; take from the templates only what it takes through a hook. If it falls short, stop here and let the author choose: another library, the recommended default, or the named gaps.
3. **Fix every finding by kind.** A catch that ignores its error logs it or says why. A wrapped error gets its `cause`. Text from an error comes from a helper, with the error logged beside it. A subprocess call moves to the command helper. A library error caught by name gets an extractor.
4. **Turn the checks on in the same pull request as the fixes.** Never keep a list of old findings to grandfather in: a list like that only grows. If the backlog is too big for one pull request, go package by package, each pull request fixing a package and adding it to the baseline test, until the test covers them all and the per-package list is deleted. `.lintignore` never grows for this.
5. **Add the agent instructions and the decision** (section 7) in the first of these pull requests, so the next change follows the rules before the last package is done.

## 9. Reviewing error handling

- Does every catch use its error, or say why on its line?
- Does every wrapped error carry its cause? Is every log of an error the error object, not its message?
- Is every message, status or summary built from an error's text built by a helper, with the error kept?
- Does each new library's or tool's failure keep its facts: an extractor with a real-error test, or a collector around a tool that hides its failure?
- Does every program run through the command helper?
- Is every new entry point wrapped, so an escaping error is logged once?
- Does any error message, summary or detail hold a row, a message body, a payload or a secret?
- Is a new package or directory covered by the default, with nothing added to `.lintignore`?

## 10. The reply

- One short paragraph: what the project now keeps for every failure, and which checks enforce it.
- The inventory's counts and what was fixed, for an existing project; what is left and the pull request or issue that takes it.
- Anything only a person can decide (the logging library when the current one falls short, a log sink's limit, a library left message-only and why). The library question goes in the first reply, before any change.
- The link to the pull request.
