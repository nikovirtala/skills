/**
 * Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging). Copy it into the project's
 * one observability module, keep the extractors of the libraries the project uses, and delete the rest. No dependencies; runs in Node
 * and in the browser.
 *
 * A thrown value as a plain, loggable object that keeps its source (no error loses its source). The project's logger calls
 * `describeError` for every error it logs; anything else that turns an error into data or text uses `rootCauseLine` or `errorText`.
 *
 * What it keeps, for the error and for every link of its chain (`cause`, and the `errors` of an `AggregateError`):
 *  - `name` and `message` (the error's own), and `stack` when asked for,
 *  - `code`, `service` and `http_status` when the error has them (a Node error code such as ENOENT, an AWS SDK error),
 *  - `detail`, what an error says about its own failure beyond its message: the facts of the registered extractor for a library's
 *    error (below), and `logDetail()` for our own (`CommandError` gives the command, exit code, stderr and stdout); `logDetail` wins a key.
 *
 * The chain is flat, outermost first, so the redactor's depth limit cannot cut it: `{ name, message, stack?, causes: [...] }`.
 * One error is at most `MAX_ERROR_BYTES` of JSON (default 32 KB, far below CloudWatch's 256 KB event; set it below your log sink's
 * limit for one record). When it is bigger the
 * outer stacks go first, then the messages of the middle links are cut short, then middle links are dropped, and last the innermost
 * stack is cut from its far end (a V8 stack lists the frames nearest the throw first, so the frames nearest the cause stay).
 * The first link and the innermost cause always stay.
 *
 * A library's error keeps its useful facts in attributes `error.message` leaves out (an AWS error's request id, an SQLMesh audit's row
 * count). `registerErrorExtractor` adds one entry per error type: a `match` test (by shape, never by class name or `instanceof` alone:
 * bundles are often minified, so class names are mangled, and `instanceof` fails across two copies of a package) and `extract(error)`,
 * which returns a small record of strings, numbers and a few nested errors. Every extractor that matches contributes, the first registered
 * winning a key, so list the more specific ones first. An extractor that throws is skipped and the link says `extractor_failed`. Facts are
 * cut (`MAX_FACT_TEXT` per string, `MAX_FACT_ITEMS` per list): a query or a request, never a row, a message body or a payload. The skill's
 * python/errors.py is the Python twin (`http_status`, `request_id` and `extended_request_id` are the same names in both).
 *
 * This module never redacts: the logger runs the result through the project's redactor, so a secret in a message or a stack is removed there.
 */

/** One error line is at most this many bytes of JSON (default 32 KB; CloudWatch accepts 256 KB per event). */
export const MAX_ERROR_BYTES = 32 * 1024;
/** Links followed along `cause`. Real chains seen here are 3 to 5 deep (a handler error, a store error, the SDK error, its parse error). */
export const MAX_CAUSE_DEPTH = 10;
/** Links of a whole tree (a cause chain with AggregateErrors in it). */
export const MAX_LINKS = 20;
/** One message is cut at this many characters. */
const MAX_MESSAGE = 4000;

export interface ErrorLink {
  name?: string;
  message?: string;
  stack?: string;
  code?: string | number;
  service?: string;
  http_status?: number;
  detail?: Record<string, unknown>;
  /** An extractor for this error threw: which one, and what it said. The error itself is described without its facts. */
  extractor_failed?: string;
  /** How this link was reached from its parent: `cause`, or `errors[i]` for an AggregateError. Not set on the first link. */
  via?: string;
  /** A thrown value that was not an Error. */
  value?: string;
  stack_truncated?: true;
}

export interface ErrorDetail extends ErrorLink {
  /** The chain below this error, outermost first. Absent when there is none. */
  causes?: ErrorLink[];
  /** How many links were left out to fit the byte cap. */
  omitted_links?: number;
}

const logged = new WeakSet<object>();

