const vscode = require('vscode');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const https = require('https');
const { readIdentity, validateSavedSession } = require('./auth');
const { individualLimit, resetText } = require('./quota');

const INDEX = 'codexAccounts.index.v1';
const PENDING = 'codexAccounts.pending.v1';
const SECRET_PREFIX = 'codexAccounts.session.v1.';

function activate(context) {
  const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  const authPath = path.join(home, 'auth.json');
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
  status.command = 'codexAccountSwitcher.open';
  status.name = 'Codex Account Switcher';
  status.show();
  context.subscriptions.push(status);
  let busy = false;
  let current;
  let quotaBusy = false;
  let lastQuotaAttempt = 0;
  let panel;
  let lastTooltipValue = '';
  const inactiveRequests = new Set();

  function setTooltip() {
    const value = tooltip();
    if (value.value !== lastTooltipValue) {
      lastTooltipValue = value.value;
      status.tooltip = value;
    }
  }

  function tooltip() {
    const markdown = new vscode.MarkdownString('', true);
    markdown.supportHtml = true;
    markdown.appendMarkdown('**Codex accounts**\n\n');
    for (const item of context.globalState.get(INDEX, [])) {
      markdown.appendMarkdown('---\n\n**');
      markdown.appendText(item.label);
      markdown.appendMarkdown('**');
      if (item.id === current?.id) markdown.appendMarkdown(' &nbsp; 🟢 Active');
      const quota = context.globalState.get(`codexAccounts.quota.${item.id}`);
      if (!quota || (!quota.primary && !quota.secondary && !quota.individual)) { markdown.appendMarkdown('\n\nQuota unavailable\n\n'); continue; }
      let firstWindow = true;
      for (const window of [quota.primary, quota.secondary, quota.individual && { ...quota.individual, monthly: true }].filter(Boolean)) {
        const hours = window.windowDurationMins / 60;
        const name = window.monthly ? 'M' : hours === 5 ? '5H' : hours === 168 ? 'W' : window.windowDurationMins ? `${hours}H` : 'Limit';
        const remaining = Math.round(Math.max(0, Math.min(100, window.monthly ? window.remainingPercent : 100 - window.usedPercent)));
        const resetLabel = resetText(window.resetsAt, window.monthly || hours === 168);
        const reset = resetLabel ? ` &nbsp;${resetLabel}` : '';
        const light = vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light || vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrastLight;
        const track = light ? '#c6c6c6' : '#545961';
        const foreground = light ? '#404040' : '#eeeeee';
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="11" viewBox="0 0 220 11"><rect width="220" height="4" rx="2" fill="${track}"/><rect width="${(remaining * 2.2).toFixed(1)}" height="4" rx="2" fill="${foreground}"/></svg>`;
        const bar = Buffer.from(svg).toString('base64');
        const dotSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="5" height="5"><circle cx="2.5" cy="2.5" r="2.5" fill="${track}"/></svg>`;
        const dot = Buffer.from(dotSvg).toString('base64');
        const spacing = firstWindow ? '\n\n' : '<br>';
        firstWindow = false;
        markdown.appendMarkdown(`${spacing}**${name}** &nbsp;<img src="data:image/svg+xml;base64,${dot}" width="5" height="5" alt="●"> &nbsp;**${remaining}%**${reset}<br><img src="data:image/svg+xml;base64,${bar}" width="220" height="11" alt="${remaining}% remaining">`);
      }
      markdown.appendMarkdown('\n\n');
    }
    return markdown;
  }

  async function updateQuota(force = false) {
    if (quotaBusy || !current) return;
    const cached = context.globalState.get(`codexAccounts.quota.${current.id}`);
    if (!force && ((cached && Date.now() - cached.checkedAt < 30000) || Date.now() - lastQuotaAttempt < 30000)) return;
    const extension = vscode.extensions.getExtension('openai.chatgpt');
    if (!extension) return;
    const binaries = process.platform === 'win32' ? ['windows-x86_64', 'codex.exe'] : process.platform === 'darwin' ? [process.arch === 'arm64' ? 'macos-aarch64' : 'macos-x86_64', 'codex'] : [process.arch === 'arm64' ? 'linux-aarch64' : 'linux-x86_64', 'codex'];
    const binary = path.join(extension.extensionPath, 'bin', ...binaries);
    const account = current.id;
    lastQuotaAttempt = Date.now();
    quotaBusy = true;
    try {
      const limits = await new Promise((resolve, reject) => {
        const child = spawn(binary, ['app-server'], { env: { ...process.env, CODEX_HOME: home }, windowsHide: true });
        let buffer = '';
        const timer = setTimeout(() => { child.kill(); reject(new Error('Délai dépassé')); }, 20000);
        const finish = (error, value) => { clearTimeout(timer); child.kill(); error ? reject(error) : resolve(value); };
        child.on('error', error => finish(error));
        child.on('exit', () => { clearTimeout(timer); reject(new Error('Codex indisponible')); });
        child.stdout.on('data', chunk => {
          buffer += chunk.toString();
          let end;
          while ((end = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
            let msg; try { msg = JSON.parse(line); } catch { continue; }
            if (msg.id === 1 && msg.result) {
              child.stdin.write(JSON.stringify({ method: 'initialized', params: {} }) + '\n');
              child.stdin.write(JSON.stringify({ id: 2, method: 'account/rateLimits/read', params: { excludeResetCreditDetails: true } }) + '\n');
            } else if (msg.id === 2) {
              if (msg.error) finish(new Error('Quota indisponible'));
              else finish(null, msg.result?.rateLimits);
            }
          }
        });
        child.stdin.on('error', () => {});
        child.stdin.write(JSON.stringify({ id: 1, method: 'initialize', params: { clientInfo: { name: 'codex_account_switcher', version: '0.2.0' }, capabilities: null } }) + '\n');
      });
      const active = await readCurrent();
      if (limits && active?.id === account) {
        await remember(active);
        await context.globalState.update(`codexAccounts.quota.${account}`, { primary: limits.primary, secondary: limits.secondary, individual: individualLimit(limits.individualLimit), checkedAt: Date.now() });
      }
    } catch { /* Keep the last known quota if Codex is offline or unavailable. */ }
    finally { quotaBusy = false; }
  }

  async function updateInactiveQuotas(force = false) {
    const accounts = context.globalState.get(INDEX, []).filter(item => item.id !== current?.id);
    await Promise.all(accounts.map(async item => {
      const key = `codexAccounts.quotaAttempt.${item.id}`;
      if (inactiveRequests.has(item.id) || (!force && Date.now() - context.globalState.get(key, 0) < 5 * 60 * 1000)) return;
      inactiveRequests.add(item.id);
      await context.globalState.update(key, Date.now());
      try {
        const raw = await context.secrets.get(SECRET_PREFIX + item.id);
        if (!raw) return;
        const tokens = JSON.parse(raw).tokens;
        if (!tokens?.access_token || !tokens.account_id) return;
        const data = await new Promise((resolve, reject) => {
          const request = https.get('https://chatgpt.com/backend-api/wham/usage', {
            headers: { Authorization: `Bearer ${tokens.access_token}`, 'ChatGPT-Account-Id': tokens.account_id, Accept: 'application/json' },
            timeout: 12000
          }, response => {
            if (response.statusCode !== 200) { response.resume(); reject(new Error('Quota indisponible')); return; }
            let body = '';
            response.on('data', chunk => { body += chunk; if (body.length > 1024 * 1024) request.destroy(); });
            response.on('end', () => { try { resolve(JSON.parse(body)); } catch (error) { reject(error); } });
          });
          request.on('timeout', () => request.destroy(new Error('Délai dépassé')));
          request.on('error', reject);
        });
        const convert = value => value && Number.isFinite(value.used_percent) ? {
          usedPercent: value.used_percent,
          windowDurationMins: value.limit_window_seconds == null ? null : value.limit_window_seconds / 60,
          resetsAt: value.reset_at || null
        } : null;
        const primary = convert(data.rate_limit?.primary_window);
        const secondary = convert(data.rate_limit?.secondary_window);
        const individual = individualLimit(data.spend_control?.individual_limit);
        if (primary || secondary || individual) await context.globalState.update(`codexAccounts.quota.${item.id}`, { primary, secondary, individual, checkedAt: Date.now() });
      } catch { /* Keep the last known values when the account token has expired. */ }
      finally { inactiveRequests.delete(item.id); }
    }));
  }

  async function readCurrent() {
    try {
      const raw = await fs.readFile(authPath, 'utf8');
      return { raw, ...readIdentity(raw) };
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
  }

  async function remember(session) {
    const index = context.globalState.get(INDEX, []);
    const previous = index.find(item => item.id === session.id);
    // Store the credential before publishing the entry in the index.
    await context.secrets.store(SECRET_PREFIX + session.id, session.raw);
    const entry = { id: session.id, label: session.label, accountId: session.accountId };
    await context.globalState.update(INDEX, [...index.filter(item => item.id !== session.id), entry]);
    return !previous;
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const previous = current;
      current = await readCurrent();
      if (previous && !current && !context.globalState.get(PENDING, false)) {
        await context.globalState.update(`codexAccounts.possiblySignedOut.${previous.id}`, true);
      }
      if (current) {
        await remember(current);
        if (context.globalState.get(PENDING, false)) {
          await context.globalState.update(`codexAccounts.possiblySignedOut.${current.id}`, false);
          await context.globalState.update(PENDING, false);
          vscode.window.showInformationMessage(`Codex account saved: ${current.label}`);
        }
      }
      status.text = current ? `$(beeoinfo-codex-switcher-logo) ${current.label}` : '$(beeoinfo-codex-switcher-logo) Signed out';
      setTooltip();
    } catch (error) {
      current = undefined;
      status.text = '$(warning) Codex: session unavailable';
      lastTooltipValue = '';
      status.tooltip = error.message;
    } finally { busy = false; }
  }

  async function switchAccount(id) {
      try {
        const active = await readCurrent();
        if (active) await remember(active);
        if (id === null) {
          await context.globalState.update(PENDING, true);
          try { await fs.unlink(authPath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
        } else {
          if (!context.globalState.get(INDEX, []).some(item => item.id === id)) throw new Error('Account not found.');
          if (active?.id === id) return;
          const raw = await context.secrets.get(SECRET_PREFIX + id);
          if (!raw) throw new Error('Saved session not found.');
          if (context.globalState.get(`codexAccounts.possiblySignedOut.${id}`, false)) {
            const choice = await vscode.window.showWarningMessage('This account was signed out in Codex. Its saved session may have been revoked and may require signing in again.', 'Continue');
            if (choice !== 'Continue') return;
          }
          validateSavedSession(raw, id);
          await fs.mkdir(home, { recursive: true });
          const temp = path.join(home, `.codex-switch-${crypto.randomUUID()}.tmp`);
          try {
            await fs.writeFile(temp, raw, { mode: 0o600, flag: 'wx' });
            await fs.rename(temp, authPath);
          } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
          await context.globalState.update(PENDING, false);
        }
        await vscode.commands.executeCommand('workbench.action.reloadWindow');
      } catch (error) {
        vscode.window.showErrorMessage(`Could not switch Codex account: ${error.message}`);
      }
  }

  function sendAccounts() {
    if (!panel) return;
    const entries = context.globalState.get(INDEX, []).map(item => {
      const active = item.id === current?.id;
      const quota = context.globalState.get(`codexAccounts.quota.${item.id}`);
      const windows = quota ? [quota.primary, quota.secondary, quota.individual && { ...quota.individual, monthly: true }].filter(Boolean) : [];
      const detail = windows.map(limit => {
        const name = limit.monthly ? 'M' : limit.windowDurationMins === 300 ? '5H' : limit.windowDurationMins === 10080 ? 'W' : `${limit.windowDurationMins / 60}H`;
        const remaining = Math.round(Math.min(100, Math.max(0, limit.monthly ? limit.remainingPercent : 100 - limit.usedPercent)));
        const resetLabel = resetText(limit.resetsAt, limit.monthly || limit.windowDurationMins === 10080);
        const reset = resetLabel ? ` · ${resetLabel}` : '';
        return `${name} · ${remaining}%${reset}`;
      }).join('  |  ');
      return { label: `${active ? '🟢 ' : '$(account) '}${item.label}`, description: active ? 'Active' : context.globalState.get(`codexAccounts.possiblySignedOut.${item.id}`, false) ? 'May require sign-in' : '', detail: detail || 'Quota unavailable', accountId: item.id,
        buttons: active ? [] : [{ iconPath: new vscode.ThemeIcon('trash'), tooltip: 'Forget account' }] };
    });
    panel.items = entries;
  }

  async function open() {
    await refresh();
    if (panel) return;
    const picker = vscode.window.createQuickPick();
    panel = picker;
    picker.title = 'Codex accounts';
    picker.placeholder = 'Select an account';
    picker.buttons = [{ iconPath: new vscode.ThemeIcon('add'), tooltip: 'Add account' }];
    picker.onDidTriggerButton(() => { picker.hide(); switchAccount(null); });
    picker.onDidAccept(() => { const chosen = picker.selectedItems[0]; if (chosen?.accountId) { picker.hide(); switchAccount(chosen.accountId); } });
    picker.onDidTriggerItemButton(async event => {
      const id = event.item.accountId;
      if (!id || id === current?.id) return;
      const confirmed = await vscode.window.showWarningMessage(`Forget ${event.item.label.replace('$(account) ', '')}?`, { modal: true }, 'Forget');
      if (confirmed !== 'Forget') return;
      await context.secrets.delete(SECRET_PREFIX + id);
      await context.globalState.update(INDEX, context.globalState.get(INDEX, []).filter(item => item.id !== id));
      await context.globalState.update(`codexAccounts.quota.${id}`, undefined);
      sendAccounts();
    });
    picker.onDidHide(() => { if (panel === picker) panel = undefined; picker.dispose(); });
    sendAccounts();
    picker.show();
    picker.busy = true;
    try { await refreshQuotas(true); }
    finally { if (panel === picker) picker.busy = false; }
  }

  context.subscriptions.push(vscode.commands.registerCommand('codexAccountSwitcher.open', open));
  context.subscriptions.push(vscode.window.onDidChangeActiveColorTheme(() => setTooltip()));
  const timer = setInterval(refresh, 5000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
  async function refreshQuotas(force = false) {
    await Promise.all([updateQuota(force), updateInactiveQuotas(force)]);
    setTooltip();
    sendAccounts();
  }
  const quotaTimer = setInterval(() => refreshQuotas(), 30000);
  context.subscriptions.push({ dispose: () => clearInterval(quotaTimer) });
  refresh().then(refreshQuotas);
}

module.exports = { activate };
