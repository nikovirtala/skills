# feat!: give each login its own Kiro key

Each login brings its own Kiro API key, and its sessions run with it. Implements docs/design/kiro-accounts.md.

- Connecting an assistant ends on a page of kiro-remote that names the application and the login, and takes the Kiro key.
- The bridge starts every engine with the key of the login that owns the session, in a home directory of its own.
- A pull request links only to the session it names.
- The single key in the deployment's settings is gone. That is a breaking change; docs/deploy.md says how to move over.

Tests cover every command that starts an engine, with the key, without it and with one that cannot be read, and the whole connection. `pnpm check` passes.
