"""Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging): the one way the project runs
another program.

`subprocess.run(..., check=True)` raises `CalledProcessError`, whose message is the command line and the exit code and nothing the
program said, and `check=False` with a glance at the last line of stderr loses the rest. `run_command` returns the completed process,
or raises `CommandFailed` with the command, the exit code or signal, stderr and stdout (the end of each, capped), and the system's error
as its cause when the program could not start. `CommandFailed.log_detail()` is what the logger puts under `error.detail`.

It is the one place a program is started, and its arguments are a list, never a shell string. ruff's banned-api rule (TID251, in the
skill's ruff.toml) refuses `subprocess`, `os.system` and `os.popen` in every other module.
"""

from __future__ import annotations

import subprocess
from collections.abc import Mapping, Sequence
from typing import Any

# stdout and stderr are each kept up to this many characters in a failure (the end of them: a program says what went wrong last).
MAX_OUTPUT = 8000


def _tail(text: str, limit: int) -> str:
    return text if len(text) <= limit else f"[{len(text) - limit} characters cut] {text[-limit:]}"


def display(args: Sequence[str]) -> str:
    """The command as one line for a message: each argument cut at 120 characters."""
    return " ".join(a if len(a) <= 120 else f"{a[:120]}..." for a in map(str, args))


class CommandFailed(Exception):
    """A program exited non-zero, was killed by a signal, timed out, or could not start."""

    def __init__(self, args: Sequence[str], returncode: int | None, stdout: str = "", stderr: str = "", *, signal: int | None = None) -> None:
        self.command = list(map(str, args))
        self.returncode = returncode
        self.signal = signal
        self.stdout = stdout
        self.stderr = stderr
        if signal is not None:
            how = f"was killed by signal {signal}"
        elif returncode is None:
            how = "did not run"
        else:
            how = f"exited with code {returncode}"
        said = stderr.strip() or stdout.strip()
        super().__init__(f"{display(self.command)} {how}" + (f":\n{_tail(said, 2000)}" if said else ""))

    def log_detail(self) -> dict[str, Any]:
        return {
            "command": display(self.command),
            "exit_code": self.returncode,
            "signal": self.signal,
            "stderr": _tail(self.stderr, MAX_OUTPUT),
            "stdout": _tail(self.stdout, MAX_OUTPUT),
        }


def run_command(
    args: Sequence[str],
    *,
    env: Mapping[str, str] | None = None,
    cwd: str | None = None,
    input: str | None = None,  # noqa: A002  subprocess.run's own name
    timeout: float | None = None,
    check: bool = True,
) -> subprocess.CompletedProcess[str]:
    """Runs the program with its output captured as text. `check=True` (the default) raises `CommandFailed` for a non-zero exit, a signal,
    a timeout or a program that cannot start (its `__cause__` is the system's error); `check=False` returns the process whatever its
    exit code, and still raises for a program that cannot start."""
    try:
        done = subprocess.run(  # noqa: S603  a list of arguments, no shell
            list(map(str, args)),
            env=None if env is None else dict(env),
            cwd=cwd,
            input=input,
            timeout=timeout,
            capture_output=True,
            text=True,
            check=False,
        )
    except subprocess.TimeoutExpired as e:
        raise CommandFailed(args, None, _text(e.stdout), _text(e.stderr) or f"timed out after {timeout} s") from e
    except OSError as e:  # not found, not executable
        raise CommandFailed(args, None, "", f"{type(e).__name__}: {e}") from e
    if check and done.returncode != 0:
        raise failure_of(args, done)
    return done


def failure_of(args: Sequence[str], done: subprocess.CompletedProcess[str]) -> CommandFailed:
    """The `CommandFailed` for a completed process that failed (a negative return code is the signal that ended it)."""
    code = done.returncode
    return CommandFailed(args, None if code < 0 else code, done.stdout or "", done.stderr or "", signal=-code if code < 0 else None)


def _text(value: str | bytes | None) -> str:
    return value.decode("utf8", "replace") if isinstance(value, bytes) else (value or "")
