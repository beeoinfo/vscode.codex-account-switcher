# Codex Account Switcher

Switch between saved Codex ChatGPT sessions from the VS Code status bar and view available usage limits. This is an independent community extension; it is not affiliated with or endorsed by OpenAI.

<img src="screenshot.png" alt="Codex account usage overview in the VS Code status bar" width="340">

## Getting started

1. Install the official Codex extension and sign in with ChatGPT.
2. Select the account name in the status bar. The current session is saved automatically.
3. Select **+** to add another account. VS Code reloads and Codex displays its sign-in screen.
4. Sign in to the other account, then use the status bar to switch between saved accounts.

Hover over the status bar item to see the last available usage limits. Click it to choose an account; this also requests updated usage. Use the trash button to forget an inactive account.

## Security and privacy

This extension accesses powerful credentials. Saved sessions are stored locally using VS Code SecretStorage; the active session is read from and written to Codex's authentication file, normally `~/.codex/auth.json`. Account names, workspace identifiers and cached usage are stored in VS Code extension state, which is not secret storage. See [Privacy](PRIVACY.md).

The extension requests usage from OpenAI: the active account via the Codex app server; inactive accounts via `https://chatgpt.com/backend-api/wham/usage`. It does not send these requests to the extension author and contains no analytics. Codex and VS Code may have their own network and telemetry behavior.

## Limitations

- Switching replaces the active Codex authentication file and reloads the VS Code window. Do not switch during a running task.
- Accounts share Codex configuration and local state; they are not isolated profiles. Close other VS Code windows and Codex processes using the same Codex home before switching to avoid stale credentials or concurrent writes.
- Signing out from Codex may revoke a saved session. Use the **+** action to add accounts; a revoked or expired session requires signing in again.
- Saved tokens can become stale when Codex refreshes them. A successful switch or the validity of an inactive session cannot be guaranteed.
- Supports local file-based ChatGPT credentials (`CODEX_HOME/auth.json`), not keyring-only, API-key-only, WSL or SSH remote credentials. Linux desktop secret storage depends on the system's configured secure storage.
- Cached usage can be stale, particularly when inactive account access tokens have expired. The private usage endpoint and Codex's authentication file format may change without notice.
- Installations under a different publisher ID have separate VS Code secret storage. Accounts from an earlier local build must be added again.

## License

MIT. See [LICENSE](LICENSE).
