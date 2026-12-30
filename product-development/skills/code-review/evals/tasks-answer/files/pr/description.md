# feat(mcp): return the Kiro turn as a task to clients that declare the Tasks extension

A client that declares the MCP Tasks extension (`io.modelcontextprotocol/tasks`, SEP-2663) and calls `kiro_send_prompt` now gets a task handle for the Kiro turn. It polls `tasks/get` on its own, and the model receives the turn's final text as the tool result instead of driving `kiro_wait_for_events` and `kiro_get_transcript`. A client that does not declare the extension gets the results it got before.

`@modelcontextprotocol/server` 2.4.0 has no `ext/tasks`, so the extension is hand-written in `packages/mcp/src/tasks/`. The task store keeps no state: every read goes to the turn row or the queued prompt.

ADR `wacaw8qk`, proposed, is in the pull request. Unit tests, the interop tests with the ext-tasks requester, and `pnpm check` pass.