/** Says an error was logged at level error where it was handled, so the handler wrapper (`observe(...).wrap`) does not log it a second time. The logger does it for every `Error` it logs at that level. */
export function markLogged(error: unknown): void {
  if (typeof error === "object" && error !== null) logged.add(error);
}

export function wasLogged(error: unknown): boolean {
  return typeof error === "object" && error !== null && logged.has(error);
}

/** An error that adds what it knows about its own failure (a failed command's stderr, say). The values are redacted like everything else. */
export interface HasLogDetail {
  logDetail(): Record<string, unknown>;
}

export interface DescribeOptions {
  readonly includeStack?: boolean;
  readonly maxBytes?: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function cut(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}... [${String(text.length - max)} more characters]`;
}

/** A string fact (a query, a request) is cut at this many characters, whatever an extractor passes. */
export const MAX_FACT_TEXT = 2048;
/** A list fact keeps this many items, then says how many it left out. */
export const MAX_FACT_ITEMS = 20;
/** A nested error in a fact is at most this many bytes of JSON, without a stack. */
export const MAX_NESTED_ERROR_BYTES = 3000;
const MAX_NESTING = 3;

/**
 * What to keep of one kind of library error. `match` tests the error's shape; `extract` returns its facts; `summary` is the
 * words for a one-line run record (`rootCauseLine`), or undefined for `Name: message`.
 */
export interface ErrorExtractor {
  /** Names the extractor in `extractor_failed` and in the tests, e.g. `aws-sdk-v3`. */
  readonly id: string;
  readonly match: (error: Error) => boolean;
  readonly extract: (error: Error) => Record<string, unknown>;
  readonly summary?: (error: Error) => string | undefined;
}

const extractors: ErrorExtractor[] = [];

/** Adds an extractor (see the module comment). A second extractor with the same id is a mistake. */
export function registerErrorExtractor(extractor: ErrorExtractor): void {
  if (extractors.some((e) => e.id === extractor.id)) throw new Error(`an error extractor ${extractor.id} is already registered`);
  extractors.push(extractor);
}

export function registeredErrorExtractors(): readonly ErrorExtractor[] {
  return extractors;
}

/** `value` as at most `max` characters. For extractors that pass long text. */
export function capped(value: unknown, max = MAX_FACT_TEXT): string {
  return cut(typeof value === "string" ? value : safeString(value), max);
}

function matching(error: Error): ErrorExtractor[] {
  return extractors.filter((e) => {
    try {
      return e.match(error);
    } catch {
      // expected: a match test that throws on an odd error means "no match"; the error is still described
      return false;
    }
  });
}

let nesting = 0;

/** An extractor's facts as plain values within the caps; a nested error is described, without its stack, while the nesting is shallow. */
function factOf(value: unknown, depth: number): unknown {
  if (value instanceof Error) {
    if (nesting >= MAX_NESTING) return { name: value.name, message: capped(value.message, 300) };
    nesting++;
    try {
      return describeError(value, { includeStack: false, maxBytes: MAX_NESTED_ERROR_BYTES });
    } finally {
      nesting--;
    }
  }
  if (value === null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return capped(value);
  if (value === undefined) return undefined;
  if (depth > 4) return capped(safeString(value), 200);
  if (Array.isArray(value)) {
    const out = value.slice(0, MAX_FACT_ITEMS).map((v) => factOf(v, depth + 1));
    return value.length > MAX_FACT_ITEMS ? [...out, `... ${String(value.length - MAX_FACT_ITEMS)} more`] : out;
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, MAX_FACT_ITEMS)
        .map(([k, v]) => [capped(k, 100), factOf(v, depth + 1)] as const)
        .filter(([, v]) => v !== undefined),
    );
  }
  return capped(safeString(value), 300);
}

function linkOf(error: unknown, includeStack: boolean): ErrorLink {
  if (!(error instanceof Error)) return { value: cut(typeof error === "string" ? error : safeString(error), MAX_MESSAGE) };
  const link: ErrorLink = { name: error.name, message: cut(error.message, MAX_MESSAGE) };
  if (includeStack && typeof error.stack === "string") link.stack = error.stack;
  const extra = error as unknown as Record<string, unknown>;
  const code = extra["code"];
  if (typeof code === "string" || typeof code === "number") link.code = code;
  const service = extra["$service"];
  if (typeof service === "string") link.service = service;
  const meta = extra["$metadata"];
  if (isRecord(meta) && typeof meta["httpStatusCode"] === "number") link.http_status = meta["httpStatusCode"];
  const detail: Record<string, unknown> = {};
  const failed: string[] = [];
  for (const extractor of matching(error)) {
    try {
      const facts = factOf(extractor.extract(error), 0) as Record<string, unknown>;
      for (const [key, value] of Object.entries(facts)) if (value !== undefined && !(key in detail)) detail[key] = value;
    } catch (failure) {
      failed.push(`${extractor.id}: ${failure instanceof Error ? `${failure.name}: ${failure.message}` : safeString(failure)}`);
    }
  }
  if (failed.length > 0) link.extractor_failed = cut(failed.join("; "), 300);
  const own = (error as Partial<HasLogDetail>).logDetail;
  if (typeof own === "function") {
    try {
      Object.assign(detail, own.call(error) as Record<string, unknown>);
    } catch {
      // expected: A broken logDetail must not hide the error it describes.
    }
  }
  if (Object.keys(detail).length > 0) link.detail = detail;
  return link;
}

function safeString(value: unknown): string {
  try {
    return String(value);
  } catch {
    // expected: a value that cannot be printed gets a placeholder
    return "[unprintable value]";
  }
}

/** The error and its chain, depth first, outermost first. Cycles are followed once. */
function collect(error: unknown, includeStack: boolean): { links: ErrorLink[]; errors: unknown[]; skipped: number } {
  const links: ErrorLink[] = [];
  const errors: unknown[] = []; // the thrown value of each link, for the summary of the innermost
  const seen = new Set<unknown>();
  let skipped = 0;
  const visit = (value: unknown, depth: number, via: string | undefined): void => {
    if (links.length >= MAX_LINKS) return;
    if (isRecord(value)) {
      if (seen.has(value)) return;
      seen.add(value);
    }
    const link = linkOf(value, includeStack);
    if (via) link.via = via;
    links.push(link);
    errors.push(value);
    if (!(value instanceof Error)) return;
    if (depth >= MAX_CAUSE_DEPTH) {
      // Past the depth cap the innermost cause is still the one an operator needs: jump to it and say how many links were skipped.
      let innermost: unknown = value;
      let steps = 0;
      while (innermost instanceof Error && innermost.cause !== undefined && steps < 10_000 && !seen.has(innermost.cause)) {
        innermost = innermost.cause;
        steps++;
      }
      if (steps > 0) {
        skipped += steps - 1;
        visit(innermost, depth + 1, "cause");
      }
      return;
    }
    if (value.cause !== undefined) visit(value.cause, depth + 1, "cause");
    if (value instanceof AggregateError) {
      value.errors.forEach((inner: unknown, index: number) => visit(inner, depth + 1, `errors[${String(index)}]`));
    }
  };
  visit(error, 0, undefined);
  return { links, errors, skipped };
}

const encoder = new TextEncoder();
const sizeOf = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;

/** Cuts `text` to at most `keep` characters from the start (V8 prints the frames nearest the throw first). */
function cutStack(stack: string, keep: number): string {
  if (stack.length <= keep) return stack;
  return `${stack.slice(0, Math.max(0, keep))}\n    ... [stack cut: ${String(stack.length - keep)} more characters]`;
}

function assemble(links: ErrorLink[], omitted: number): ErrorDetail {
  const [first = {}, ...rest] = links;
  const out: ErrorDetail = { ...first };
  if (rest.length > 0) out.causes = rest;
  if (omitted > 0) out.omitted_links = omitted;
  return out;
}

/** Makes the links fit `maxBytes` (see the module comment for the order). */
function fit(links: ErrorLink[], skipped: number, maxBytes: number): ErrorDetail {
  let omitted = skipped;
  const over = (): number => sizeOf(assemble(links, omitted)) - maxBytes;
  if (over() <= 0) return assemble(links, omitted);
  // 1. Outer stacks go first, so the innermost cause keeps the room.
  for (const link of links.slice(0, -1)) {
    if (over() <= 0) return assemble(links, omitted);
    if (link.stack !== undefined) {
      delete link.stack;
      link.stack_truncated = true;
    }
  }
  // 2. The messages of the middle links are cut short, 3. then the middle links go, from the outside in: the first and the innermost stay.
  for (const link of links.slice(1, -1)) {
    if (over() <= 0) return assemble(links, omitted);
    if (link.message !== undefined) link.message = cut(link.message, 300);
  }
  while (over() > 0 && links.length > 2) {
    links.splice(1, 1);
    omitted++;
  }
  // 4. The innermost stack is cut from its far end, down to what is left of the budget.
  const innermost = links[links.length - 1] as ErrorLink;
  if (over() > 0 && innermost.stack !== undefined) {
    innermost.stack = cutStack(innermost.stack, Math.max(200, innermost.stack.length - over() - 120));
    innermost.stack_truncated = true;
  }
  // 5. Last resort: the details of the links that stay, and then their messages.
  for (const link of links) {
    if (over() <= 0) break;
    delete link.detail;
  }
  for (const link of links) {
    if (over() <= 0) break;
    if (link.message !== undefined) link.message = cut(link.message, 500);
  }
  return assemble(links, omitted);
}

/**
 * The error as a plain object (see the module comment). `includeStack` copies the stacks; the logger turns it on for records of level
 * error and above. A value that is not an `Error` becomes `{ value }`.
 */
export function describeError(error: unknown, options: DescribeOptions = {}): ErrorDetail {
  const { links, skipped } = collect(error, options.includeStack ?? false);
  return fit(links, skipped, options.maxBytes ?? MAX_ERROR_BYTES);
}

/**
 * The innermost cause on one line: `Name: message` for a log line, a run record or a failure list. An error type with a summary (an AWS
 * error ends with its HTTP status and request id) says it in its own words. Not redacted.
 */
export function rootCauseLine(error: unknown, maxLength = 300): string {
  const { links, errors } = collect(error, false);
  const root = links[links.length - 1] as ErrorLink;
  const thrown = errors[errors.length - 1];
  if (thrown instanceof Error) {
    for (const extractor of matching(thrown)) {
      try {
        const said = extractor.summary?.(thrown);
        if (said) return cut(said.split("\n")[0] ?? said, maxLength);
      } catch {
        // expected: a broken summary falls back to `Name: message`
      }
    }
  }
  const text = root.value ?? `${root.name ?? "Error"}: ${root.message ?? ""}`;
  return cut(text.split("\n")[0] ?? text, maxLength);
}

/**
 * The error as text for a build log or a terminal (no logger there): its name and message, its stack, and every cause, each under
 * `Caused by:`, within `maxBytes`. A `CommandError`'s command, exit code, stderr and stdout are included (`logDetail`). Not redacted: it is
 * for output that has no logger (a build log, a script's terminal).
 */
export function errorText(error: unknown, maxBytes = MAX_ERROR_BYTES): string {
  const detail = describeError(error, { includeStack: true, maxBytes });
  const part = (link: ErrorLink): string => {
    if (link.value !== undefined) return link.value;
    const lines = [link.stack ?? `${link.name ?? "Error"}: ${link.message ?? ""}`];
    if (link.detail) for (const [key, value] of Object.entries(link.detail)) if (value !== null && value !== "") lines.push(`  ${key}: ${String(value).trimEnd().replaceAll("\n", "\n    ")}`);
    return lines.join("\n");
  };
  return [part(detail), ...(detail.causes ?? []).map((c) => `Caused by: ${part(c)}`)].join("\n");
}

// ---- extractors: keep the ones for libraries the project catches errors of, add one per new library (with a test on a real error) -----

const fieldsOf = (error: Error): Record<string, unknown> => error as unknown as Record<string, unknown>;
const text = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const count = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);

/**
 * The AWS SDK for JavaScript v3 (smithy `ServiceException`, and the network errors the retry middleware stamps with `$metadata`).
 * `message` has the service's words; the HTTP status, the request id (the one thing AWS support asks for) and the retry count are in
 * `$metadata`. The SDK does not put the operation on the error, so it is not here (the stack names the call). Left out: `$response`
 * (headers and body) and the modelled members (`Item` of a failed condition is a row).
 */
registerErrorExtractor({
  id: "aws-sdk-v3",
  match: (error) => isRecord(fieldsOf(error)["$metadata"]),
  extract: (error) => {
    const fields = fieldsOf(error);
    const meta = fields["$metadata"] as Record<string, unknown>;
    const retryable = fields["$retryable"];
    const reasons = fields["CancellationReasons"]; // a cancelled DynamoDB transaction: one entry per item, its code only (the item is data)
    return {
      fault: text(fields["$fault"]),
      http_status: count(meta["httpStatusCode"]),
      request_id: text(meta["requestId"]),
      extended_request_id: text(meta["extendedRequestId"]),
      cf_id: text(meta["cfId"]),
      attempts: count(meta["attempts"]),
      total_retry_delay_ms: count(meta["totalRetryDelay"]),
      throttling: isRecord(retryable) && retryable["throttling"] === true ? true : undefined,
      cancellation_codes: Array.isArray(reasons) ? reasons.map((r: unknown) => (isRecord(r) ? text(r["Code"]) : undefined)) : undefined,
    };
  },
  summary: (error) => {
    const meta = fieldsOf(error)["$metadata"] as Record<string, unknown>;
    const attempts = count(meta["attempts"]);
    const parts = [
      count(meta["httpStatusCode"]) === undefined ? undefined : `HTTP ${String(meta["httpStatusCode"])}`,
      text(meta["requestId"]) === undefined ? undefined : `request id ${String(meta["requestId"])}`,
      attempts !== undefined && attempts > 1 ? `${String(attempts)} attempts` : undefined,
    ].filter((p) => p !== undefined);
    return parts.length === 0 ? undefined : `${error.name}: ${error.message} (${parts.join(", ")})`;
  },
});

/**
 * aws-jwt-verify's `FailedAssertionError` (an audience, an issuer, an expiry that did not match). `message` says which claim failed;
 * `failedAssertion` has the expected and the actual value. Left out: `rawJwt` (the token's payload).
 */
registerErrorExtractor({
  id: "aws-jwt-verify",
  match: (error) => isRecord(fieldsOf(error)["failedAssertion"]),
  extract: (error) => {
    const assertion = fieldsOf(error)["failedAssertion"] as Record<string, unknown>;
    const show = (v: unknown): string => (typeof v === "string" ? v : (JSON.stringify(v) ?? safeString(v)));
    return { expected: capped(show(assertion["expected"]), 300), actual: capped(show(assertion["actual"]), 300) };
  },
});

/** Node's system errors (`code`, `syscall`, `errno`, `path` ...): `message` has most of it, `code` is on the link, the rest is kept as fields. */
registerErrorExtractor({
  id: "node-system-error",
  match: (error) => typeof fieldsOf(error)["code"] === "string" && typeof fieldsOf(error)["syscall"] === "string",
  extract: (error) => {
    const fields = fieldsOf(error);
    return {
      syscall: text(fields["syscall"]),
      errno: typeof fields["errno"] === "number" || typeof fields["errno"] === "string" ? fields["errno"] : undefined,
      path: text(fields["path"]) === undefined ? undefined : capped(fields["path"], 500),
      dest: text(fields["dest"]) === undefined ? undefined : capped(fields["dest"], 500),
      address: text(fields["address"]),
      port: count(fields["port"]),
    };
  },
});
