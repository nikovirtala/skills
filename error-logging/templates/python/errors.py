"""Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging): no error loses its source.

Copy it into the project's one observability module, keep the extractors of the libraries the project uses, and delete the rest.
Standard library only; typescript/error-detail.ts is the TypeScript twin and uses the same field names.

* `describe_exception(exc)`: the exception as `{name, message, module?, stack?, detail?, causes: [...]}`, every link of its
  `__cause__` / `__context__` chain and exception groups, outermost first, at most 32 KB of JSON.
* `root_cause_line(exc)`: the innermost cause on one line, for a run record, a status or a list of failures.
* `register_extractor(...)`: what a library's error keeps outside its message (an AWS error's request id), under `detail`.
* `ErrorKeepingFormatter`: a JSON formatter for `logging` that writes a logged exception with `describe_exception`, through the
  project's redaction function. `log.exception("what failed")` inside the `except` is all a caller writes.
* `log_unhandled(log)`: a decorator for an entry point (a handler, a job's main) that logs an escaping exception once, unless the code
  that handled it logged it already (`mark_logged`).
"""

from __future__ import annotations

import functools
import json
import logging
import threading
import traceback
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, TypeVar

# ---- errors that keep their source (mirrors typescript/error-detail.ts) ---------------------------------------------

# One logged error is at most this many bytes of JSON (CloudWatch takes 256 KB per event).
MAX_ERROR_BYTES = 32 * 1024
# Links followed along __cause__ / __context__ (real chains here are 3 to 5 deep).
MAX_CAUSE_DEPTH = 10
# Links of a whole tree (a chain with exception groups in it).
MAX_LINKS = 20
MAX_MESSAGE = 4000


def _cut(text: str, limit: int) -> str:
    return text if len(text) <= limit else f"{text[:limit]}... [{len(text) - limit} more characters]"


# ---- extractors: what a library's error keeps outside its message (mirrors typescript/error-detail.ts) -----------------------

# A query or a request in a fact is at most this long, whatever the extractor passes. Never a row, a message body or a payload.
MAX_FACT_TEXT = 2048
# A list in a fact (a nested error list, a list of codes) keeps this many items, then says how many it left out.
MAX_FACT_ITEMS = 20
# A nested error (one error of a list an error holds) is at most this many bytes of JSON, without a stack.
MAX_NESTED_ERROR_BYTES = 3000
_MAX_NESTING = 3

Extractor = Callable[[BaseException], Mapping[str, Any]]


@dataclass(frozen=True)
class ErrorExtractor:
    """`names` are dotted class names (`botocore.exceptions.ClientError`), so a library that is not installed costs nothing: nothing is
    imported to register one. `extract` returns the facts; `summary` the one-line words for a run record, or None for `Name: message`."""

    names: tuple[str, ...]
    extract: Extractor
    summary: Callable[[BaseException], str | None] | None = None


_EXTRACTORS: dict[str, ErrorExtractor] = {}


def register_extractor(*names: str, summary: Callable[[BaseException], str | None] | None = None) -> Callable[[Extractor], Extractor]:
    """Registers `extract(exc) -> {fact: value}` for the error types `names` (dotted `module.QualName`; list a class under each module it
    is reachable by, as `duckdb` / `_duckdb`). Subclasses use it too: the nearest registered class in the MRO wins. A fact is a string,
    a number, a bool, a list or dict of those, or an exception (kept as a nested error, without its stack). Strings are cut at
    `MAX_FACT_TEXT` (`capped` does it by hand). The caller (`describe_exception`) redacts nothing: the logger's redaction does.

    An extractor that raises is skipped and the record says `extractor_failed`. Adding a library's errors is one entry here and one test
    in the project's tests with a real instance of the error."""

    def add(fn: Extractor) -> Extractor:
        entry = ErrorExtractor(tuple(names), fn, summary)
        for name in names:
            if name in _EXTRACTORS:
                raise ValueError(f"an extractor for {name} is already registered")
            _EXTRACTORS[name] = entry
        return fn

    return add


def extractor_for(exc: BaseException) -> ErrorExtractor | None:
    """The extractor of the nearest class in the exception's MRO that has one."""
    for cls in type(exc).__mro__:
        entry = _EXTRACTORS.get(f"{cls.__module__}.{cls.__qualname__}")
        if entry is not None:
            return entry
    return None


def registered_extractors() -> dict[str, ErrorExtractor]:
    return dict(_EXTRACTORS)


def capped(text: Any, limit: int = MAX_FACT_TEXT) -> str:
    """`text` as a string of at most `limit` characters (the start stays)."""
    return _cut(str(text), limit)


