/**
 * Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging): the one way the project runs
 * another program. Node only.
 *
 * `execFileSync` and `spawnSync` alone throw an error whose `message` is the command line and whose stderr is a property, so an
 * uncaught one prints as `{ ... }` and the log keeps neither the program's words nor its exit code. A failure here is a `CommandError`:
 *
 *  - its message names the command, the exit code or the signal, and the last of what the program said;
 *  - its `logDetail()` (which `describeError` reads) carries the command, exit code, signal, stderr and stdout, each capped at
 *    `MAX_OUTPUT` characters (the end is kept: a program says what went wrong last);
 *  - a program that could not start (ENOENT, EACCES) is a `CommandError` whose `cause` is the system error.
 *
 * The lint rule `no-restricted-imports` refuses `child_process` everywhere else (see the skill's .oxlintrc.shared.json).
 */
import { spawn, spawnSync } from "node:child_process";
import type { HasLogDetail } from "./error-detail.ts";

/** stdout and stderr are each kept up to this many characters in a failure (the end of them). */
export const MAX_OUTPUT = 8000;

export interface CommandOptions {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly cwd?: string;
  readonly input?: string;
  /** Output goes straight to this process's stdout and stderr as it happens. A failure then has no output to report: the log above it has it. */
  readonly stream?: boolean;
  /** Kill the program after this many milliseconds. */
  readonly timeoutMs?: number;
}

export interface CommandResult {
  readonly status: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  /** Set when the program could not be started or was killed (the system's error). */
  readonly error?: Error;
  readonly streamed: boolean;
}

const tail = (text: string, max: number): string => (text.length <= max ? text : `[${String(text.length - max)} characters cut] ${text.slice(-max)}`);

/** The command as one line for a message: the program and its arguments, each argument cut at 120 characters. */
export function displayCommand(command: string, args: readonly string[]): string {
  return [command, ...args.map((a) => (a.length > 120 ? `${a.slice(0, 120)}...` : a))].join(" ");
}

export class CommandError extends Error implements HasLogDetail {
  readonly command: string;
  readonly args: readonly string[];
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly streamed: boolean;

  constructor(command: string, args: readonly string[], result: Pick<CommandResult, "status" | "signal" | "stdout" | "stderr" | "streamed">, options?: ErrorOptions) {
    const how = result.signal ? `was killed by ${result.signal}` : result.status === null ? "did not run" : `exited with code ${String(result.status)}`;
    const said = result.stderr.trim() || result.stdout.trim();
    const where = result.streamed ? " (its output is above)" : "";
    super(`${displayCommand(command, args)} ${how}${where}${said ? `:\n${tail(said, 2000)}` : ""}`, options);
    this.name = "CommandError";
    this.command = command;
    this.args = args;
    this.exitCode = result.status;
    this.signal = result.signal;
    this.stdout = result.stdout;
    this.stderr = result.stderr;
    this.streamed = result.streamed;
  }

  logDetail(): Record<string, unknown> {
    return {
      command: displayCommand(this.command, this.args),
      exit_code: this.exitCode,
      signal: this.signal,
      stderr: tail(this.stderr, MAX_OUTPUT),
      stdout: tail(this.stdout, MAX_OUTPUT),
      ...(this.streamed ? { output: "streamed to the process output, not captured" } : {}),
    };
  }
}

/** Runs the program and returns what it did, whatever its exit code. Only a program that cannot start is thrown, as a `CommandError`. */
export function runCommandResult(command: string, args: readonly string[], options: CommandOptions = {}): CommandResult {
  const streamed = options.stream === true;
  const r = spawnSync(command, [...args], {
    env: options.env as NodeJS.ProcessEnv | undefined,
    cwd: options.cwd,
    input: options.input,
    stdio: streamed ? ["ignore", "inherit", "inherit"] : ["pipe", "pipe", "pipe"],
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    ...(options.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }),
  });
  const result: CommandResult = { status: r.status, signal: r.signal, stdout: r.stdout ?? "", stderr: r.stderr ?? "", ...(r.error ? { error: r.error } : {}), streamed };
  if (result.error && result.status === null && result.signal === null) throw new CommandError(command, args, result, { cause: result.error });
  return result;
}

/** Runs the program and returns its stdout. A non-zero exit, a signal or a program that cannot start throws a `CommandError`. */
export function runCommand(command: string, args: readonly string[], options: CommandOptions = {}): string {
  const result = runCommandResult(command, args, options);
  if (result.status !== 0) throw new CommandError(command, args, result, result.error ? { cause: result.error } : undefined);
  return result.stdout;
}

/** `runCommand` for a program that prints JSON. A reply that is not JSON throws, with the start of what it printed and the parse error as its cause. */
export function runCommandJson<T>(command: string, args: readonly string[], options: CommandOptions = {}): T {
  const out = runCommand(command, args, options);
  try {
    return JSON.parse(out) as T;
  } catch (error) {
    throw new Error(`${displayCommand(command, args)} printed something that is not JSON: ${out.slice(0, 200)}`, { cause: error });
  }
}

/** `runCommand` without blocking: several can run at once. Output is collected, never streamed. */
export function runCommandAsync(command: string, args: readonly string[], options: CommandOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { env: options.env as NodeJS.ProcessEnv | undefined, cwd: options.cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (error) => reject(new CommandError(command, args, { status: null, signal: null, stdout, stderr, streamed: false }, { cause: error })));
    child.on("close", (status, signal) => {
      if (status === 0) resolve(stdout);
      else reject(new CommandError(command, args, { status, signal, stdout, stderr, streamed: false }));
    });
  });
}

/** What went wrong with a command, as one text for a message or a summary: for a `CommandError` its message, else `Name: message`. */
export function describeFailure(err: unknown): string {
  if (err instanceof CommandError) return err.message;
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}
