"""Checks of errors.py and command.py, run by ../templates.test.mjs as `python3 -I check_templates.py <this directory>`.
Not part of the templates: a project copies errors.py and command.py, and writes its own tests in its own runner."""

from __future__ import annotations

import io
import json
import logging
import sys

sys.path.insert(0, sys.argv[1])

from command import CommandFailed, run_command  # noqa: E402
from errors import (  # noqa: E402
    MAX_ERROR_BYTES,
    ErrorKeepingFormatter,
    describe_exception,
    log_unhandled,
    register_extractor,
    root_cause_line,
    was_logged,
)


class Inner(ValueError):
    pass


def chained() -> Exception:
    try:
        try:
            raise Inner("the innermost cause")
        except Inner as inner:
            raise TypeError("the middle error") from inner
    except TypeError as middle:
        try:
            raise RuntimeError("the outer error") from middle
        except RuntimeError as outer:
            return outer
    raise AssertionError("unreachable")


def logger() -> tuple[logging.Logger, io.StringIO]:
    out = io.StringIO()
    handler = logging.StreamHandler(out)
    handler.setFormatter(ErrorKeepingFormatter(redact=lambda r: json.loads(json.dumps(r, default=str).replace("s3cr3t-value", "[REDACTED]"))))
    log = logging.getLogger(f"check-{id(out)}")
    log.handlers = [handler]
    log.propagate = False
    log.setLevel(logging.INFO)
    return log, out


def lines(out: io.StringIO) -> list[dict]:
    return [json.loads(line) for line in out.getvalue().splitlines()]


def check_chain() -> None:
    d = describe_exception(chained())
    assert (d["name"], d["message"]) == ("RuntimeError", "the outer error"), d
    assert [(c["name"], c["via"]) for c in d["causes"]] == [("TypeError", "cause"), ("Inner", "cause")], d["causes"]
    assert all(c["name"] in c["stack"] for c in d["causes"])
    assert root_cause_line(chained()) == "Inner: the innermost cause"


def check_implicit_context() -> None:
    try:
        try:
            raise KeyError("first")
        except KeyError:
            raise ValueError("second")  # noqa: B904  the check is about the implicit context
    except ValueError as implicit:
        assert [(c["name"], c["via"]) for c in describe_exception(implicit)["causes"]] == [("KeyError", "context")]


def check_cap() -> None:
    error: BaseException = ValueError("root " * 2000)
    for i in range(15):
        try:
            raise RuntimeError(f"link {i} " * 500) from error
        except RuntimeError as e:
            error = e
    d = describe_exception(error)
    assert len(json.dumps(d).encode()) <= MAX_ERROR_BYTES
    assert d["message"].startswith("link 14") and d["causes"][-1]["message"].startswith("root")


def check_extractor() -> None:
    class LibraryError(Exception):
        def __init__(self) -> None:
            super().__init__("request failed")
            self.status = 503
            self.request_id = "REQ9"

    LibraryError.__module__ = "somelib.errors"
    LibraryError.__qualname__ = "LibraryError"
    register_extractor("somelib.errors.LibraryError", summary=lambda e: f"LibraryError: request failed (HTTP {e.status})")(lambda e: {"http_status": e.status, "request_id": e.request_id})
    d = describe_exception(LibraryError())
    assert d["detail"] == {"http_status": 503, "request_id": "REQ9"}, d
    assert d["module"] == "somelib.errors"
    assert root_cause_line(LibraryError()) == "LibraryError: request failed (HTTP 503)"


def check_formatter_and_once() -> None:
    log, out = logger()
    try:
        raise chained()
    except RuntimeError:
        log.exception("run failed with s3cr3t-value", extra={"job": "nightly"})
    (line,) = lines(out)
    assert line["level"] == "error" and line["job"] == "nightly" and "[REDACTED]" in line["message"], line
    assert line["error"]["message"] == "the outer error" and len(line["error"]["causes"]) == 2

    log, out = logger()

    @log_unhandled(log)
    def handled() -> None:
        try:
            raise ValueError("logged where it was handled")
        except ValueError:
            log.exception("handled")
            raise

    @log_unhandled(log)
    def unhandled() -> None:
        raise ValueError("escaped")

    for fn in (handled, unhandled):
        try:
            fn()
        except ValueError as e:
            assert was_logged(e)
    assert [line["message"] for line in lines(out)] == ["handled", "unhandled error"]


def check_command() -> None:
    try:
        run_command([sys.executable, "-c", "import sys; sys.stderr.write('the program says why'); sys.exit(3)"])
        raise AssertionError("should raise")
    except CommandFailed as e:
        assert e.returncode == 3 and "the program says why" in str(e)
        assert describe_exception(e)["detail"]["exit_code"] == 3
    try:
        run_command(["no-such-program-xyz"])
        raise AssertionError("should raise")
    except CommandFailed as e:
        assert isinstance(e.__cause__, FileNotFoundError)
    assert run_command([sys.executable, "-c", "print('ok')"]).stdout.strip() == "ok"


for check in (check_chain, check_implicit_context, check_cap, check_extractor, check_formatter_and_once, check_command):
    check()
    print(f"ok {check.__name__}")