_nesting = threading.local()


def _facts(value: Any, depth: int) -> Any:
    """An extractor's facts as plain JSON values within the caps; a nested exception is described (no stack) while the nesting is shallow."""
    if isinstance(value, BaseException):
        if getattr(_nesting, "depth", 0) >= _MAX_NESTING:
            return {"name": type(value).__name__, "message": capped(value, 300)}
        _nesting.depth = getattr(_nesting, "depth", 0) + 1
        try:
            return describe_exception(value, include_stack=False, max_bytes=MAX_NESTED_ERROR_BYTES)
        finally:
            _nesting.depth -= 1
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        return capped(value)
    if depth > 4:
        return capped(repr(value), 200)
    if isinstance(value, Mapping):
        return {capped(k, 100): _facts(v, depth + 1) for k, v in list(value.items())[:MAX_FACT_ITEMS]}
    if isinstance(value, (list, tuple, set, frozenset)):
        items = list(value)
        out = [_facts(v, depth + 1) for v in items[:MAX_FACT_ITEMS]]
        return out + [f"... {len(items) - MAX_FACT_ITEMS} more"] if len(items) > MAX_FACT_ITEMS else out
    return capped(repr(value), 300)


def _client_line(e: Any) -> str:
    meta = (getattr(e, "response", None) or {}).get("ResponseMetadata") or {}
    ids = [f"HTTP {meta['HTTPStatusCode']}"] if meta.get("HTTPStatusCode") else []
    request_id = meta.get("RequestId") or (meta.get("HTTPHeaders") or {}).get("x-amzn-requestid") or (meta.get("HTTPHeaders") or {}).get("x-amz-request-id")
    if request_id:
        ids.append(f"request id {request_id}")
    text = " ".join(str(e).split())
    return f"{type(e).__name__}: {text}{f' ({', '.join(ids)})' if ids else ''}"


# botocore 1.44, botocore/exceptions.py. `str()` has the code, the operation and the message, and the retries only when they ran out.
# The HTTP status and the request id (the one thing AWS support asks for) are in `response`, which also holds the response headers and,
# for some services, the item that failed a condition: only identifiers and counters are kept.
@register_extractor("botocore.exceptions.ClientError", summary=_client_line)
def _client_error(e: Any) -> dict[str, Any]:
    response = getattr(e, "response", None) or {}
    error, meta = response.get("Error") or {}, response.get("ResponseMetadata") or {}
    headers = meta.get("HTTPHeaders") or {}
    facts: dict[str, Any] = {
        "code": error.get("Code"),
        "operation": getattr(e, "operation_name", None),
        "http_status": meta.get("HTTPStatusCode"),
        "request_id": meta.get("RequestId") or headers.get("x-amzn-requestid") or headers.get("x-amz-request-id"),
        "extended_request_id": meta.get("HostId") or headers.get("x-amz-id-2"),
        "retry_attempts": meta.get("RetryAttempts"),
        "max_attempts_reached": meta.get("MaxAttemptsReached"),
    }
    reasons = response.get("CancellationReasons")  # a cancelled DynamoDB transaction: one entry per item, its code only (the item is data)
    if isinstance(reasons, list):
        facts["cancellation_codes"] = [r.get("Code") if isinstance(r, Mapping) else None for r in reasons]
    return {k: v for k, v in facts.items() if v is not None}


# urllib: `str()` of an HTTPError is "HTTP Error 403: Forbidden", without the URL. (The logger's redaction must catch credentials in a query string.)
@register_extractor("urllib.error.HTTPError")
def _http_error(e: Any) -> dict[str, Any]:
    return {"status": e.code, "url": capped(e.url, 500), "reason": capped(e.reason, 300)}


def _stack_of(exc: BaseException) -> str:
    """This exception's own traceback (no chain: every link of the chain has its own)."""
    return "".join(traceback.format_exception(type(exc), exc, exc.__traceback__, chain=False))


