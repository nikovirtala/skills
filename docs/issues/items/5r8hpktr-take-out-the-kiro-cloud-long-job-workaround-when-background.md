# Take out the Kiro cloud long-job workaround when background processes survive

## Goal
Take out the workaround for long jobs in a Kiro cloud session when Kiro fixes the cause: a command's background processes and its files in /tmp survive until the next command, or the agent gets a tool that starts, lists and reads background processes.

## Notes
Why the workaround exists. In a Kiro cloud session each shell command runs in its own sandbox (bwrap with --unshare-pid --die-with-parent, and a fresh tmpfs on /tmp). When the command ends, everything it started is killed, also with nohup, setsid, disown or tmux, and /tmp is empty. The shell tool's description still recommends `nohup ... &` for long commands. Three sessions on 28 December 2026 started a test run that way and waited 30, 28 and 29 minutes for a process that was already dead; the suite takes under 6 minutes in the foreground. Measured on 28 December 2026: six ways of detaching, two runs, 20 s apart, none survived; `/projects/sandbox` is the only place that kept its files.

The workaround tells the agent to run long jobs in the foreground with the tool's timeout set to 1800000, to log into /projects/sandbox/logs and never /tmp, to start, use and stop a server in one command, never to wait for what an earlier command started, and to use a process id instead of `pgrep -f`.

Every place that carries it (find them with `grep -rn "Kiro cloud session" coding-agent-feature-prompts design-agent-prompts code-review`):

- `coding-agent-feature-prompts/SKILL.md`: section 3 "Know the agent's situation", the bullet "In a Kiro cloud session, nothing outlives the command that started it"; section 5, the block under "How to work" in the skeleton, with its "Workaround" marker line; "Scale it to the feature", the sentence added to "Always keep".
- `design-agent-prompts/SKILL.md`: section 3, the same bullet; section 7, the block under "How to work" in the skeleton, with its marker line; "Scale it to the work", the sentence added to "Always keep".
- `code-review/references/reviewer.md`: "Ground rules", the bullet that starts "In a Kiro cloud session".
- `plugins.json`: the version of product-development was raised for this change. Raise it again when the workaround comes out, and run `node scripts/build-plugins.mjs`.

Prompts already written with these skills carry the block in their own text. They need no change: in a session that keeps processes, running a job in the foreground still works.

The check that tells whether it is fixed: two separate commands in a Kiro cloud session, the first finished before the second starts.

1. `nohup sh -c 'sleep 5; echo finished > /projects/sandbox/done' > /tmp/repro.log 2>&1 & echo started`
2. `sleep 10; ls -l /tmp/repro.log /projects/sandbox/done`

Fixed when both files are listed by the second command. Delete /projects/sandbox/done afterwards.

Output on 28 December 2026, before the workaround, from one run in a Kiro cloud session. Neither file was there.

Command 1:

```text
started


Exit Code: 0
```

Command 2:

```text
ls: cannot access '/tmp/repro.log': No such file or directory
ls: cannot access '/projects/sandbox/done': No such file or directory


Exit Code: 2

This command failed while running with the OS sandbox enabled. Sandbox restrictions may have contributed; the exact cause could not be determined.
```

Run the check again when Kiro announces a change to cloud sessions, background processes, /tmp or the shell tool, and when a session reports the block as needless.

## Done when
The two-command check lists both files in a Kiro cloud session, or the agent has a documented tool for background processes. Every place above is changed: the block, the bullets, the markers and the "Always keep" sentences are removed, `grep -rn "Kiro cloud session" coding-agent-feature-prompts design-agent-prompts code-review` finds nothing, the version of product-development is raised, and node --test and markdownlint pass. The prompts written afterwards run long jobs the way the then-current tool description says.
