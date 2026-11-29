# Privacy

This independent extension handles Codex session credentials and account usage data.

- It reads the active Codex authentication file and stores copies of ChatGPT sessions in VS Code SecretStorage. On a switch it writes the selected credentials back to Codex's active authentication file. VS Code and the operating system determine how SecretStorage is protected; the active Codex authentication file is separate from SecretStorage.
- Account email addresses and workspace identifiers, cached quota details and local timestamps are stored in VS Code extension state. This state is not encrypted secret storage and is not configured for Settings Sync by this extension.
- It uses the installed OpenAI Codex app server to obtain the active account's usage. For inactive accounts it sends their stored access token and account ID over HTTPS to OpenAI at `chatgpt.com/backend-api/wham/usage`. This internal endpoint is subject to change. A request runs at startup, then approximately every 30 seconds for the active account and no more often than every five minutes for inactive accounts, except that clicking the status item requests an immediate refresh.
- No credentials or usage data are sent to the extension author, and the extension contains no analytics. Codex, VS Code, the operating system and OpenAI have their own policies and behavior.
- Use the trash button to delete a saved inactive account and its cached usage. Removing an extension does not necessarily erase VS Code's stored extension data. To remove all accounts, first switch away from each one and use the trash button. Removing an account from this extension does not revoke the corresponding OpenAI session or remove Codex's active authentication file.

Do not include session files, tokens, account identifiers or private logs in a public issue. Security reports should use the private channel described in SECURITY.md. Review and publish this privacy policy at a public URL before release.