def _link(exc: BaseException, include_stack: bool) -> dict[str, Any]:
    cls = type(exc)
    link: dict[str, Any] = {"name": cls.__name__, "message": _cut(str(exc), MAX_MESSAGE)}
    if cls.__module__ not in ("builtins", "__main__"):
        link["module"] = cls.__module__  # which library raised it: botocore.exceptions, duckdb, ...
    if include_stack:
        link["stack"] = _stack_of(exc)
    detail: dict[str, Any] = {}
    entry = extractor_for(exc)  # what a library's error keeps in attributes `str(e)` leaves out
    if entry is not None:
        try:
            detail.update(_facts(entry.extract(exc), 0))
        except Exception as failure:  # noqa: BLE001  an extractor must not hide the exception it describes: it is skipped and the record says so
            link["extractor_failed"] = _cut(f"{entry.names[0]}: {type(failure).__name__}: {' '.join(str(failure).split())}", 300)
    own = getattr(exc, "log_detail", None)  # an exception that knows its own failure (a failed command's stderr); its keys win
    if callable(own):
        try:
            detail.update(own())
        except Exception:  # noqa: BLE001, S110  a broken log_detail must not hide the exception it describes
            pass
    if detail:
        link["detail"] = detail
    return link


def _chain(exc: BaseException, include_stack: bool) -> tuple[list[dict[str, Any]], int, list[BaseException]]:
    links: list[dict[str, Any]] = []
    errors: list[BaseException] = []  # the exception of each link, for the summary hook of the innermost
    seen: set[int] = set()
    skipped = 0

    def visit(e: BaseException, depth: int, via: str | None) -> None:
        if len(links) >= MAX_LINKS or id(e) in seen:
            return
        seen.add(id(e))
        link = _link(e, include_stack)
        if via:
            link["via"] = via
        links.append(link)
        errors.append(e)
        if depth >= MAX_CAUSE_DEPTH:
            # Past the depth cap the innermost cause is still the one an operator needs: jump to it and count the links skipped.
            nonlocal skipped
            innermost, steps = e, 0
            while steps < 10_000:
                following = innermost.__cause__ or (None if innermost.__suppress_context__ else innermost.__context__)
                if following is None or id(following) in seen:
                    break
                innermost, steps = following, steps + 1
            if steps > 0:
                skipped += steps - 1
                visit(innermost, depth + 1, "cause")
            return
        if e.__cause__ is not None:
            visit(e.__cause__, depth + 1, "cause")
        elif e.__context__ is not None and not e.__suppress_context__:
            visit(e.__context__, depth + 1, "context")
        for index, inner in enumerate(getattr(e, "exceptions", ()) if isinstance(e, BaseExceptionGroup) else ()):
            visit(inner, depth + 1, f"exceptions[{index}]")

    visit(exc, 0, None)
    return links, skipped, errors


def _size(value: Any) -> int:
    return len(json.dumps(value, default=str, separators=(",", ":")).encode())


def _assemble(links: list[dict[str, Any]], omitted: int) -> dict[str, Any]:
    out = dict(links[0])
    if len(links) > 1:
        out["causes"] = links[1:]
    if omitted:
        out["omitted_links"] = omitted
    return out


def _fit(links: list[dict[str, Any]], skipped: int, max_bytes: int) -> dict[str, Any]:
    """Makes the links fit `max_bytes`, in this order: the stacks of the outer links go; the messages of the middle links are cut short; the
    middle links go; the innermost stack is cut from its far end (a Python traceback ends with the frames nearest the raise, so the tail
    stays); the details and messages of the two that stay are cut. The first link and the innermost cause always stay."""
    omitted = skipped

    def over() -> int:
        return _size(_assemble(links, omitted)) - max_bytes

    if over() <= 0:
        return _assemble(links, omitted)
    for link in links[:-1]:
        if over() <= 0:
            return _assemble(links, omitted)
        if "stack" in link:
            del link["stack"]
            link["stack_truncated"] = True
    for link in links[1:-1]:
        if over() <= 0:
            return _assemble(links, omitted)
        link["message"] = _cut(link["message"], 300)
    while over() > 0 and len(links) > 2:
        del links[1]
        omitted += 1
    innermost = links[-1]
    if over() > 0 and "stack" in innermost:
        keep = max(200, len(innermost["stack"]) - over() - 120)
        stack = innermost["stack"]
        if len(stack) > keep:  # whole lines from the top go; the frames nearest the raise stay
            kept = stack[-keep:]
            kept = kept[kept.find("\n") + 1 :] if "\n" in kept else kept
            stack = f"[stack cut: {len(stack) - len(kept)} more characters]\n{kept}"
        innermost["stack"] = stack
        innermost["stack_truncated"] = True
    for link in links:
        if over() <= 0:
            break
        link.pop("detail", None)
    for link in links:
        if over() <= 0:
            break
        link["message"] = _cut(link["message"], 500)
    return _assemble(links, omitted)


