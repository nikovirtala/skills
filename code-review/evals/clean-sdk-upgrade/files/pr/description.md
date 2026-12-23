# build(deps): use @modelcontextprotocol/server and client 2.5.0

Moves `packages/mcp` and `e2e` from `@modelcontextprotocol/server` and `client` 2.4.0 to 2.5.0. ADR `m58zvahh` pins the server exactly and asks for each upgrade to be reviewed, because the Skills extension's `attach` is experimental. This is that review.

## What changed in the SDK

- **Skills extension:** unchanged. `ext/skills` in 2.5.0 is byte for byte the same code as in 2.4.0, apart from the bundler's chunk names.
- **New:** `ServerExtension` and `ServerExtensionContext` (with `use` middleware around any request, `tools/call` included, and `handle` for custom methods), typed tool results (`ToolResultFor`, `ToolErrorResult`, …) and `SdkLogger`. The server now depends on `@opentelemetry/api`.
- **Behaviour changes** (from ark's issue `w2ebbkcy`, which tracks the same upgrade there): 2.5.0 adds a text block to a tool result that has `structuredContent` and no `content`, and checks `x-mcp-header` arguments more strictly. Neither applies here. Every kiro-remote result already carries a text block with its `structuredContent` (`server.ts`, `turn-store.ts`, `wait-store.ts`, `delete-store.ts`), and nothing uses `x-mcp-header`.
- **Release age:** 2.5.0 was published on 8 December and passes pnpm's `minimumReleaseAge` guard, so `pnpm install --frozen-lockfile` works with no new `minimumReleaseAgeExclude` entry.
- **Still missing:** an `ext/tasks` of its own, so the hand-written Tasks module and `@modelcontextprotocol/ext-tasks` 0.2.3 (the latest) stay.

`ServerExtension` is what the `afterToolCall` hook in `extensions.ts` stands in for. Moving the Tasks module onto it is issue `4qweh68m`, opened here and kept out of this change, so the upgrade stays a pure version bump.

## Checks

- `pnpm lint`, `pnpm build`, `pnpm verify`: clean.
- Tests: mcp 320, core 320, github 253, auth 124, api 147, cdk 96, e2e 94 and pipeline 57, all passing. `inspector.test.ts` runs `skills/list --verify` against stdio and the `/mcp` handler in both protocol eras.
- `packages/bridge` fails in my sandbox (its fake agent child exits with code 9, and tests time out). It fails the same way on `main` there, and the bridge has no MCP dependency, so the pipeline's `pnpm check` is the judge.