def describe_exception(exc: BaseException, *, include_stack: bool = True, max_bytes: int = MAX_ERROR_BYTES) -> dict[str, Any]:
    """The exception as a plain dict that keeps its source: `{name, message, module?, stack?, causes: [...]}`, the chain outermost first
    (each link `{name, message, module?, stack?, via}`, `via` being `cause`, `context` or `exceptions[i]`). Not redacted: the caller runs it
    through the project's redaction. At most `max_bytes` of JSON."""
    links, skipped, _ = _chain(exc, include_stack)
    return _fit(links, skipped, max_bytes)


def root_cause_line(exc: BaseException, limit: int = 300, *, first_line_only: bool = False) -> str:
    """The innermost cause as `Name: message` on one line (its first line only, if asked), for a run record or a failure list. Not redacted.
    An error type with a summary (`register_extractor(..., summary=...)`) says it in its own words instead: an AWS error ends with its HTTP status and request id. No data, no query."""
    links, _, errors = _chain(exc, False)
    root = links[-1]
    entry = extractor_for(errors[-1])
    if entry is not None and entry.summary is not None:
        try:
            said = entry.summary(errors[-1])
        except Exception:  # noqa: BLE001, S110  a broken summary falls back to `Name: message`
            said = None
        if said:
            return _cut(" ".join(said.strip().splitlines()[0].split()) if first_line_only else " ".join(said.split()), limit)
    message = (root["message"].strip().splitlines() or [""])[0] if first_line_only else root["message"]
    return _cut(f"{root['name']}: {' '.join(message.split())}", limit)


_LOGGED = "_error_logged"


def mark_logged(exc: BaseException) -> BaseException:
    """Says this exception was logged at error level where it was handled, so `log_unhandled` does not log it again."""
    try:
        setattr(exc, _LOGGED, True)
    except Exception:  # noqa: BLE001, S110  an exception with __slots__ cannot carry the mark; it is then logged twice, never lost
        pass
    return exc


def was_logged(exc: BaseException) -> bool:
    return bool(getattr(exc, _LOGGED, False))


# ---- logging ----------------------------------------------------------------------------------------------------------------------

Redact = Callable[[Any], Any]


class ErrorKeepingFormatter(logging.Formatter):
    """One JSON line per record: `time`, `level`, `logger`, `message`, the record's `extra` fields, and `error` for a logged exception.

    The exception is `describe_exception(...)`: its own message (not the last line of a traceback), every link of its chain, and the
    stacks for records of level ERROR and above (`include_stack` True keeps them at every level, False never). An exception passed as a
    field (`extra={"error": exc}`) is described the same way. The whole record goes through `redact` (the project's redactor) before it is
    written, stacks included; the default is no redaction, so pass one wherever a log can hold a secret."""

    _RESERVED = frozenset(vars(logging.makeLogRecord({})).keys()) | {"message", "asctime"}

    def __init__(self, *, redact: Redact | None = None, include_stack: bool | None = None, max_error_bytes: int = MAX_ERROR_BYTES) -> None:
        super().__init__()
        self._redact = redact or (lambda value: value)
        self._include_stack = include_stack
        self._max_error_bytes = max_error_bytes

    def format(self, record: logging.LogRecord) -> str:
        errored = record.levelno >= logging.ERROR
        with_stack = self._include_stack if self._include_stack is not None else errored
        out: dict[str, Any] = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname.lower(),
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key, value in vars(record).items():
            if key in self._RESERVED or key.startswith("_"):
                continue
            if isinstance(value, BaseException):
                out[key] = describe_exception(value, include_stack=with_stack, max_bytes=self._max_error_bytes)
                if errored:
                    mark_logged(value)
            else:
                out[key] = value
        exc = record.exc_info[1] if record.exc_info else None
        if exc is not None:
            if "error" not in out:
                out["error"] = describe_exception(exc, include_stack=with_stack, max_bytes=self._max_error_bytes)
            if errored:
                mark_logged(exc)
        return json.dumps(self._redact(out), default=str, separators=(",", ":"))


F = TypeVar("F", bound=Callable[..., Any])


def log_unhandled(log: logging.Logger, message: str = "unhandled error") -> Callable[[F], F]:
    """Wraps an entry point: an exception that leaves it is logged here once, with its stack and every cause, and raised again. An
    exception the code already logged at level ERROR (the formatter marks it) is not logged a second time."""

    def wrap(fn: F) -> F:
        @functools.wraps(fn)
        def wrapped(*args: Any, **kwargs: Any) -> Any:
            try:
                return fn(*args, **kwargs)
            except BaseException as exc:
                if not was_logged(exc) and not isinstance(exc, (KeyboardInterrupt, SystemExit)):
                    log.exception(message)
                    mark_logged(exc)
                raise

        return wrapped  # type: ignore[return-value]

    return wrap
